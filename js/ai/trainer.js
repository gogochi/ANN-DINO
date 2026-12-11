/**
 * Supervised training on recorded demonstrations.
 *
 * Jumps are rare next to ground frames, so they are repeated until they make up
 * `positiveRatio` of the ground frames. Training runs one epoch per scheduled
 * task so the page stays responsive.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./policy.js'));
  } else {
    root.TRexAI = root.TRexAI || {};
    root.TRexAI.trainer = factory(root.TRexAI.policy);
  }
}(this, function (policy) {
  'use strict';

  var MIN_JUMP_SAMPLES = 10;
  var MIN_STAY_SAMPLES = 30;

  /**
   * @param {{jump: number, stay: number}} counts
   * @returns {{ok: true} | {ok: false, reason: string}}
   */
  function checkReadiness(counts) {
    if (counts.jump < MIN_JUMP_SAMPLES) {
      return { ok: false, reason: '至少要示範 ' + MIN_JUMP_SAMPLES + ' 次跳躍，目前 ' + counts.jump + ' 次' };
    }
    if (counts.stay < MIN_STAY_SAMPLES) {
      return { ok: false, reason: '至少要 ' + MIN_STAY_SAMPLES + ' 筆不跳的畫面，目前 ' + counts.stay + ' 筆' };
    }
    return { ok: true };
  }

  var STEP = { DEMO: 1, TRAIN: 2, PLAY: 3 };

  /**
   * Which step of the panel's flow (1 demonstrate, 2 train, 3 let the AI
   * play) to point the player at next.
   * @param {{jump: number, stay: number}} counts demo sample counts
   * @param {boolean} isTrainedOnDemo the current network came from demo training
   * @returns {1 | 2 | 3}
   */
  function suggestNextStep(counts, isTrainedOnDemo) {
    if (isTrainedOnDemo) {
      return STEP.PLAY;
    }
    return checkReadiness(counts).ok ? STEP.TRAIN : STEP.DEMO;
  }

  /**
   * Fisher-Yates on a copy.
   * @template T
   * @param {ReadonlyArray<T>} items
   * @param {() => number} rng returns [0, 1)
   * @returns {T[]}
   */
  function shuffle(items, rng) {
    var copy = items.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var held = copy[i];
      copy[i] = copy[j];
      copy[j] = held;
    }
    return copy;
  }

  /**
   * @param {ReadonlyArray<{params: number[], label: 'jump' | 'stay'}>} samples
   * @param {{encode: (params: number[]) => number[], positiveRatio: number, rng: () => number}} options
   * @returns {Array<{input: number[], output: number[]}>}
   */
  function buildTrainingSet(samples, options) {
    var toEntry = function (sample) {
      var target = sample.label === 'jump' ? policy.JUMP_TARGET : policy.STAY_TARGET;
      return { input: options.encode(sample.params), output: target.slice() };
    };
    var jumps = samples.filter(function (s) { return s.label === 'jump'; }).map(toEntry);
    var stays = samples.filter(function (s) { return s.label !== 'jump'; }).map(toEntry);
    var jumpTarget = Math.max(jumps.length, Math.round(stays.length * options.positiveRatio));
    var repeatedJumps = jumps.length === 0 ? [] : Array.from({ length: jumpTarget }, function (_, i) {
      return jumps[i % jumps.length];
    });
    return shuffle(stays.concat(repeatedJumps), options.rng);
  }

  function squaredError(output, target) {
    var sum = 0;
    for (var i = 0; i < target.length; i++) {
      sum += Math.pow(target[i] - output[i], 2);
    }
    return sum / target.length;
  }

  /**
   * @param {{activate: Function, propagate: Function}} network updated in place
   * @param {ReadonlyArray<{input: number[], output: number[]}>} set
   * @param {number} rate
   * @returns {number} mean squared error seen during the epoch
   */
  function trainEpoch(network, set, rate) {
    var total = 0;
    set.forEach(function (entry) {
      total += squaredError(network.activate(entry.input), entry.output);
      network.propagate(rate, entry.output);
    });
    return total / set.length;
  }

  function defaultSchedule(task) {
    setTimeout(task, 0);
  }

  /**
   * @param {{activate: Function, propagate: Function}} network updated in place
   * @param {ReadonlyArray<{input: number[], output: number[]}>} set
   * @param {{epochs: number, rate: number, rng?: () => number,
   *   schedule?: (task: () => void) => void,
   *   onProgress?: (epoch: number, epochs: number, error: number) => void}} options
   * @returns {Promise<{epochs: number, error: number}>}
   */
  function trainAsync(network, set, options) {
    if (set.length === 0) {
      return Promise.reject(new Error('Training set is empty'));
    }
    var schedule = options.schedule || defaultSchedule;
    var rng = options.rng || Math.random;

    return new Promise(function (resolve, reject) {
      var epoch = 0;
      var runEpoch = function () {
        try {
          var error = trainEpoch(network, shuffle(set, rng), options.rate);
          epoch += 1;
          if (options.onProgress) {
            options.onProgress(epoch, options.epochs, error);
          }
          if (epoch >= options.epochs) {
            resolve({ epochs: epoch, error: error });
            return;
          }
          schedule(runEpoch);
        } catch (err) {
          reject(err);
        }
      };
      schedule(runEpoch);
    });
  }

  function accuracyFor(results, label) {
    var matching = results.filter(function (r) { return r.label === label; });
    if (matching.length === 0) {
      return null;
    }
    var correct = matching.filter(function (r) { return r.predicted === label; }).length;
    return correct / matching.length;
  }

  /**
   * How often the network would make the same call as the demonstration.
   * @returns {{jumpAccuracy: number | null, stayAccuracy: number | null}}
   */
  function evaluate(network, samples, encode) {
    var results = samples.map(function (sample) {
      var predicted = policy.wantsToJump(network.activate(encode(sample.params))) ? 'jump' : 'stay';
      return { label: sample.label, predicted: predicted };
    });
    return {
      jumpAccuracy: accuracyFor(results, 'jump'),
      stayAccuracy: accuracyFor(results, 'stay'),
    };
  }

  return {
    checkReadiness: checkReadiness,
    suggestNextStep: suggestNextStep,
    shuffle: shuffle,
    buildTrainingSet: buildTrainingSet,
    trainEpoch: trainEpoch,
    trainAsync: trainAsync,
    evaluate: evaluate,
    MIN_JUMP_SAMPLES: MIN_JUMP_SAMPLES,
    MIN_STAY_SAMPLES: MIN_STAY_SAMPLES,
  };
}));

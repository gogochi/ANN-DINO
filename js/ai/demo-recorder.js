/**
 * Records what a human player does, as training samples:
 * a "jump" sample on the frame the T-Rex leaves the ground, and a "stay"
 * sample at most every STAY_INTERVAL_MS while it runs on the ground.
 * Every function returns a new recorder; the sample list is shared until a
 * sample is added.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TRexAI = root.TRexAI || {};
    root.TRexAI.demoRecorder = api;
  }
}(this, function () {
  'use strict';

  var STAY_INTERVAL_MS = 50;
  var DEFAULT_MAX_SAMPLES = 20000;

  /**
   * @param {{maxSamples?: number}} [options]
   */
  function createRecorder(options) {
    var maxSamples = options && options.maxSamples !== undefined ? options.maxSamples : DEFAULT_MAX_SAMPLES;
    if (!Number.isInteger(maxSamples) || maxSamples <= 0) {
      throw new RangeError('maxSamples must be a positive integer');
    }
    return {
      samples: [],
      maxSamples: maxSamples,
      isFull: false,
      wasJumping: false,
      lastStayAt: -Infinity,
    };
  }

  function withSample(recorder, sample, changes) {
    if (recorder.samples.length >= recorder.maxSamples) {
      return Object.assign({}, recorder, changes, { isFull: true });
    }
    var samples = recorder.samples.concat([sample]);
    return Object.assign({}, recorder, changes, {
      samples: samples,
      isFull: samples.length >= recorder.maxSamples,
    });
  }

  /**
   * @param {object} recorder
   * @param {{time: number, params: number[] | null, isJumping: boolean}} frame
   *   time is game time in ms; params are null when no obstacle is in view
   */
  function observe(recorder, frame) {
    var startedJump = frame.isJumping && !recorder.wasJumping;
    var tracked = { wasJumping: frame.isJumping };

    if (!frame.params) {
      return Object.assign({}, recorder, tracked);
    }
    if (startedJump) {
      return withSample(recorder, { params: frame.params.slice(), label: 'jump', time: frame.time }, tracked);
    }
    if (!frame.isJumping && frame.time - recorder.lastStayAt >= STAY_INTERVAL_MS) {
      return withSample(
        recorder,
        { params: frame.params.slice(), label: 'stay', time: frame.time },
        Object.assign(tracked, { lastStayAt: frame.time }),
      );
    }
    return Object.assign({}, recorder, tracked);
  }

  /**
   * Drops samples newer than `time`, e.g. the moves that led into a crash.
   */
  function discardAfter(recorder, time) {
    var kept = recorder.samples.filter(function (sample) { return sample.time <= time; });
    return Object.assign({}, recorder, { samples: kept, isFull: kept.length >= recorder.maxSamples });
  }

  /** @returns {{jump: number, stay: number}} */
  function countSamples(recorder) {
    return recorder.samples.reduce(function (counts, sample) {
      return sample.label === 'jump'
        ? { jump: counts.jump + 1, stay: counts.stay }
        : { jump: counts.jump, stay: counts.stay + 1 };
    }, { jump: 0, stay: 0 });
  }

  function clearSamples(recorder) {
    return Object.assign({}, recorder, { samples: [], isFull: false, lastStayAt: -Infinity });
  }

  return {
    createRecorder: createRecorder,
    observe: observe,
    discardAfter: discardAfter,
    countSamples: countSamples,
    clearSamples: clearSamples,
    STAY_INTERVAL_MS: STAY_INTERVAL_MS,
  };
}));

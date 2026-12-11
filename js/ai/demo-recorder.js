/**
 * Records what a human player does, as training samples:
 * a "jump" sample on the frame the T-Rex leaves the ground, and a "stay"
 * sample at most every STAY_INTERVAL_MS while it runs on the ground.
 * Every function returns a new recorder; the sample list is shared until a
 * sample is added.
 *
 * Samples can be saved and restored. Restored samples get the time
 * PREVIOUS_SESSION_TIME, older than anything recorded in the new session, so
 * the crash clean-up (discardAfter) never removes them.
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
  var DEMO_FORMAT = 'trex-ai-demo';
  var DEMO_VERSION = 1;
  var PREVIOUS_SESSION_TIME = -Infinity;
  var JUMP_FLAG = 1;
  var STAY_FLAG = 0;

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

  function roundTo2(value) {
    return Math.round(value * 100) / 100;
  }

  /**
   * Compact JSON: each sample is [x, size, speed, 1 = jump / 0 = stay].
   * @returns {string}
   */
  function serializeSamples(recorder) {
    return JSON.stringify({
      format: DEMO_FORMAT,
      version: DEMO_VERSION,
      samples: recorder.samples.map(function (sample) {
        var p = sample.params;
        return [roundTo2(p[0]), p[1], p[2], sample.label === 'jump' ? JUMP_FLAG : STAY_FLAG];
      }),
    });
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function isValidEntry(entry) {
    return Array.isArray(entry) && entry.length === 4 &&
      isFiniteNumber(entry[0]) && isFiniteNumber(entry[1]) && isFiniteNumber(entry[2]) &&
      (entry[3] === JUMP_FLAG || entry[3] === STAY_FLAG);
  }

  function fail(error) {
    return { ok: false, error: error };
  }

  /**
   * @param {unknown} text output of serializeSamples
   * @param {{maxSamples: number}} options keeps the newest maxSamples
   * @returns {{ok: true, samples: object[], skipped: number} | {ok: false, error: string}}
   */
  function parseSamples(text, options) {
    if (typeof text !== 'string') {
      return fail('讀不到示範紀錄');
    }
    var data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return fail('示範紀錄不是有效的 JSON');
    }
    if (!data || data.format !== DEMO_FORMAT) {
      return fail('這不是示範紀錄');
    }
    if (data.version !== DEMO_VERSION || !Array.isArray(data.samples)) {
      return fail('示範紀錄的版本或格式不支援');
    }
    var valid = data.samples.filter(isValidEntry);
    var samples = valid.slice(-options.maxSamples).map(function (entry) {
      return {
        params: [entry[0], entry[1], entry[2]],
        label: entry[3] === JUMP_FLAG ? 'jump' : 'stay',
        time: PREVIOUS_SESSION_TIME,
      };
    });
    return { ok: true, samples: samples, skipped: data.samples.length - valid.length };
  }

  /**
   * A recorder that starts with samples from an earlier session.
   * @param {ReadonlyArray<object>} samples from parseSamples
   * @param {{maxSamples?: number}} [options]
   */
  function restoreRecorder(samples, options) {
    var recorder = createRecorder(options);
    var kept = samples.slice(-recorder.maxSamples);
    return Object.assign({}, recorder, { samples: kept, isFull: kept.length >= recorder.maxSamples });
  }

  return {
    createRecorder: createRecorder,
    observe: observe,
    discardAfter: discardAfter,
    countSamples: countSamples,
    clearSamples: clearSamples,
    serializeSamples: serializeSamples,
    parseSamples: parseSamples,
    restoreRecorder: restoreRecorder,
    STAY_INTERVAL_MS: STAY_INTERVAL_MS,
    DEFAULT_MAX_SAMPLES: DEFAULT_MAX_SAMPLES,
    DEMO_FORMAT: DEMO_FORMAT,
  };
}));

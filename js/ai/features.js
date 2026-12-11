/**
 * What the network sees: the nearest obstacle and the game speed.
 *
 * Params stay in game units (pixels, obstacle count, speed x10) because the
 * crash-learning rule shifts them in those units. How they reach the network
 * depends on the model:
 *   - RAW_ENCODING: as-is, like the original AI. The crash rule needs this; with
 *     scaled inputs it barely learns (best ~130 vs ~2500-4900 in 4-minute runs).
 *   - SCALED_ENCODING: 0..1. Training on demonstrations needs this; with raw
 *     pixel values the sigmoids saturate and it learns nothing.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TRexAI = root.TRexAI || {};
    root.TRexAI.features = api;
  }
}(this, function () {
  'use strict';

  var GAME_WIDTH = 600;
  var MAX_OBSTACLE_SIZE = 3;
  var MAX_SPEED_PARAM = 130; // Runner.config.MAX_SPEED (13) x 10
  var SPEED_PARAM_SCALE = 10;
  var INPUT_SIZE = 3;
  var RAW_ENCODING = 'raw-v1';
  var SCALED_ENCODING = 'normalized-v1';

  /**
   * @param {{horizon?: {obstacles?: Array<{xPos: number, size: number}>}, currentSpeed: number} | null} runner
   * @returns {number[] | null} [obstacle x, obstacle size, speed x10], or null with no obstacle in view
   */
  function readGameParams(runner) {
    var obstacles = runner && runner.horizon && runner.horizon.obstacles;
    var obstacle = obstacles && obstacles[0];
    if (!obstacle) {
      return null;
    }
    return [obstacle.xPos, obstacle.size, Math.round(runner.currentSpeed * SPEED_PARAM_SCALE)];
  }

  /**
   * @param {ReadonlyArray<number>} params raw params from readGameParams
   * @returns {number[]} the same values scaled to roughly 0..1
   */
  function toNetworkInput(params) {
    return [params[0] / GAME_WIDTH, params[1] / MAX_OBSTACLE_SIZE, params[2] / MAX_SPEED_PARAM];
  }

  function copyParams(params) {
    return params.slice();
  }

  var ENCODERS = {};
  ENCODERS[RAW_ENCODING] = copyParams;
  ENCODERS[SCALED_ENCODING] = toNetworkInput;

  /**
   * @param {string} encoding RAW_ENCODING or SCALED_ENCODING
   * @returns {(params: ReadonlyArray<number>) => number[]}
   */
  function encoderFor(encoding) {
    if (!Object.prototype.hasOwnProperty.call(ENCODERS, encoding)) {
      throw new RangeError('Unknown input encoding: ' + encoding);
    }
    return ENCODERS[encoding];
  }

  return {
    readGameParams: readGameParams,
    toNetworkInput: toNetworkInput,
    encoderFor: encoderFor,
    INPUT_SIZE: INPUT_SIZE,
    RAW_ENCODING: RAW_ENCODING,
    SCALED_ENCODING: SCALED_ENCODING,
    ENCODINGS: Object.keys(ENCODERS),
  };
}));

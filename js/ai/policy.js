/**
 * How the network turns outputs into moves, and the original crash-learning
 * rule by Aman Priyadarshi, rewritten as pure functions.
 *
 * Output 0 means "jump", output 1 means "stay on the ground".
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TRexAI = root.TRexAI || {};
    root.TRexAI.policy = api;
  }
}(this, function () {
  'use strict';

  var JUMP_TARGET = Object.freeze([1, 0]);
  var STAY_TARGET = Object.freeze([0, 1]);
  // The network has to be a little more sure about jumping than staying.
  var CONFIDENCE_BIAS = 0.01;
  var SHIFT_SCALE = 10;

  /**
   * @param {ArrayLike<number>} output network output
   * @returns {boolean}
   */
  function wantsToJump(output) {
    return output[0] - output[1] - CONFIDENCE_BIAS > 0;
  }

  /**
   * @param {ArrayLike<number>} output network output
   * @param {boolean} isJumping whether the T-Rex is already in the air
   * @returns {'jump' | 'duck' | 'none'}
   */
  function decideAction(output, isJumping) {
    if (wantsToJump(output)) {
      return isJumping ? 'none' : 'jump';
    }
    return isJumping ? 'duck' : 'none';
  }

  function shiftDistance(params, shift) {
    return [params[0] + shift, params[1], params[2]];
  }

  /**
   * Works out what to learn from a crash.
   * Hit while airborne: the last jump was wrong, and jumping at the last frame
   * (moved a little) would have been right. Hit on the ground: should have
   * jumped from a bit further away; that shifted jump is remembered.
   *
   * @param {{wasAirborne: boolean, lastParams: ReadonlyArray<number>, lastRealParams: ReadonlyArray<number>}} crash
   * @returns {{lessons: Array<{params: number[], target: ReadonlyArray<number>}>, lastParams: number[]}}
   */
  function planCrashLessons(crash) {
    var lastParams = crash.lastParams;
    var speed = lastParams[2];
    var shift = speed ? (lastParams[1] / speed) * SHIFT_SCALE : 0;

    if (crash.wasAirborne) {
      var shiftedReal = shiftDistance(crash.lastRealParams, shift);
      // The original shifted LastRealParams in place. When the AI jumped on its
      // last decision, LastParams was that same array and moved with it.
      var isSameMove = crash.lastRealParams === lastParams;
      return {
        lessons: [
          { params: lastParams.slice(), target: STAY_TARGET },
          { params: shiftedReal, target: JUMP_TARGET },
        ],
        lastParams: isSameMove ? shiftedReal.slice() : lastParams.slice(),
      };
    }

    var shifted = shiftDistance(lastParams, shift);
    return {
      lessons: [{ params: shifted, target: JUMP_TARGET }],
      lastParams: shifted.slice(),
    };
  }

  /**
   * @param {{activate: Function, propagate: Function}} network synaptic network (updated in place)
   * @param {Array<{params: number[], target: ReadonlyArray<number>}>} lessons
   * @param {number} rate learning rate
   * @param {(params: number[]) => number[]} encode raw params to network input
   */
  function applyLessons(network, lessons, rate, encode) {
    lessons.forEach(function (lesson) {
      network.activate(encode(lesson.params));
      network.propagate(rate, lesson.target);
    });
  }

  return {
    wantsToJump: wantsToJump,
    decideAction: decideAction,
    planCrashLessons: planCrashLessons,
    applyLessons: applyLessons,
    JUMP_TARGET: JUMP_TARGET,
    STAY_TARGET: STAY_TARGET,
  };
}));

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  decideAction,
  planCrashLessons,
  applyLessons,
  JUMP_TARGET,
  STAY_TARGET,
} = require('../../js/ai/policy.js');

test('jumps when the jump output clearly beats the stay output', () => {
  assert.equal(decideAction([0.9, 0.1], false), 'jump');
});

test('keeps flying when already in the air and still confident', () => {
  assert.equal(decideAction([0.9, 0.1], true), 'none');
});

test('drops back down when in the air and no longer confident', () => {
  assert.equal(decideAction([0.2, 0.8], true), 'duck');
});

test('stays on the ground when not confident', () => {
  assert.equal(decideAction([0.2, 0.8], false), 'none');
});

test('needs a margin above 0.01 before jumping', () => {
  assert.equal(decideAction([0.505, 0.5], false), 'none');
  assert.equal(decideAction([0.52, 0.5], false), 'jump');
});

test('after hitting an obstacle mid-air, teaches to stay down at the last jump and to jump at the shifted last frame', () => {
  const result = planCrashLessons({
    wasAirborne: true,
    lastParams: [200, 2, 80],
    lastRealParams: [90, 2, 85],
  });

  // shift = size / speed * 10 = 2 / 80 * 10
  assert.deepEqual(result.lessons, [
    { params: [200, 2, 80], target: STAY_TARGET },
    { params: [90.25, 2, 85], target: JUMP_TARGET },
  ]);
  assert.deepEqual(result.lastParams, [200, 2, 80]);
});

test('after running into an obstacle on the ground, teaches to jump from further away and remembers the shift', () => {
  const result = planCrashLessons({
    wasAirborne: false,
    lastParams: [200, 2, 80],
    lastRealParams: [90, 2, 85],
  });

  assert.deepEqual(result.lessons, [{ params: [200.25, 2, 80], target: JUMP_TARGET }]);
  assert.deepEqual(result.lastParams, [200.25, 2, 80]);
});

test('uses no shift when the remembered speed is zero', () => {
  const result = planCrashLessons({
    wasAirborne: false,
    lastParams: [10, 2, 0],
    lastRealParams: [5, 2, 0],
  });

  assert.deepEqual(result.lastParams, [10, 2, 0]);
});

test('never mutates the params it plans from', () => {
  const lastParams = Object.freeze([200, 2, 80]);
  const lastRealParams = Object.freeze([90, 2, 85]);

  assert.doesNotThrow(() => planCrashLessons({ wasAirborne: true, lastParams, lastRealParams }));
  assert.doesNotThrow(() => planCrashLessons({ wasAirborne: false, lastParams, lastRealParams }));
});

test('applies each lesson by activating with the encoded input and then propagating', () => {
  const calls = [];
  const network = {
    activate: (input) => calls.push(['activate', input]),
    propagate: (rate, target) => calls.push(['propagate', rate, target]),
  };

  applyLessons(network, [{ params: [1, 2, 3], target: [1, 0] }], 0.03, (p) => p.map((v) => v * 2));

  assert.deepEqual(calls, [
    ['activate', [2, 4, 6]],
    ['propagate', 0.03, [1, 0]],
  ]);
});

test('like the original, a jump on the very last decision before an airborne crash also shifts the remembered jump', () => {
  // The original code mutated LastRealParams in place; when the AI jumped on
  // its last decision, LastParams was the same array and moved with it.
  const sameArray = [90, 2, 80];

  const result = planCrashLessons({ wasAirborne: true, lastParams: sameArray, lastRealParams: sameArray });

  assert.deepEqual(result.lessons, [
    { params: [90, 2, 80], target: STAY_TARGET },
    { params: [90.25, 2, 80], target: JUMP_TARGET },
  ]);
  assert.deepEqual(result.lastParams, [90.25, 2, 80]);
  assert.deepEqual(sameArray, [90, 2, 80]);
});

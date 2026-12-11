'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createRecorder,
  observe,
  discardAfter,
  countSamples,
  clearSamples,
  STAY_INTERVAL_MS,
} = require('../../js/ai/demo-recorder.js');

function feed(recorder, frames) {
  return frames.reduce((rec, frame) => observe(rec, frame), recorder);
}

test('records a jump sample at the moment the player leaves the ground', () => {
  const recorder = feed(createRecorder(), [
    { time: 0, params: [400, 1, 60], isJumping: false },
    { time: 16, params: [390, 1, 60], isJumping: true },
  ]);

  assert.deepEqual(
    recorder.samples.map((s) => [s.label, s.params]),
    [
      ['stay', [400, 1, 60]],
      ['jump', [390, 1, 60]],
    ],
  );
});

test('records the jump once even though the jump lasts several frames', () => {
  const recorder = feed(createRecorder(), [
    { time: 0, params: [400, 1, 60], isJumping: true },
    { time: 16, params: [390, 1, 60], isJumping: true },
    { time: 32, params: [380, 1, 60], isJumping: true },
  ]);

  assert.deepEqual(countSamples(recorder), { jump: 1, stay: 0 });
});

test('samples ground frames at most once per interval', () => {
  const frames = [0, 16, 32, 48, STAY_INTERVAL_MS + 14].map((time) => ({
    time,
    params: [500 - time, 2, 70],
    isJumping: false,
  }));

  const recorder = feed(createRecorder(), frames);

  assert.deepEqual(
    recorder.samples.map((s) => s.time),
    [0, STAY_INTERVAL_MS + 14],
  );
});

test('skips frames without an obstacle but still tracks the jump state', () => {
  const recorder = feed(createRecorder(), [
    { time: 0, params: null, isJumping: true },
    { time: 16, params: [300, 1, 60], isJumping: true },
  ]);

  assert.deepEqual(countSamples(recorder), { jump: 0, stay: 0 });
});

test('drops samples recorded after a cut-off time', () => {
  const recorder = feed(createRecorder(), [
    { time: 0, params: [400, 1, 60], isJumping: false },
    { time: 100, params: [300, 1, 60], isJumping: false },
    { time: 200, params: [200, 1, 60], isJumping: true },
  ]);

  const trimmed = discardAfter(recorder, 100);

  assert.deepEqual(trimmed.samples.map((s) => s.time), [0, 100]);
  assert.equal(recorder.samples.length, 3);
});

test('stops recording once the sample limit is reached', () => {
  const recorder = feed(createRecorder({ maxSamples: 2 }), [
    { time: 0, params: [400, 1, 60], isJumping: false },
    { time: 100, params: [300, 1, 60], isJumping: false },
    { time: 200, params: [200, 1, 60], isJumping: false },
  ]);

  assert.equal(recorder.samples.length, 2);
  assert.equal(recorder.isFull, true);
});

test('never mutates the recorder it is given', () => {
  const start = createRecorder();
  Object.freeze(start.samples);
  Object.freeze(start);

  const next = observe(start, { time: 0, params: [400, 1, 60], isJumping: false });

  assert.notEqual(next, start);
  assert.equal(start.samples.length, 0);
});

test('copies params so later changes in the game do not leak into samples', () => {
  const params = [400, 1, 60];
  const recorder = observe(createRecorder(), { time: 0, params, isJumping: false });

  params[0] = 0;

  assert.deepEqual(recorder.samples[0].params, [400, 1, 60]);
});

test('clearing removes every sample but keeps the limit', () => {
  const recorder = feed(createRecorder({ maxSamples: 5 }), [
    { time: 0, params: [400, 1, 60], isJumping: false },
  ]);

  const cleared = clearSamples(recorder);

  assert.deepEqual(countSamples(cleared), { jump: 0, stay: 0 });
  assert.equal(cleared.maxSamples, 5);
});

test('rejects a non-positive sample limit', () => {
  assert.throws(() => createRecorder({ maxSamples: 0 }), RangeError);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  readGameParams,
  toNetworkInput,
  encoderFor,
  RAW_ENCODING,
  SCALED_ENCODING,
  INPUT_SIZE,
} = require('../../js/ai/features.js');

function fakeRunner(obstacles, currentSpeed) {
  return { horizon: { obstacles }, currentSpeed };
}

test('reads position, size and scaled speed of the nearest obstacle', () => {
  const runner = fakeRunner([{ xPos: 320, size: 2 }, { xPos: 500, size: 1 }], 6.54);

  assert.deepEqual(readGameParams(runner), [320, 2, 65]);
});

test('returns null when there is no obstacle on screen', () => {
  assert.equal(readGameParams(fakeRunner([], 6)), null);
});

test('returns null before the horizon exists', () => {
  assert.equal(readGameParams({ currentSpeed: 6 }), null);
  assert.equal(readGameParams(null), null);
});

test('scales raw params into the 0..1 range the network expects', () => {
  assert.deepEqual(toNetworkInput([600, 3, 130]), [1, 1, 1]);
  assert.deepEqual(toNetworkInput([300, 1, 65]), [0.5, 1 / 3, 0.5]);
});

test('does not modify the params it scales', () => {
  const params = Object.freeze([120, 2, 80]);

  assert.doesNotThrow(() => toNetworkInput(params));
  assert.deepEqual(params, [120, 2, 80]);
});

test('INPUT_SIZE matches the length of the network input', () => {
  assert.equal(toNetworkInput([1, 1, 1]).length, INPUT_SIZE);
});

test('the raw encoding passes params through as a copy, as the original AI did', () => {
  const params = [320, 2, 65];

  const input = encoderFor(RAW_ENCODING)(params);

  assert.deepEqual(input, [320, 2, 65]);
  assert.notEqual(input, params);
});

test('the scaled encoding uses toNetworkInput', () => {
  assert.deepEqual(encoderFor(SCALED_ENCODING)([300, 1, 65]), toNetworkInput([300, 1, 65]));
});

test('refuses an unknown encoding', () => {
  assert.throws(() => encoderFor('mystery'), RangeError);
});

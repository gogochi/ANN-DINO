'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  checkReadiness,
  suggestNextStep,
  buildTrainingSet,
  shuffle,
  trainEpoch,
  trainAsync,
  evaluate,
  MIN_JUMP_SAMPLES,
  MIN_STAY_SAMPLES,
} = require('../../js/ai/trainer.js');
const { toNetworkInput } = require('../../js/ai/features.js');
const { loadSynaptic } = require('./helpers/load-synaptic.js');
const { createRng, syntheticDemo, policyHitRate } = require('./helpers/synthetic-demo.js');

const identity = (params) => params;
const immediately = (fn) => fn();

function samplesOf(label, count) {
  return Array.from({ length: count }, (_, i) => ({ params: [i, 1, 60], label, time: i }));
}

test('is not ready to train without enough jumps', () => {
  const result = checkReadiness({ jump: MIN_JUMP_SAMPLES - 1, stay: 500 });

  assert.equal(result.ok, false);
  assert.match(result.reason, new RegExp(String(MIN_JUMP_SAMPLES)));
});

test('is not ready to train without enough ground frames', () => {
  const result = checkReadiness({ jump: 50, stay: MIN_STAY_SAMPLES - 1 });

  assert.equal(result.ok, false);
  assert.match(result.reason, new RegExp(String(MIN_STAY_SAMPLES)));
});

test('is ready once both kinds of samples reach the minimum', () => {
  assert.deepEqual(checkReadiness({ jump: MIN_JUMP_SAMPLES, stay: MIN_STAY_SAMPLES }), { ok: true });
});

test('encodes inputs and maps labels to network targets', () => {
  const set = buildTrainingSet(
    [
      { params: [1, 2, 3], label: 'jump' },
      { params: [4, 5, 6], label: 'stay' },
    ],
    { encode: (p) => p.map((v) => v * 10), positiveRatio: 0, rng: createRng(1) },
  );

  const sorted = [...set].sort((a, b) => a.input[0] - b.input[0]);
  assert.deepEqual(sorted, [
    { input: [10, 20, 30], output: [1, 0] },
    { input: [40, 50, 60], output: [0, 1] },
  ]);
});

test('repeats rare jumps until they reach the requested share of ground frames', () => {
  const samples = [...samplesOf('stay', 10), ...samplesOf('jump', 2)];

  const set = buildTrainingSet(samples, { encode: identity, positiveRatio: 0.5, rng: createRng(2) });

  const jumps = set.filter((entry) => entry.output[0] === 1);
  assert.equal(set.length, 15);
  assert.equal(jumps.length, 5);
});

test('keeps every jump when there are already more than the requested share', () => {
  const samples = [...samplesOf('stay', 4), ...samplesOf('jump', 6)];

  const set = buildTrainingSet(samples, { encode: identity, positiveRatio: 0.5, rng: createRng(3) });

  assert.equal(set.length, 10);
});

test('builds the same set for the same random seed', () => {
  const samples = [...samplesOf('stay', 20), ...samplesOf('jump', 3)];

  const first = buildTrainingSet(samples, { encode: identity, positiveRatio: 0.5, rng: createRng(9) });
  const second = buildTrainingSet(samples, { encode: identity, positiveRatio: 0.5, rng: createRng(9) });

  assert.deepEqual(first, second);
});

test('shuffle returns a permutation and leaves the input alone', () => {
  const input = Object.freeze([1, 2, 3, 4, 5, 6]);

  const output = shuffle(input, createRng(4));

  assert.deepEqual([...output].sort(), [1, 2, 3, 4, 5, 6]);
  assert.notDeepEqual(output, input);
});

test('one epoch activates and propagates every entry and reports the mean error', () => {
  const calls = [];
  const network = {
    activate: (input) => {
      calls.push('activate');
      return input[0] > 0 ? [1, 0] : [0.5, 0.5];
    },
    propagate: (rate) => calls.push(`propagate ${rate}`),
  };
  const set = [
    { input: [1], output: [1, 0] },
    { input: [0], output: [1, 0] },
  ];

  const error = trainEpoch(network, set, 0.05);

  assert.deepEqual(calls, ['activate', 'propagate 0.05', 'activate', 'propagate 0.05']);
  assert.equal(error, 0.125);
});

test('measures how often the network agrees with each label', () => {
  const network = { activate: (input) => (input[0] < 200 ? [0.9, 0.1] : [0.1, 0.9]) };
  const samples = [
    { params: [100, 1, 60], label: 'jump' },
    { params: [300, 1, 60], label: 'jump' },
    { params: [400, 1, 60], label: 'stay' },
    { params: [150, 1, 60], label: 'stay' },
    { params: [500, 1, 60], label: 'stay' },
  ];

  const result = evaluate(network, samples, identity);

  assert.equal(result.jumpAccuracy, 0.5);
  assert.equal(result.stayAccuracy, 2 / 3);
});

test('reports no accuracy for a label with no samples', () => {
  const result = evaluate({ activate: () => [0, 1] }, samplesOf('stay', 2), identity);

  assert.equal(result.jumpAccuracy, null);
  assert.equal(result.stayAccuracy, 1);
});

test('trains epoch by epoch and reports progress', async () => {
  const network = { activate: () => [0.5, 0.5], propagate: () => {} };
  const progress = [];

  const result = await trainAsync(network, [{ input: [0], output: [1, 0] }], {
    epochs: 3,
    rate: 0.03,
    rng: createRng(5),
    schedule: immediately,
    onProgress: (epoch, epochs) => progress.push(`${epoch}/${epochs}`),
  });

  assert.deepEqual(progress, ['1/3', '2/3', '3/3']);
  assert.equal(result.epochs, 3);
  assert.equal(typeof result.error, 'number');
});

test('refuses to train on an empty set', async () => {
  await assert.rejects(
    trainAsync({ activate() {}, propagate() {} }, [], { epochs: 1, rate: 0.03, schedule: immediately }),
    /empty/i,
  );
});

test('stops with the error when an epoch throws', async () => {
  const network = {
    activate: () => {
      throw new Error('boom');
    },
    propagate: () => {},
  };

  await assert.rejects(
    trainAsync(network, [{ input: [0], output: [1, 0] }], { epochs: 2, rate: 0.03, schedule: immediately }),
    /boom/,
  );
});

test('learns from a scripted demo well enough to time most jumps', async () => {
  const { Architect } = loadSynaptic();
  const rng = createRng(11);
  const network = new Architect.Perceptron(3, 20, 20, 2);
  const samples = syntheticDemo(rng, 60, 40);
  const set = buildTrainingSet(samples, { encode: toNetworkInput, positiveRatio: 0.5, rng });

  await trainAsync(network, set, { epochs: 30, rate: 0.03, rng, schedule: immediately });

  assert.ok(policyHitRate(network, toNetworkInput, createRng(99), 200) >= 0.8);
});

test('suggests demonstrating first, then training, then letting the AI play', () => {
  const enough = { jump: MIN_JUMP_SAMPLES, stay: MIN_STAY_SAMPLES };

  assert.equal(suggestNextStep({ jump: 0, stay: 0 }, false), 1);
  assert.equal(suggestNextStep(enough, false), 2);
  assert.equal(suggestNextStep(enough, true), 3);
});

test('a network already trained on a demo goes straight to letting the AI play', () => {
  assert.equal(suggestNextStep({ jump: 0, stay: 0 }, true), 3);
});

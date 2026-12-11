'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  serializeModel,
  parseModel,
  createModelStore,
  MODEL_FORMAT,
  MODEL_VERSION,
  MAX_MODEL_CHARS,
} = require('../../js/ai/model-store.js');
const { loadSynaptic } = require('./helpers/load-synaptic.js');

const EXPECTED = { inputEncodings: ['raw-v1', 'normalized-v1'], layerSizes: [3, 20, 20, 2] };
const STATS = { runs: 3, best: 10, last: 5, recent: [1, 10, 5] };

function freshNetwork(layers = [3, 20, 20, 2]) {
  const { Architect } = loadSynaptic();
  return new Architect.Perceptron(...layers);
}

function modelText(overrides = {}) {
  return serializeModel({
    networkJson: freshNetwork().toJSON(),
    stats: STATS,
    inputEncoding: 'normalized-v1',
    savedAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  });
}

function tamper(mutate) {
  const data = JSON.parse(modelText());
  mutate(data);
  return JSON.stringify(data);
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

test('round-trips a real network so it behaves the same after loading', () => {
  const { Network } = loadSynaptic();
  const network = freshNetwork();
  const text = serializeModel({
    networkJson: network.toJSON(),
    stats: STATS,
    inputEncoding: 'normalized-v1',
    savedAt: '2026-12-11T00:00:00.000Z',
  });

  const result = parseModel(text, EXPECTED);

  assert.equal(result.ok, true);
  const restored = Network.fromJSON(result.model.network);
  const input = [0.5, 0.3, 0.6];
  assert.deepEqual(Array.from(restored.activate(input)), Array.from(network.activate(input)));
  assert.deepEqual(result.model.stats, STATS);
  assert.equal(result.model.savedAt, '2026-12-11T00:00:00.000Z');
  assert.equal(result.model.inputEncoding, 'normalized-v1');
});

test('accepts every supported input encoding and reports which one the model uses', () => {
  const result = parseModel(modelText({ inputEncoding: 'raw-v1' }), EXPECTED);

  assert.equal(result.ok, true);
  assert.equal(result.model.inputEncoding, 'raw-v1');
});

test('labels the saved file so it can be recognised later', () => {
  const data = JSON.parse(modelText());

  assert.equal(data.format, MODEL_FORMAT);
  assert.equal(data.version, MODEL_VERSION);
  assert.deepEqual(data.layerSizes, [3, 20, 20, 2]);
});

test('rejects text that is not JSON', () => {
  const result = parseModel('{not json', EXPECTED);

  assert.equal(result.ok, false);
  assert.match(result.error, /JSON/);
});

test('rejects JSON from other programs', () => {
  const result = parseModel(JSON.stringify({ hello: 'world' }), EXPECTED);

  assert.equal(result.ok, false);
  assert.match(result.error, /T-Rex/);
});

test('rejects a newer format version', () => {
  const result = parseModel(tamper((d) => { d.version = MODEL_VERSION + 1; }), EXPECTED);

  assert.equal(result.ok, false);
  assert.match(result.error, /版本/);
});

test('rejects models built for a different input encoding', () => {
  const result = parseModel(modelText({ inputEncoding: 'raw' }), EXPECTED);

  assert.equal(result.ok, false);
  assert.match(result.error, /輸入/);
});

test('rejects a network with a different shape', () => {
  const text = serializeModel({
    networkJson: freshNetwork([3, 10, 2]).toJSON(),
    stats: STATS,
    inputEncoding: 'normalized-v1',
    savedAt: '2026-12-11T00:00:00.000Z',
  });

  const result = parseModel(text, EXPECTED);

  assert.equal(result.ok, false);
  assert.match(result.error, /結構/);
});

test('rejects a network whose recorded shape does not match its neurons', () => {
  const result = parseModel(tamper((d) => { d.network.neurons.pop(); }), EXPECTED);

  assert.equal(result.ok, false);
});

test('rejects connections that point outside the network', () => {
  const result = parseModel(tamper((d) => { d.network.connections[0].to = 999; }), EXPECTED);

  assert.equal(result.ok, false);
  assert.match(result.error, /連線/);
});

test('rejects weights and biases that are not finite numbers', () => {
  const badWeight = parseModel(tamper((d) => { d.network.connections[0].weight = 'x'; }), EXPECTED);
  const badBias = parseModel(tamper((d) => { d.network.neurons[5].bias = null; }), EXPECTED);

  assert.equal(badWeight.ok, false);
  assert.equal(badBias.ok, false);
});

test('rejects text larger than any real model', () => {
  const result = parseModel(' '.repeat(MAX_MODEL_CHARS + 1), EXPECTED);

  assert.equal(result.ok, false);
  assert.match(result.error, /太大/);
});

test('rejects input that is not text', () => {
  assert.equal(parseModel(undefined, EXPECTED).ok, false);
});

test('saves to and loads from storage', () => {
  const store = createModelStore(memoryStorage(), 'k');

  assert.deepEqual(store.save('hello'), { ok: true });
  assert.deepEqual(store.load(), { ok: true, text: 'hello' });
});

test('reports an empty store when nothing has been saved', () => {
  assert.deepEqual(createModelStore(memoryStorage(), 'k').load(), { ok: false, empty: true });
});

test('clears what was saved', () => {
  const store = createModelStore(memoryStorage(), 'k');
  store.save('hello');

  assert.deepEqual(store.clear(), { ok: true });
  assert.deepEqual(store.load(), { ok: false, empty: true });
});

test('turns storage failures into error results instead of throwing', () => {
  const broken = {
    getItem: () => { throw new Error('denied'); },
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => { throw new Error('denied'); },
  };
  const store = createModelStore(broken, 'k');

  assert.equal(store.save('x').ok, false);
  assert.match(store.save('x').error, /QuotaExceededError/);
  assert.equal(store.load().ok, false);
  assert.equal(store.clear().ok, false);
});

test('works without storage at all, for browsers that block it', () => {
  const store = createModelStore(null, 'k');

  assert.equal(store.save('x').ok, false);
  assert.equal(store.load().ok, false);
  assert.equal(store.clear().ok, false);
});

test('reports a bad version or layer as an error instead of throwing', () => {
  const objectVersion = tamper((d) => { d.version = { toString: 1 }; });
  const objectLayer = tamper((d) => { d.network.neurons[4].layer = { toString: 1 }; });

  assert.equal(parseModel(objectVersion, EXPECTED).ok, false);
  assert.equal(parseModel(objectLayer, EXPECTED).ok, false);
});

test('only accepts input, output or a plain layer number as a neuron layer', () => {
  for (const layer of [null, true, '', ' 0', '-1', 1.5]) {
    const result = parseModel(tamper((d) => { d.network.neurons[4].layer = layer; }), EXPECTED);

    assert.equal(result.ok, false, `layer ${JSON.stringify(layer)} should be refused`);
  }
});

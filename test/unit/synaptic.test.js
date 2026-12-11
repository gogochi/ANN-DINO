'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSynaptic } = require('./helpers/load-synaptic');

const { Architect, Network } = loadSynaptic();

test('the bundled synaptic keeps only the Perceptron architecture the game uses', () => {
  assert.deepEqual(Object.keys(Architect), ['Perceptron']);
});

test('a 3-20-20-2 Perceptron has every layer fully connected to the next', () => {
  const network = new Architect.Perceptron(3, 20, 20, 2);

  const json = network.toJSON();

  assert.equal(json.neurons.length, 3 + 20 + 20 + 2);
  assert.equal(json.connections.length, 3 * 20 + 20 * 20 + 20 * 2);
});

test('a Perceptron still round-trips through toJSON and fromJSON', () => {
  const network = new Architect.Perceptron(3, 20, 20, 2);
  const input = [0.2, 0.5, 0.7];

  const copy = Network.fromJSON(network.toJSON());

  assert.deepEqual(copy.activate(input), network.activate(input));
});

test('propagate moves the output toward the target, so learning still works', () => {
  const network = new Architect.Perceptron(2, 3, 1);
  const input = [1, 0];
  const before = network.activate(input)[0];

  for (let i = 0; i < 500; i++) {
    network.activate(input);
    network.propagate(0.3, [1]);
  }
  const after = network.activate(input)[0];

  assert.ok(after > before, `output went from ${before} to ${after}`);
  assert.ok(after > 0.9, `output only reached ${after}`);
});

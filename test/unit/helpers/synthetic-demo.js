'use strict';
// A scripted "player" for tests: for each obstacle it jumps at a distance that
// depends on speed and size, and stays on the ground the rest of the time.

function createRng(seed) {
  let state = seed;
  return function next() {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function randomEncounter(rng, timingNoise) {
  const speed = 6 + rng() * 7;
  const size = 1 + Math.floor(rng() * 3);
  const jumpX = 90 + 9 * speed + 10 * size + (rng() - 0.5) * timingNoise;
  return { speed, size, jumpX };
}

function encounterSamples(encounter) {
  const { speed, size, jumpX } = encounter;
  const speedParam = Math.round(speed * 10);
  const step = 3 * speed;
  const samples = [];
  for (let x = 600; x > jumpX + step / 2; x -= step) {
    samples.push({ params: [x, size, speedParam], label: 'stay' });
  }
  samples.push({ params: [jumpX, size, speedParam], label: 'jump' });
  for (let x = 40; x > -50; x -= step) {
    samples.push({ params: [x, size, speedParam], label: 'stay' });
  }
  return samples;
}

function syntheticDemo(rng, encounters, timingNoise) {
  const samples = [];
  for (let i = 0; i < encounters; i++) {
    samples.push(...encounterSamples(randomEncounter(rng, timingNoise)));
  }
  return samples;
}

// Share of encounters where the policy jumps within one tick of the scripted jump.
function policyHitRate(network, encode, rng, trials) {
  let hits = 0;
  for (let t = 0; t < trials; t++) {
    const { speed, size, jumpX } = randomEncounter(rng, 0);
    const step = 3 * speed;
    for (let x = 600; x > -50; x -= step) {
      const out = network.activate(encode([x, size, Math.round(speed * 10)]));
      if (out[0] - out[1] - 0.01 > 0) {
        if (Math.abs(x - jumpX) <= step + 10) hits++;
        break;
      }
    }
  }
  return hits / trials;
}

module.exports = { createRng, syntheticDemo, policyHitRate };

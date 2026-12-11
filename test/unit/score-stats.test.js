'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createStats,
  recordRun,
  averageRecent,
  restoreStats,
  MAX_RECENT_RUNS,
} = require('../../js/ai/score-stats.js');

function deepFreeze(stats) {
  Object.freeze(stats.recent);
  return Object.freeze(stats);
}

test('starts with no runs', () => {
  assert.deepEqual(createStats(), { runs: 0, best: 0, last: null, recent: [] });
});

test('records a run as the latest score and the new best', () => {
  const stats = recordRun(recordRun(createStats(), 120), 80);

  assert.deepEqual(stats, { runs: 2, best: 120, last: 80, recent: [120, 80] });
});

test('keeps only the most recent runs for the chart', () => {
  let stats = createStats();
  for (let i = 1; i <= MAX_RECENT_RUNS + 5; i++) stats = recordRun(stats, i);

  assert.equal(stats.recent.length, MAX_RECENT_RUNS);
  assert.equal(stats.recent[0], 6);
  assert.equal(stats.runs, MAX_RECENT_RUNS + 5);
});

test('returns a new object without touching the previous stats', () => {
  const before = deepFreeze(recordRun(createStats(), 10));

  const after = recordRun(before, 20);

  assert.notEqual(after, before);
  assert.deepEqual(before.recent, [10]);
});

test('rejects scores that are negative or not numbers', () => {
  assert.throws(() => recordRun(createStats(), -1), RangeError);
  assert.throws(() => recordRun(createStats(), Number.NaN), RangeError);
  assert.throws(() => recordRun(createStats(), '12'), RangeError);
});

test('averages the last n runs', () => {
  let stats = createStats();
  for (const score of [100, 10, 20, 30]) stats = recordRun(stats, score);

  assert.equal(averageRecent(stats, 3), 20);
  assert.equal(averageRecent(stats, 10), 40);
});

test('has no average before the first run', () => {
  assert.equal(averageRecent(createStats(), 10), null);
});

test('restores saved stats and repairs what it can', () => {
  const restored = restoreStats({ runs: 7, best: 50, last: 30, recent: [10, 'x', 30, -4, 80] });

  assert.deepEqual(restored, { runs: 7, best: 80, last: 30, recent: [10, 30, 80] });
});

test('falls back to empty stats when the saved value is unusable', () => {
  assert.deepEqual(restoreStats(null), createStats());
  assert.deepEqual(restoreStats('oops'), createStats());
  assert.deepEqual(restoreStats({ runs: -3, best: 'a', last: {}, recent: 'no' }), createStats());
});

test('keeps at most the chart window when restoring', () => {
  const recent = Array.from({ length: MAX_RECENT_RUNS + 10 }, (_, i) => i);

  const restored = restoreStats({ runs: recent.length, best: 0, last: 1, recent });

  assert.equal(restored.recent.length, MAX_RECENT_RUNS);
  assert.equal(restored.recent[0], 10);
});

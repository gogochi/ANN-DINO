'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeChartLayout, niceCeil, barPath } = require('../../js/ai/score-chart.js');

const BOX = {
  width: 200,
  height: 100,
  slots: 4,
  gutterLeft: 40,
  gutterRight: 0,
  gutterTop: 10,
  gutterBottom: 10,
  gap: 2,
  maxBarWidth: 24,
};

test('rounds the scale up to 1, 2 or 5 times a power of ten', () => {
  assert.equal(niceCeil(40), 50);
  assert.equal(niceCeil(120), 200);
  assert.equal(niceCeil(1000), 1000);
  assert.equal(niceCeil(7), 10);
});

test('places bars left to right in fixed slots, scaled to the rounded maximum', () => {
  const layout = computeChartLayout([10, 40], BOX);

  // plot is 160 wide -> 4 slots of 40; bars capped at 24 and centred in the slot
  assert.deepEqual(
    layout.bars.map(({ x, y, width, height }) => ({ x, y, width, height })),
    [
      { x: 48, y: 74, width: 24, height: 16 },
      { x: 88, y: 26, width: 24, height: 64 },
    ],
  );
  assert.equal(layout.max, 50);
  assert.deepEqual(layout.ticks.map((t) => t.value), [0, 25, 50]);
  assert.deepEqual(layout.ticks.map((t) => t.y), [90, 50, 10]);
});

test('numbers each bar by its run so the tooltip can name it', () => {
  const layout = computeChartLayout([5, 6, 7], { ...BOX, firstRun: 18 });

  assert.deepEqual(layout.bars.map((b) => [b.run, b.score]), [[18, 5], [19, 6], [20, 7]]);
});

test('keeps a 2px surface gap when slots get narrow', () => {
  const layout = computeChartLayout([1, 2], { ...BOX, slots: 40 });

  assert.equal(layout.bars[0].width, 2);
  assert.equal(layout.bars[1].x - (layout.bars[0].x + layout.bars[0].width), 2);
});

test('marks the most recent best run for a direct label', () => {
  assert.equal(computeChartLayout([30, 10, 30, 5], BOX).bestIndex, 2);
});

test('draws the average of the last ten runs as a reference line', () => {
  const layout = computeChartLayout([10, 30], BOX);

  assert.equal(layout.average.value, 20);
  assert.equal(layout.average.y, 90 - (20 / 50) * 80);
});

test('uses a scale of at least 10 so early zero scores still plot', () => {
  const layout = computeChartLayout([0, 0], BOX);

  assert.equal(layout.max, 10);
  assert.equal(layout.bars[0].height, 0);
});

test('has nothing to draw before the first run', () => {
  const layout = computeChartLayout([], BOX);

  assert.deepEqual(layout.bars, []);
  assert.equal(layout.bestIndex, -1);
  assert.equal(layout.average, null);
});

test('rounds the data end of a bar and keeps the baseline square', () => {
  const path = barPath({ x: 0, y: 10, width: 10, height: 20 }, 4);

  assert.equal(path, 'M0,30 L0,14 Q0,10 4,10 L6,10 Q10,10 10,14 L10,30 Z');
});

test('shrinks the rounding to fit thin or short bars', () => {
  assert.equal(barPath({ x: 0, y: 8, width: 2, height: 2 }, 4), 'M0,10 L0,9 Q0,8 1,8 L1,8 Q2,8 2,9 L2,10 Z');
});

test('draws nothing for a zero-height bar', () => {
  assert.equal(barPath({ x: 0, y: 10, width: 10, height: 0 }, 4), '');
});

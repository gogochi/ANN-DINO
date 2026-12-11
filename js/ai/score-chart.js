/**
 * Geometry for the recent-runs column chart. No DOM here: chart-view.js draws
 * what this computes.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TRexAI = root.TRexAI || {};
    root.TRexAI.scoreChart = api;
  }
}(this, function () {
  'use strict';

  var MIN_SCALE = 10;
  var AVERAGE_WINDOW = 10;

  /**
   * Smallest 1, 2 or 5 x 10^n that is >= value.
   * @param {number} value positive number
   */
  function niceCeil(value) {
    var magnitude = Math.pow(10, Math.floor(Math.log10(value)));
    var fraction = value / magnitude;
    var step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
    return step * magnitude;
  }

  /**
   * @param {ReadonlyArray<number>} scores oldest first
   * @param {{width: number, height: number, slots: number, gutterLeft: number, gutterRight: number,
   *   gutterTop: number, gutterBottom: number, gap: number, maxBarWidth: number, firstRun?: number}} box
   */
  function computeChartLayout(scores, box) {
    var plotLeft = box.gutterLeft;
    var plotWidth = box.width - box.gutterLeft - box.gutterRight;
    var plotTop = box.gutterTop;
    var plotHeight = box.height - box.gutterTop - box.gutterBottom;
    var baseline = plotTop + plotHeight;
    var max = Math.max(MIN_SCALE, niceCeil(Math.max.apply(null, [1].concat(scores))));
    var yOf = function (value) { return baseline - (value / max) * plotHeight; };

    var slot = plotWidth / box.slots;
    var barWidth = Math.max(1, Math.min(box.maxBarWidth, slot - box.gap));
    var firstRun = box.firstRun === undefined ? 1 : box.firstRun;

    var bars = scores.map(function (score, i) {
      var height = (score / max) * plotHeight;
      return {
        x: plotLeft + i * slot + (slot - barWidth) / 2,
        y: baseline - height,
        width: barWidth,
        height: height,
        slotX: plotLeft + i * slot,
        slotWidth: slot,
        score: score,
        run: firstRun + i,
      };
    });

    var bestIndex = scores.reduce(function (best, score, i) {
      return best === -1 || score >= scores[best] ? i : best;
    }, -1);

    var averageScores = scores.slice(-AVERAGE_WINDOW);
    var averageValue = averageScores.length === 0 ? null
      : averageScores.reduce(function (sum, s) { return sum + s; }, 0) / averageScores.length;

    return {
      bars: bars,
      bestIndex: bestIndex,
      average: averageValue === null ? null : { value: averageValue, y: yOf(averageValue) },
      max: max,
      ticks: [0, max / 2, max].map(function (value) { return { value: value, y: yOf(value) }; }),
      plot: { left: plotLeft, top: plotTop, width: plotWidth, height: plotHeight, baseline: baseline },
    };
  }

  function round(value) {
    return Math.round(value * 100) / 100;
  }

  /**
   * SVG path for a column: rounded corners at the data end, square at the baseline.
   * @param {{x: number, y: number, width: number, height: number}} bar
   * @param {number} radius
   */
  function barPath(bar, radius) {
    if (bar.height <= 0) {
      return '';
    }
    var r = Math.min(radius, bar.width / 2, bar.height);
    var left = round(bar.x);
    var right = round(bar.x + bar.width);
    var top = round(bar.y);
    var bottom = round(bar.y + bar.height);
    return [
      'M' + left + ',' + bottom,
      'L' + left + ',' + round(bar.y + r),
      'Q' + left + ',' + top + ' ' + round(bar.x + r) + ',' + top,
      'L' + round(bar.x + bar.width - r) + ',' + top,
      'Q' + right + ',' + top + ' ' + right + ',' + round(bar.y + r),
      'L' + right + ',' + bottom,
      'Z',
    ].join(' ');
  }

  return {
    niceCeil: niceCeil,
    computeChartLayout: computeChartLayout,
    barPath: barPath,
    AVERAGE_WINDOW: AVERAGE_WINDOW,
  };
}));

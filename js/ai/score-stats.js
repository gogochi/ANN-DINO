/**
 * Score history across runs. Every function returns new stats.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TRexAI = root.TRexAI || {};
    root.TRexAI.scoreStats = api;
  }
}(this, function () {
  'use strict';

  var MAX_RECENT_RUNS = 60;

  function isScore(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  }

  /** @returns {{runs: number, best: number, last: number | null, recent: number[]}} */
  function createStats() {
    return { runs: 0, best: 0, last: null, recent: [] };
  }

  /**
   * @param {{runs: number, best: number, last: number | null, recent: ReadonlyArray<number>}} stats
   * @param {number} score score shown on the game's distance meter
   * @returns {{runs: number, best: number, last: number, recent: number[]}}
   */
  function recordRun(stats, score) {
    if (!isScore(score)) {
      throw new RangeError('Score must be a non-negative number, got ' + String(score));
    }
    return {
      runs: stats.runs + 1,
      best: Math.max(stats.best, score),
      last: score,
      recent: stats.recent.concat([score]).slice(-MAX_RECENT_RUNS),
    };
  }

  /**
   * @param {{recent: ReadonlyArray<number>}} stats
   * @param {number} count how many of the latest runs to average
   * @returns {number | null}
   */
  function averageRecent(stats, count) {
    var window = stats.recent.slice(-count);
    if (window.length === 0) {
      return null;
    }
    var total = window.reduce(function (sum, score) { return sum + score; }, 0);
    return total / window.length;
  }

  /**
   * Rebuilds stats from saved data that may be damaged or from an older file.
   * @param {unknown} raw
   */
  function restoreStats(raw) {
    if (!raw || typeof raw !== 'object' || !Number.isInteger(raw.runs) || raw.runs < 0) {
      return createStats();
    }
    var recent = Array.isArray(raw.recent) ? raw.recent.filter(isScore).slice(-MAX_RECENT_RUNS) : [];
    var bestSaved = isScore(raw.best) ? raw.best : 0;
    return {
      runs: Math.max(raw.runs, recent.length),
      best: Math.max.apply(null, [bestSaved].concat(recent)),
      last: isScore(raw.last) ? raw.last : null,
      recent: recent,
    };
  }

  return {
    createStats: createStats,
    recordRun: recordRun,
    averageRecent: averageRecent,
    restoreStats: restoreStats,
    MAX_RECENT_RUNS: MAX_RECENT_RUNS,
  };
}));

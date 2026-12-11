/**
 * Draws the recent-runs column chart into an <svg>, with a hover / keyboard
 * tooltip. Geometry comes from score-chart.js.
 */
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  // One SVG unit = one CSS pixel: the width follows the element, so text stays
  // 11px on a phone instead of shrinking with the drawing.
  var DEFAULT_WIDTH = 560;
  var MIN_WIDTH = 240;
  var BOX = {
    width: DEFAULT_WIDTH,
    height: 132,
    gutterLeft: 40,
    gutterRight: 64,
    gutterTop: 20,
    gutterBottom: 6,
    gap: 2,
    maxBarWidth: 24,
  };
  var BAR_RADIUS = 4;
  var LABEL_HALF_WIDTH = 34;
  var numberFormat = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });

  function svgEl(name, attrs, text) {
    var el = document.createElementNS(SVG_NS, name);
    Object.keys(attrs).forEach(function (key) { el.setAttribute(key, String(attrs[key])); });
    if (text !== undefined) {
      el.textContent = text;
    }
    return el;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function drawGrid(svg, layout) {
    layout.ticks.forEach(function (tick) {
      svg.appendChild(svgEl('line', {
        class: 'chart-grid', x1: layout.plot.left, x2: layout.plot.left + layout.plot.width, y1: tick.y, y2: tick.y,
      }));
      svg.appendChild(svgEl('text', {
        class: 'chart-tick', x: layout.plot.left - 6, y: tick.y + 4, 'text-anchor': 'end',
      }, numberFormat.format(tick.value)));
    });
  }

  function drawBars(svg, layout, hoveredIndex) {
    layout.bars.forEach(function (bar, i) {
      var path = root.TRexAI.scoreChart.barPath(bar, BAR_RADIUS);
      if (path) {
        svg.appendChild(svgEl('path', { class: i === hoveredIndex ? 'chart-bar is-hovered' : 'chart-bar', d: path }));
      }
    });
  }

  function drawBestLabel(svg, layout) {
    if (layout.bestIndex === -1) {
      return;
    }
    var bar = layout.bars[layout.bestIndex];
    var minX = layout.plot.left + LABEL_HALF_WIDTH;
    var maxX = layout.plot.left + layout.plot.width - LABEL_HALF_WIDTH;
    svg.appendChild(svgEl('text', {
      class: 'chart-label', x: clamp(bar.x + bar.width / 2, minX, maxX), y: bar.y - 6, 'text-anchor': 'middle',
    }, '最高 ' + numberFormat.format(bar.score)));
  }

  function drawAverage(svg, layout) {
    if (!layout.average) {
      return;
    }
    var right = layout.plot.left + layout.plot.width;
    svg.appendChild(svgEl('line', {
      class: 'chart-reference', x1: layout.plot.left, x2: right, y1: layout.average.y, y2: layout.average.y,
    }));
    svg.appendChild(svgEl('text', {
      class: 'chart-reference-label', x: right + 6, y: layout.average.y + 4,
    }, '平均 ' + numberFormat.format(layout.average.value)));
  }

  function drawEmpty(svg, width) {
    svg.appendChild(svgEl('text', {
      class: 'chart-empty', x: width / 2, y: BOX.height / 2, 'text-anchor': 'middle',
    }, '還沒有成績，開始玩就會出現'));
  }

  /**
   * @param {{svg: SVGSVGElement, tooltip: HTMLElement, list: HTMLOListElement}} els
   * @param {number} slots how many runs the chart shows
   */
  function createChartView(els, slots) {
    var layout = null;
    var hoveredIndex = -1;
    var width = DEFAULT_WIDTH;
    var lastStats = null;

    function measureWidth() {
      var measured = Math.round(els.svg.getBoundingClientRect().width);
      return measured > 0 ? Math.max(MIN_WIDTH, measured) : DEFAULT_WIDTH;
    }

    function showTooltip(index) {
      var bar = layout && layout.bars[index];
      if (!bar) {
        els.tooltip.hidden = true;
        return;
      }
      els.tooltip.replaceChildren(
        Object.assign(document.createElement('strong'), { textContent: numberFormat.format(bar.score) + ' 分' }),
        Object.assign(document.createElement('span'), { textContent: '第 ' + bar.run + ' 局' }),
      );
      els.tooltip.style.left = ((bar.x + bar.width / 2) / width * 100) + '%';
      els.tooltip.style.top = (bar.y / BOX.height * 100) + '%';
      els.tooltip.hidden = false;
    }

    function draw() {
      els.svg.replaceChildren();
      if (!layout || layout.bars.length === 0) {
        drawEmpty(els.svg, width);
        return;
      }
      drawGrid(els.svg, layout);
      drawBars(els.svg, layout, hoveredIndex);
      drawAverage(els.svg, layout);
      drawBestLabel(els.svg, layout);
    }

    function setHovered(index) {
      hoveredIndex = index;
      draw();
      showTooltip(index);
    }

    function indexFromPointer(event) {
      if (!layout || layout.bars.length === 0) {
        return -1;
      }
      var rect = els.svg.getBoundingClientRect();
      var x = (event.clientX - rect.left) / rect.width * width;
      var index = Math.floor((x - layout.plot.left) / (layout.plot.width / slots));
      return index >= 0 && index < layout.bars.length ? index : -1;
    }

    els.svg.addEventListener('pointermove', function (event) {
      var index = indexFromPointer(event);
      if (index !== hoveredIndex) {
        setHovered(index);
      }
    });
    els.svg.addEventListener('pointerleave', function () { setHovered(-1); });
    els.svg.addEventListener('blur', function () { setHovered(-1); });
    els.svg.addEventListener('keydown', function (event) {
      if (!layout || layout.bars.length === 0) {
        return;
      }
      var last = layout.bars.length - 1;
      var moves = {
        ArrowLeft: Math.max(0, (hoveredIndex === -1 ? last + 1 : hoveredIndex) - 1),
        ArrowRight: Math.min(last, hoveredIndex + 1),
        Home: 0,
        End: last,
      };
      if (event.key in moves) {
        event.preventDefault();
        setHovered(moves[event.key]);
      }
    });

    function renderList(scores, firstRun) {
      els.list.start = firstRun;
      els.list.replaceChildren.apply(els.list, scores.map(function (score) {
        return Object.assign(document.createElement('li'), { textContent: numberFormat.format(score) + ' 分' });
      }));
    }

    /**
     * @param {{runs: number, recent: number[]}} stats
     */
    function render(stats) {
      lastStats = stats;
      width = measureWidth();
      els.svg.setAttribute('viewBox', '0 0 ' + width + ' ' + BOX.height);
      var firstRun = stats.runs - stats.recent.length + 1;
      layout = root.TRexAI.scoreChart.computeChartLayout(
        stats.recent,
        Object.assign({}, BOX, { width: width, slots: slots, firstRun: firstRun }),
      );
      if (hoveredIndex >= layout.bars.length) {
        hoveredIndex = -1;
      }
      draw();
      showTooltip(hoveredIndex);
      els.svg.setAttribute('aria-label', stats.recent.length === 0
        ? '分數圖：還沒有成績'
        : '分數圖：最近 ' + stats.recent.length + ' 局，最高 ' + numberFormat.format(Math.max.apply(null, stats.recent)) +
          ' 分。用左右鍵逐局檢視。');
      renderList(stats.recent, firstRun);
    }

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(function () {
        if (lastStats && measureWidth() !== width) {
          render(lastStats);
        }
      }).observe(els.svg);
    }

    return { render: render };
  }

  root.TRexAI = root.TRexAI || {};
  root.TRexAI.chartView = { createChartView: createChartView, numberFormat: numberFormat };
}(this));

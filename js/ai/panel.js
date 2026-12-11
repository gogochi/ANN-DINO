/**
 * The training panel under the game: reads the controls declared in
 * index.html and renders the controller's view model into them.
 * All dynamic text goes through textContent.
 */
(function (root) {
  'use strict';

  var CONFIRM_WINDOW_MS = 3000;
  var TRAIN_CONFIRM_LABEL = '再按一次：換新網路並訓練';
  var NETWORK_KINDS = {
    'raw-v1': '自學型網路（原版輸入）',
    'normalized-v1': '示範訓練的網路（縮放輸入）',
  };
  var HINTS = {
    ai: '按空白鍵或 ↑ 開始，之後交給 AI 自己玩、自己學。',
    demo: '用空白鍵或 ↑ 跳；撞到後按空白鍵重來。建議用 1× 速度示範。',
  };

  function collectRefs(rootEl) {
    var refs = {};
    rootEl.querySelectorAll('[data-ref]').forEach(function (el) { refs[el.dataset.ref] = el; });
    return refs;
  }

  function setChecked(rootEl, name, value) {
    rootEl.querySelectorAll('input[name="' + name + '"]').forEach(function (input) {
      input.checked = input.value === String(value);
    });
  }

  function formatAverage(value, format) {
    return value === null ? '–' : format(Math.round(value));
  }

  function formatAccuracy(value) {
    return value === null ? '–' : Math.round(value * 100) + '%';
  }

  /**
   * @param {HTMLElement} rootEl the panel element
   * @param {{onModeChange: Function, onSpeedChange: Function, onLearningChange: Function,
   *   onAutoSaveChange: Function, onImport: Function, onAction: Function}} handlers
   * @param {number} chartSlots
   */
  function createPanel(rootEl, handlers, chartSlots) {
    var refs = collectRefs(rootEl);
    var format = root.TRexAI.chartView.numberFormat.format;
    var chart = root.TRexAI.chartView.createChartView(
      { svg: refs.chart, tooltip: refs.tooltip, list: refs.scoreList },
      chartSlots,
    );
    // Buttons with data-confirm need a second click within CONFIRM_WINDOW_MS.
    var armed = null;

    function disarm() {
      if (!armed) {
        return;
      }
      clearTimeout(armed.timer);
      armed.button.textContent = armed.label;
      delete armed.button.dataset.armed;
      armed = null;
    }

    function arm(button) {
      disarm();
      armed = { button: button, label: button.textContent, timer: setTimeout(disarm, CONFIRM_WINDOW_MS) };
      button.dataset.armed = 'true';
      button.textContent = button.dataset.confirm;
    }

    rootEl.addEventListener('change', function (event) {
      var target = event.target;
      if (target.name === 'mode') {
        handlers.onModeChange(target.value);
      } else if (target.name === 'speed') {
        handlers.onSpeedChange(Number(target.value));
      } else if (target === refs.learning) {
        handlers.onLearningChange(target.checked);
      } else if (target === refs.autoSave) {
        handlers.onAutoSaveChange(target.checked);
      } else if (target === refs.importFile && target.files.length > 0) {
        handlers.onImport(target.files[0]);
        target.value = '';
      }
    });

    rootEl.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-action]');
      if (!button) {
        return;
      }
      var isArmed = armed && armed.button === button;
      if (button.dataset.confirm && !isArmed) {
        arm(button);
        return;
      }
      disarm();
      handlers.onAction(button.dataset.action);
    });

    // The game reads the keyboard from the whole page. After a mouse click,
    // take focus off the control so Space / arrows go back to the game
    // instead of pressing the button again or changing a radio choice.
    rootEl.addEventListener('pointerup', function () {
      setTimeout(function () {
        var active = document.activeElement;
        if (active && rootEl.contains(active) && active !== refs.chart) {
          active.blur();
        }
      }, 0);
    });

    function renderDemo(view) {
      refs.demoJumps.textContent = format(view.demoCounts.jump);
      refs.demoStays.textContent = format(view.demoCounts.stay);
      refs.demoFull.hidden = !view.isDemoFull;
      refs.demoSaved.textContent = view.demoSavedText;
      refs.train.disabled = view.isTraining;
      refs.demoReplaceNote.hidden = !view.replacesNetworkOnTrain;
      // Only ask to confirm the swap when training will actually start.
      if (view.replacesNetworkOnTrain && view.canTrain) {
        refs.train.dataset.confirm = TRAIN_CONFIRM_LABEL;
      } else {
        delete refs.train.dataset.confirm;
      }
      refs.clearDemo.disabled = view.isTraining;
      refs.trainProgress.hidden = !view.isTraining;
      refs.trainProgress.value = view.trainingProgress;
      refs.accuracy.textContent = view.evaluation
        ? '跳躍判斷 ' + formatAccuracy(view.evaluation.jumpAccuracy) +
          '・不跳判斷 ' + formatAccuracy(view.evaluation.stayAccuracy)
        : '';
    }

    return {
      /**
       * @param {object} view see brain.js viewModel()
       */
      render: function (view) {
        rootEl.dataset.mode = view.mode;
        refs.hint.textContent = HINTS[view.mode];
        refs.best.textContent = format(view.stats.best);
        refs.runs.textContent = format(view.stats.runs);
        refs.last.textContent = view.stats.last === null ? '–' : format(view.stats.last);
        refs.average.textContent = formatAverage(view.average, format);
        setChecked(rootEl, 'mode', view.mode);
        setChecked(rootEl, 'speed', view.timeScale);
        refs.learning.checked = view.isLearning;
        refs.autoSave.checked = view.autoSave;
        refs.savedAt.textContent = view.savedAtText;
        refs.modelKind.textContent = NETWORK_KINDS[view.encoding] || view.encoding;
        renderDemo(view);
        chart.render(view.stats);
      },

      /**
       * @param {string} text
       * @param {'info' | 'success' | 'warning' | 'error'} tone
       */
      showMessage: function (text, tone) {
        refs.status.dataset.tone = tone;
        refs.status.textContent = text;
      },
    };
  }

  root.TRexAI = root.TRexAI || {};
  root.TRexAI.panel = { createPanel: createPanel };
}(this));

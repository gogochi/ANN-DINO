/**
 * Saving and loading the trained network.
 *
 * Model files are untrusted (they can be imported from anywhere), so parseModel
 * checks the whole structure before anything reaches synaptic's fromJSON.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TRexAI = root.TRexAI || {};
    root.TRexAI.modelStore = api;
  }
}(this, function () {
  'use strict';

  var MODEL_FORMAT = 'trex-ai-model';
  var MODEL_VERSION = 1;
  var MAX_MODEL_CHARS = 2 * 1024 * 1024; // a 3-20-20-2 network is about 100 KB
  var SQUASH_NAMES = ['LOGISTIC', 'TANH', 'IDENTITY', 'HLIM', null];

  /**
   * @param {{networkJson: {neurons: object[], connections: object[]}, stats: object,
   *   inputEncoding: string, savedAt: string}} model
   * @returns {string}
   */
  function serializeModel(model) {
    return JSON.stringify({
      format: MODEL_FORMAT,
      version: MODEL_VERSION,
      inputEncoding: model.inputEncoding,
      layerSizes: layerSizesOf(model.networkJson.neurons),
      savedAt: model.savedAt,
      stats: model.stats,
      network: model.networkJson,
    });
  }

  /** Neuron counts in order: input, hidden layers by index, output. */
  function layerSizesOf(neurons) {
    var counts = {};
    neurons.forEach(function (neuron) {
      var key = String(neuron.layer);
      counts[key] = (counts[key] || 0) + 1;
    });
    var hidden = Object.keys(counts)
      .filter(function (key) { return key !== 'input' && key !== 'output'; })
      .sort(function (a, b) { return Number(a) - Number(b); })
      .map(function (key) { return counts[key]; });
    return [counts.input || 0].concat(hidden, [counts.output || 0]);
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function isOptionalNumber(value) {
    return value === undefined || isFiniteNumber(value);
  }

  function sameSizes(a, b) {
    return a.length === b.length && a.every(function (value, i) { return value === b[i]; });
  }

  // synaptic writes hidden layers as indexes ("0", "1"); type-check before any
  // conversion so odd values like {toString: 1} cannot throw.
  function isValidLayerKey(layer) {
    if (layer === 'input' || layer === 'output') {
      return true;
    }
    return (typeof layer === 'string' && /^\d+$/.test(layer)) || (Number.isInteger(layer) && layer >= 0);
  }

  function checkNeurons(neurons) {
    if (!Array.isArray(neurons) || neurons.length === 0) {
      return '模型缺少神經元資料';
    }
    var broken = neurons.some(function (n) {
      return !n || typeof n !== 'object' || !isFiniteNumber(n.bias) || !isValidLayerKey(n.layer) ||
        !isOptionalNumber(n.state) || !isOptionalNumber(n.old) || !isOptionalNumber(n.activation) ||
        SQUASH_NAMES.indexOf(n.squash === undefined ? null : n.squash) === -1;
    });
    return broken ? '模型的神經元資料有誤' : null;
  }

  // synaptic's toJSON writes neuron indexes as strings ("0", "3"), so accept
  // plain digit strings as well as integers.
  function toIndex(value) {
    if (typeof value === 'string' && /^\d+$/.test(value)) {
      return Number(value);
    }
    return value;
  }

  function checkConnections(connections, neuronCount) {
    if (!Array.isArray(connections)) {
      return '模型缺少連線資料';
    }
    var isIndex = function (value) {
      var index = toIndex(value);
      return Number.isInteger(index) && index >= 0 && index < neuronCount;
    };
    var broken = connections.some(function (c) {
      return !c || typeof c !== 'object' || !isIndex(c.from) || !isIndex(c.to) || !isFiniteNumber(c.weight) ||
        !(c.gater === null || c.gater === undefined || isIndex(c.gater));
    });
    return broken ? '模型的連線資料有誤' : null;
  }

  function fail(error) {
    return { ok: false, error: error };
  }

  /**
   * @param {unknown} text
   * @param {{inputEncodings: string[], layerSizes: number[]}} expected
   * @returns {{ok: true, model: {network: object, inputEncoding: string, stats: unknown, savedAt: unknown}}
   *   | {ok: false, error: string}}
   */
  function parseModel(text, expected) {
    if (typeof text !== 'string') {
      return fail('讀不到模型內容');
    }
    if (text.length > MAX_MODEL_CHARS) {
      return fail('檔案太大，不是這個遊戲的模型');
    }
    var data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return fail('不是有效的 JSON 檔');
    }
    if (!data || data.format !== MODEL_FORMAT) {
      return fail('這不是 T-Rex AI 的模型檔');
    }
    if (data.version !== MODEL_VERSION) {
      var shownVersion = typeof data.version === 'number' ? data.version : '不明';
      return fail('模型檔版本 ' + shownVersion + ' 不支援，只能讀版本 ' + MODEL_VERSION);
    }
    if (expected.inputEncodings.indexOf(data.inputEncoding) === -1) {
      return fail('模型的輸入格式不同，無法使用');
    }
    var network = data.network;
    if (!network || typeof network !== 'object') {
      return fail('模型缺少網路資料');
    }
    var problem = checkNeurons(network.neurons) || checkConnections(network.connections, network.neurons.length);
    if (problem) {
      return fail(problem);
    }
    var actualSizes = layerSizesOf(network.neurons);
    if (!sameSizes(actualSizes, expected.layerSizes) || !Array.isArray(data.layerSizes) ||
        !sameSizes(data.layerSizes, expected.layerSizes)) {
      return fail('模型的網路結構是 ' + actualSizes.join('-') + '，需要 ' + expected.layerSizes.join('-'));
    }
    return {
      ok: true,
      model: { network: network, inputEncoding: data.inputEncoding, stats: data.stats, savedAt: data.savedAt },
    };
  }

  function describe(err) {
    return err && err.message ? err.message : String(err);
  }

  /**
   * One text slot in localStorage (or anything with the same three methods).
   * Failures such as a full quota or blocked storage come back as results.
   * Used for the model and for the demo recording.
   * @param {{getItem: Function, setItem: Function, removeItem: Function} | null} storage
   * @param {string} key
   */
  function createTextStore(storage, key) {
    var unavailable = fail('這個瀏覽器不允許儲存資料');

    function guard(action) {
      if (!storage) {
        return unavailable;
      }
      try {
        return action();
      } catch (err) {
        return fail('儲存空間錯誤：' + describe(err));
      }
    }

    return {
      save: function (text) {
        return guard(function () {
          storage.setItem(key, text);
          return { ok: true };
        });
      },
      load: function () {
        return guard(function () {
          var text = storage.getItem(key);
          return text === null ? { ok: false, empty: true } : { ok: true, text: text };
        });
      },
      clear: function () {
        return guard(function () {
          storage.removeItem(key);
          return { ok: true };
        });
      },
    };
  }

  return {
    serializeModel: serializeModel,
    parseModel: parseModel,
    createTextStore: createTextStore,
    MODEL_FORMAT: MODEL_FORMAT,
    MODEL_VERSION: MODEL_VERSION,
    MAX_MODEL_CHARS: MAX_MODEL_CHARS,
  };
}));

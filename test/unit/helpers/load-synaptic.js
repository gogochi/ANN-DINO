'use strict';
// synaptic.js is a browser bundle: it only exposes itself through `window`
// and ends with a line that reads the global `synaptic`. Evaluate it in this
// process with `window` aliased to the global object so Node can use it.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SYNAPTIC_PATH = path.join(__dirname, '..', '..', '..', 'js', 'synaptic.js');

function loadSynaptic() {
  if (!globalThis.synaptic) {
    globalThis.window = globalThis;
    vm.runInThisContext(fs.readFileSync(SYNAPTIC_PATH, 'utf8'), { filename: SYNAPTIC_PATH });
  }
  return globalThis.synaptic;
}

module.exports = { loadSynaptic };

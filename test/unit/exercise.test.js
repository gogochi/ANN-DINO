'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  BLANKS,
  applyBlanks,
  fillAnswers,
  renderAnswerKey,
  placeholderFor,
} = require('../../tools/exercise/blanks.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const SAMPLE = {
  number: 7,
  file: 'demo.js',
  topic: '加法',
  before: '',
  answer: '  return a + b;\n',
  blanked: '  // 【填空 7】把 a 和 b 加起來\n  return 填空(7);\n',
  ifEmpty: '沒填',
  ifWrong: '算錯',
};

test('replaces the original lines and reports where the blank ended up', () => {
  const text = 'function add(a, b) {\n  return a + b;\n}\n';

  const result = applyBlanks(text, [SAMPLE]);

  assert.equal(result.text, 'function add(a, b) {\n  // 【填空 7】把 a 和 b 加起來\n  return 填空(7);\n}\n');
  assert.deepEqual(result.placed, [{ blank: SAMPLE, line: 3 }]);
});

test('refuses to blank code that is missing or appears more than once', () => {
  assert.throws(() => applyBlanks('nothing here\n', [SAMPLE]), /demo\.js.*第 7 題.*找到 0 次/);
  assert.throws(
    () => applyBlanks('  return a + b;\n  return a + b;\n', [SAMPLE]),
    /找到 2 次/,
  );
});

test('every blank needs its placeholder, so students know what to replace', () => {
  const broken = { ...SAMPLE, blanked: '  return 0;\n' };

  assert.throws(() => applyBlanks('  return a + b;\n', [broken]), new RegExp(placeholderFor(7).replace(/[()]/g, '\\$&')));
});

test('each blank matches the current project code exactly once', () => {
  const byFile = Map.groupBy(BLANKS, (blank) => blank.file);

  byFile.forEach((blanks, file) => {
    assert.doesNotThrow(() => applyBlanks(read(file), blanks), file);
  });
});

test('filling the answers back in restores every file exactly', () => {
  const byFile = Map.groupBy(BLANKS, (blank) => blank.file);

  byFile.forEach((blanks, file) => {
    const original = read(file);
    const { text } = applyBlanks(original, blanks);

    assert.equal(fillAnswers(text, blanks), original, file);
  });
});

test('the blanks are numbered 1, 2, 3 … in order', () => {
  assert.deepEqual(BLANKS.map((b) => b.number), BLANKS.map((_, i) => i + 1));
});

test('the answer key lists the file, line and original code of every blank', () => {
  const key = renderAnswerKey([{ blank: SAMPLE, line: 3 }]);

  assert.match(key, /## 第 7 題：加法/);
  assert.match(key, /`demo\.js` 第 3 行/);
  assert.match(key, /```js\n  return a \+ b;\n```/);
  assert.match(key, /算錯/);
});

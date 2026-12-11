'use strict';
/**
 * The class exercise: which lines are blanked out for students, and the
 * text helpers that blank them, put the answers back and write the answer key.
 *
 * A blank is `before` (kept, only there to find the right spot) followed by
 * `answer` (the lines students write). In the student copy `answer` becomes
 * `blanked`, which holds the hint and the placeholder 填空(number).
 * The ifWrong notes were measured: the game's 3-20-20-2 network trained on a
 * scripted 60-jump demo (30 epochs, plain math) with each mistake. Correct
 * answers gave jump 100% / stay 97%; the mistakes gave the numbers quoted.
 */

/**
 * @typedef {object} Blank
 * @property {number} number shown to students as 【填空 number】
 * @property {string} file path from the project root
 * @property {string} topic
 * @property {string} before unchanged lines just above the answer
 * @property {string} answer the original lines students must write
 * @property {string} blanked what replaces `answer` in the student copy
 * @property {string} ifEmpty what happens while the blank is not filled
 * @property {string} ifWrong what a typical wrong answer does
 */

/** @type {ReadonlyArray<Blank>} */
const BLANKS = Object.freeze([
  {
    number: 1,
    file: 'js/synaptic.js',
    topic: '建立網路的三層',
    before: '',
    answer: [
      '    var input = new Layer(inputs);',
      '    var hidden = [];',
      '    var output = new Layer(outputs);',
      '',
    ].join('\n'),
    blanked: [
      '    // 【填空 1】建立輸入層（inputs 個神經元）、一個空的隱藏層清單、輸出層（outputs 個神經元）。',
      '    //          提示：下面的迴圈怎麼建立隱藏層？',
      '    var input = 填空(1);',
      '    var hidden = 填空(1);',
      '    var output = 填空(1);',
      '',
    ].join('\n'),
    ifEmpty: '一開頁面，上方就出現紅色提示；網路建不起來，訓練台的按鈕都沒有反應。',
    ifWrong: '層的大小對不上遊戲（3 個輸入、2 個輸出）時，訓練或讓 AI 玩會出錯。',
  },
  {
    number: 2,
    file: 'js/synaptic.js',
    topic: '把隱藏層放進清單',
    before: '      var layer = new Layer(size);\n',
    answer: '      hidden.push(layer);\n',
    blanked: [
      '      // 【填空 2】把剛建立的這一層 layer 放進隱藏層清單 hidden。',
      '      填空(2);',
      '',
    ].join('\n'),
    ifEmpty: '一開頁面，上方就出現紅色提示；網路建不起來，訓練台的按鈕都沒有反應。',
    ifWrong: '漏掉這一行時，隱藏層不會被計算，網路不管看到什麼都輸出同一個值。'
      + '訓練完「跳躍判斷 0%」，AI 永遠不跳。',
  },
  {
    number: 3,
    file: 'js/ai/policy.js',
    topic: '用網路的輸出決定要不要跳',
    before: '',
    answer: '    return output[0] - output[1] - CONFIDENCE_BIAS > 0;\n',
    blanked: [
      '    // 【填空 3】output[0] 是「跳」的分數，output[1] 是「不跳」的分數。',
      '    //          「跳」要比「不跳」多出 CONFIDENCE_BIAS 以上，才回傳 true（跳）。',
      '    return 填空(3);',
      '',
    ].join('\n'),
    ifEmpty: '按「用示範資料訓練」後，算準確率時出現提示、訓練失敗；按 ③ 讓 AI 玩時也會出現提示，AI 一直不跳。',
    ifWrong: '把「跳」和「不跳」比反時，訓練完「跳躍判斷 0%」、「不跳判斷」只剩個位數，AI 幾乎一直亂跳。',
  },
  {
    number: 4,
    file: 'js/synaptic.js',
    topic: '輸出層的誤差',
    before: '    if (isOutput)\n',
    answer: '      this.error.responsibility = this.error.projected = target - this.activation; // Eq. 10\n',
    blanked: [
      '      // 【填空 4】輸出層的誤差：正確答案 target 和這個神經元的輸出 this.activation 差多少？',
      '      this.error.responsibility = this.error.projected = 填空(4); // Eq. 10',
      '',
    ].join('\n'),
    ifEmpty: '按「用示範資料訓練」時出現提示，訓練失敗。開著「線上學習」讓 AI 玩，撞到時也會出現提示。',
    ifWrong: '減法寫反（this.activation - target）時，網路往錯的方向修正，越訓練越離譜，數值最後會爆掉；'
      + '訓練完「跳躍判斷 0%」，AI 永遠不跳。',
  },
]);

/** @param {number} number */
function placeholderFor(number) {
  return '填空(' + number + ')';
}

function countOf(text, part) {
  return text.split(part).length - 1;
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

/**
 * Replaces `from` with `to`; `from` must occur exactly once.
 * @returns {string}
 */
function replaceOnce(text, from, to, blank) {
  const found = countOf(text, from);
  if (found !== 1) {
    throw new Error(blank.file + ' 第 ' + blank.number + ' 題：要挖空的程式碼應該剛好出現 1 次，結果找到 ' + found + ' 次');
  }
  return text.replace(from, () => to);
}

/**
 * Blanks out the given blanks of one file.
 * @param {string} text file contents
 * @param {ReadonlyArray<Blank>} blanks blanks of this file
 * @returns {{text: string, placed: Array<{blank: Blank, line: number}>}}
 */
function applyBlanks(text, blanks) {
  const blankedText = blanks.reduce((current, blank) => {
    if (!blank.blanked.includes(placeholderFor(blank.number))) {
      throw new Error(blank.file + ' 第 ' + blank.number + ' 題：挖空的內容裡少了 ' + placeholderFor(blank.number));
    }
    return replaceOnce(current, blank.before + blank.answer, blank.before + blank.blanked, blank);
  }, text);
  const placed = blanks.map((blank) => ({
    blank,
    line: lineAt(blankedText, blankedText.indexOf(placeholderFor(blank.number))),
  }));
  return { text: blankedText, placed };
}

/**
 * The reverse of applyBlanks: puts every answer back.
 * @param {string} text a blanked file
 * @param {ReadonlyArray<Blank>} blanks
 * @returns {string}
 */
function fillAnswers(text, blanks) {
  return blanks.reduce(
    (current, blank) => replaceOnce(current, blank.before + blank.blanked, blank.before + blank.answer, blank),
    text,
  );
}

function renderBlank({ blank, line }) {
  return [
    '## 第 ' + blank.number + ' 題：' + blank.topic,
    '',
    '位置：`' + blank.file + '` 第 ' + line + ' 行（搜尋「填空 ' + blank.number + '」）',
    '',
    '要填回去的程式碼：',
    '',
    '```js',
    blank.answer.replace(/\n$/, ''),
    '```',
    '',
    '- **還沒填**：' + blank.ifEmpty,
    '- **填錯**：' + blank.ifWrong,
    '',
  ].join('\n');
}

/**
 * @param {ReadonlyArray<{blank: Blank, line: number}>} placed from applyBlanks
 * @returns {string} Markdown
 */
function renderAnswerKey(placed) {
  return [
    '# T-Rex 課堂版：填空答案',
    '',
    '共 ' + placed.length + ' 題。同學的檔案裡，每一題都標著「【填空 N】」，'
      + '要把 `填空(N)` 換成正確的程式碼。行號是同學拿到的檔案裡的行號。',
    '',
    ...placed.map(renderBlank),
    '## 全部填對時',
    '',
    '- 開頁面時上方沒有紅色提示，訓練台按鈕都能用。',
    '- 示範約 60 次跳躍後按「用示範資料訓練」，「跳躍判斷」和「不跳判斷」通常都在 90% 以上。',
    '- 按 ③「請 AI 玩看看」，AI 會在障礙物前起跳。',
    '',
  ].join('\n');
}

module.exports = {
  BLANKS,
  applyBlanks,
  fillAnswers,
  renderAnswerKey,
  placeholderFor,
};

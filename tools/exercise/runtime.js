/**
 * 練習版專用。還沒填的空格寫成 填空(題號)；程式執行到那裡時，
 * 畫面上方會出現紅色提示，告訴你是哪一題、在哪個檔案。
 * 全部填完之後，這個檔案就不會再有作用。
 */
(function (root) {
  'use strict';

  var BLANK_FILES = /*BLANK_FILES*/{};
  var shown = {};
  var banner = null;

  function bannerElement() {
    if (!banner) {
      banner = document.createElement('div');
      banner.className = 'exercise-banner';
      banner.setAttribute('role', 'alert');
      banner.style.cssText = [
        'position: fixed', 'top: 0', 'left: 0', 'right: 0', 'z-index: 10',
        'padding: 8px 16px', 'border-bottom: 2px solid #b3261e',
        'background: #fbeceb', 'color: #b3261e',
        'font: 600 14px/1.5 "Noto Sans TC", "Microsoft JhengHei", sans-serif',
      ].join(';');
      document.body.appendChild(banner);
    }
    return banner;
  }

  function show(message) {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', function () { show(message); });
      return;
    }
    var line = document.createElement('p');
    line.style.margin = '0';
    line.textContent = message;
    bannerElement().appendChild(line);
  }

  /**
   * Stands in for code a student has not written yet.
   * @param {number} number the blank's number
   */
  root['填空'] = function (number) {
    var message = '【填空 ' + number + '】還沒完成：打開 ' + (BLANK_FILES[number] || '程式碼') +
      '，搜尋「填空 ' + number + '」。';
    if (!shown[number]) {
      shown[number] = true;
      show(message);
    }
    throw new Error(message);
  };
}(this));

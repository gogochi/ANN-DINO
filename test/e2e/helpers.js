// @ts-check
'use strict';
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { expect } = require('@playwright/test');

// Opened the way most people will open it: double-clicking index.html.
const GAME_URL = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

/**
 * Opens the game and collects page errors so tests can assert there were none.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<string[]>}
 */
async function openGame(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(GAME_URL);
  await page.waitForFunction(() => Boolean(window.Runner && Runner.instance_ && Runner.instance_.tRex));
  return errors;
}

/** @param {import('@playwright/test').Page} page */
async function startPlaying(page) {
  await page.keyboard.press('Space');
  await page.waitForFunction(() => Runner.instance_.activated);
}

/**
 * Step 3 of the flow: the AI plays.
 * @param {import('@playwright/test').Page} page
 */
async function startAiPlaying(page) {
  await chooseMode(page, 'ai');
  await startPlaying(page);
}

/** @param {import('@playwright/test').Page} page @param {number} scale */
async function chooseSpeed(page, scale) {
  await page.click(`label:has(input[name=speed][value="${scale}"])`);
}

/** @param {import('@playwright/test').Page} page @param {'ai' | 'demo'} mode */
async function chooseMode(page, mode) {
  await page.click(`label:has(input[name=mode][value=${mode}])`);
}

/** @param {import('@playwright/test').Page} page @param {string} ref */
async function readNumber(page, ref) {
  const text = await page.textContent(`[data-ref=${ref}]`);
  return Number(String(text).replace(/,/g, ''));
}

/** @param {import('@playwright/test').Page} page @param {number} count @param {number} timeout */
async function waitForRuns(page, count, timeout) {
  await expect.poll(() => readNumber(page, 'runs'), { timeout }).toBeGreaterThanOrEqual(count);
}

/**
 * Lets the current run end and keeps the game from restarting, so the
 * scoreboard stops changing.
 * @param {import('@playwright/test').Page} page
 */
async function stopAfterThisRun(page) {
  await chooseMode(page, 'demo');
  await page.waitForFunction(() => Runner.instance_.crashed, null, { timeout: 60_000 });
}

/**
 * Records every crash score in window.__scores for the test to read.
 * @param {import('@playwright/test').Page} page
 */
async function recordScores(page) {
  await page.evaluate(() => {
    const runner = Runner.instance_;
    const onCrash = runner.hooks.onCrash;
    window.__scores = [];
    runner.hooks.onCrash = () => {
      window.__scores.push(runner.distanceMeter.getActualDistance(Math.ceil(runner.distanceRan)));
      onCrash();
    };
  });
}

/**
 * A stand-in for a human: presses jump through the game's normal key handler
 * when the next obstacle is close, and restarts after a crash.
 * @param {import('@playwright/test').Page} page
 */
async function installScriptedPlayer(page) {
  await page.evaluate(() => {
    const runner = Runner.instance_;
    const onStep = runner.hooks.onStep;
    const onCrash = runner.hooks.onCrash;
    const T_REX_X = 50;
    const LEAD_FRAMES = 14;
    const press = (type) => ({ keyCode: 38, type, preventDefault() {} });
    window.__playerActive = true;
    runner.hooks.onCrash = () => {
      onCrash();
      if (window.__playerActive) setTimeout(() => runner.restart(), 50);
    };
    runner.hooks.onStep = (deltaTime) => {
      onStep(deltaTime);
      const obstacle = runner.horizon.obstacles[0];
      const ready = window.__playerActive && !runner.crashed && !runner.tRex.jumping &&
        runner.runningTime > runner.config.CLEAR_TIME && obstacle;
      if (!ready) return;
      const gap = obstacle.xPos - T_REX_X;
      if (gap > 0 && gap < runner.currentSpeed * LEAD_FRAMES + 5 * obstacle.size) {
        runner.onKeyDown(press('keydown'));
        runner.onKeyUp(press('keyup'));
      }
    };
  });
}

/** @param {number[]} values */
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

module.exports = {
  GAME_URL,
  openGame,
  startPlaying,
  startAiPlaying,
  chooseSpeed,
  chooseMode,
  readNumber,
  waitForRuns,
  stopAfterThisRun,
  recordScores,
  installScriptedPlayer,
  median,
};

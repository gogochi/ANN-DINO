// @ts-check
const { test, expect } = require('@playwright/test');
const {
  openGame,
  startPlaying,
  chooseSpeed,
  chooseMode,
  readNumber,
  installScriptedPlayer,
} = require('./helpers');

/**
 * Records a short demo with the scripted player, then lets the run end so the
 * counts stop changing.
 * @param {import('@playwright/test').Page} page
 */
async function recordShortDemo(page) {
  await chooseMode(page, 'demo');
  await chooseSpeed(page, 4);
  await installScriptedPlayer(page);
  await startPlaying(page);
  await expect.poll(() => readNumber(page, 'demoJumps'), { timeout: 60_000 }).toBeGreaterThanOrEqual(5);
  await page.evaluate(() => { window.__playerActive = false; });
  await page.waitForFunction(() => Runner.instance_.crashed, null, { timeout: 60_000 });
  return { jumps: await readNumber(page, 'demoJumps'), stays: await readNumber(page, 'demoStays') };
}

async function reload(page) {
  await page.reload();
  await page.waitForFunction(() => Boolean(Runner.instance_ && Runner.instance_.tRex));
}

test('the demo recording is still there after reloading the page', async ({ page }) => {
  await openGame(page);
  const before = await recordShortDemo(page);

  await reload(page);

  expect(await readNumber(page, 'demoJumps')).toBe(before.jumps);
  expect(await readNumber(page, 'demoStays')).toBe(before.stays);
  await expect(page.locator('[data-ref=demoSaved]')).toHaveText('已載入上次的示範紀錄');
});

test('clearing the demo also deletes the saved recording', async ({ page }) => {
  await openGame(page);
  await recordShortDemo(page);

  await page.click('button[data-action=clearDemo]');
  await reload(page);

  await expect(page.locator('[data-ref=demoJumps]')).toHaveText('0');
  await expect(page.locator('[data-ref=demoStays]')).toHaveText('0');
});

test('with autosave off the recording is kept only until the page closes', async ({ page }) => {
  await openGame(page);
  await page.click('label:has([data-ref=autoSave])');
  await expect(page.locator('[data-ref=demoSaved]')).toContainText('自動存檔已關閉');
  await recordShortDemo(page);

  await reload(page);

  await expect(page.locator('[data-ref=demoJumps]')).toHaveText('0');
});

test('resetting the model keeps the demo recording', async ({ page }) => {
  await openGame(page);
  const before = await recordShortDemo(page);

  await page.click('[data-ref=reset]');
  await page.click('[data-ref=reset]');
  await reload(page);

  expect(await readNumber(page, 'demoJumps')).toBe(before.jumps);
});

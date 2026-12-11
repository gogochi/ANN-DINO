// @ts-check
const { test, expect } = require('@playwright/test');
const {
  openGame,
  startPlaying,
  startAiPlaying,
  chooseSpeed,
  chooseMode,
  readNumber,
  recordScores,
  installScriptedPlayer,
  median,
} = require('./helpers');

// The untrained self-taught AI's median is about 55 points.
const MIN_MEDIAN_AFTER_IMITATION = 200;

test('the AI learns to play from a demonstration', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await openGame(page);
  await chooseMode(page, 'demo');
  await expect(page.locator('.rec-badge')).toBeVisible();
  await chooseSpeed(page, 4);
  await installScriptedPlayer(page);
  await startPlaying(page);

  await expect.poll(() => readNumber(page, 'demoJumps'), { timeout: 120_000 }).toBeGreaterThanOrEqual(60);
  await page.evaluate(() => { window.__playerActive = false; });
  await expect(page.locator('#ai-panel')).toHaveAttribute('data-next-step', '2');
  await expect(page.locator('[data-ref=demoReplaceNote]')).toBeVisible();

  const train = page.locator('[data-ref=train]');
  await train.click();
  await expect(train).toHaveText('再按一次：換新網路並訓練');
  await train.click();
  // The new network only replaces the old one once training has finished.
  expect(await page.locator('[data-ref=modelKind]').textContent()).toBe('自學型網路（原版輸入）');
  await expect(page.locator('[data-ref=status]')).toHaveText('訓練完成。按 ③「請 AI 玩看看」看它能拿幾分。', { timeout: 120_000 });
  await expect(page.locator('[data-ref=modelKind]')).toHaveText('示範訓練的網路（縮放輸入）');
  await expect(page.locator('[data-ref=accuracy]')).toContainText('跳躍判斷');
  await expect(page.locator('[data-ref=demoReplaceNote]')).toBeHidden();
  await expect(page.locator('#ai-panel')).toHaveAttribute('data-next-step', '3');

  await recordScores(page);
  // Learning while playing is off by default, so the score shows only what the demo taught.
  await expect(page.locator('[data-ref=learning]')).not.toBeChecked();
  await chooseMode(page, 'ai');
  await chooseSpeed(page, 16);
  await page.evaluate(() => { if (Runner.instance_.crashed) Runner.instance_.restart(); });
  await page.waitForTimeout(45_000);

  const scores = await page.evaluate(() => window.__scores);
  expect(scores.length).toBeGreaterThanOrEqual(3);
  expect(median(scores)).toBeGreaterThanOrEqual(MIN_MEDIAN_AFTER_IMITATION);
  expect(errors).toEqual([]);

  await page.reload();
  await expect(page.locator('[data-ref=modelKind]')).toHaveText('示範訓練的網路（縮放輸入）');
});

test('training waits until there are enough demonstrated jumps', async ({ page }) => {
  await openGame(page);
  await chooseMode(page, 'demo');

  await page.locator('[data-ref=train]').click();

  await expect(page.locator('[data-ref=status]')).toHaveText('至少要示範 10 次跳躍，目前 0 次');
  await expect(page.locator('[data-ref=modelKind]')).toHaveText('自學型網路（原版輸入）');
});

test('switching to demo mode in mid-air does not record a jump the player never made', async ({ page }) => {
  await openGame(page);
  await startAiPlaying(page);
  await page.waitForFunction(() => Runner.instance_.runningTime > Runner.instance_.config.CLEAR_TIME);
  // Jump ourselves: an untrained network with learning off may never jump.
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => Runner.instance_.tRex.jumping, null, { polling: 'raf' });

  await chooseMode(page, 'demo');
  await page.waitForTimeout(500);

  expect(await readNumber(page, 'demoJumps')).toBe(0);
});

test('demo runs are reported but not counted as the model\'s scores', async ({ page }) => {
  await openGame(page);
  await chooseMode(page, 'demo');
  await chooseSpeed(page, 16);
  await startPlaying(page);

  await expect(page.locator('[data-ref=status]')).toContainText('示範這局', { timeout: 60_000 });
  await expect(page.locator('[data-ref=runs]')).toHaveText('0');
  await expect(page.locator('[data-ref=best]')).toHaveText('0');
});

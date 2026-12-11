// @ts-check
const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const {
  openGame,
  startAiPlaying,
  chooseSpeed,
  readNumber,
  waitForRuns,
  stopAfterThisRun,
} = require('./helpers');

test('a saved model comes back after reloading the page', async ({ page }) => {
  await openGame(page);
  await startAiPlaying(page);
  await chooseSpeed(page, 16);
  await waitForRuns(page, 3, 60_000);
  await stopAfterThisRun(page);
  const runs = await readNumber(page, 'runs');

  await page.click('button[data-action=save]');
  await expect(page.locator('[data-ref=status]')).toHaveText('模型已儲存在這個瀏覽器。');
  await expect(page.locator('[data-ref=savedAt]')).toContainText('上次儲存');

  await page.reload();
  await page.waitForFunction(() => Boolean(Runner.instance_ && Runner.instance_.tRex));
  await expect(page.locator('[data-ref=status]')).toContainText('已載入上次儲存的模型');
  await expect(page.locator('[data-ref=savedAt]')).toContainText('上次儲存');
  expect(await readNumber(page, 'runs')).toBe(runs);
});

test('an exported file can be imported again after a reset', async ({ page }, testInfo) => {
  await openGame(page);
  await startAiPlaying(page);
  await chooseSpeed(page, 16);
  await waitForRuns(page, 3, 60_000);
  await stopAfterThisRun(page);
  const runs = await readNumber(page, 'runs');
  const best = await readNumber(page, 'best');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('button[data-action=exportModel]'),
  ]);
  const filePath = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(filePath);
  const saved = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  expect(download.suggestedFilename()).toMatch(/^trex-model-.*\.json$/);
  expect(saved.format).toBe('trex-ai-model');
  expect(saved.inputEncoding).toBe('raw-v1');
  expect(saved.stats.runs).toBe(runs);

  await page.click('[data-ref=reset]');
  await page.click('[data-ref=reset]');
  await expect(page.locator('[data-ref=runs]')).toHaveText('0');

  await page.setInputFiles('[data-ref=importFile]', filePath);
  await expect(page.locator('[data-ref=status]')).toContainText('已匯入');
  expect(await readNumber(page, 'runs')).toBe(runs);
  expect(await readNumber(page, 'best')).toBe(best);
});

test('a file that is not a model is refused with a clear message', async ({ page }) => {
  await openGame(page);

  await page.setInputFiles('[data-ref=importFile]', {
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ hello: 'world' })),
  });

  await expect(page.locator('[data-ref=status]')).toHaveText('無法載入模型：這不是 T-Rex AI 的模型檔');
  await expect(page.locator('[data-ref=status]')).toHaveAttribute('data-tone', 'error');
  await expect(page.locator('[data-ref=modelKind]')).toHaveText('自學型網路（原版輸入）');
});

test('reset only happens on a second click within three seconds', async ({ page }) => {
  await openGame(page);
  const reset = page.locator('[data-ref=reset]');

  await reset.click();
  await expect(reset).toHaveText('再按一次確認重置');
  await expect(page.locator('[data-ref=status]')).toHaveText('');

  await expect(reset).toHaveText('重置', { timeout: 5_000 });
});

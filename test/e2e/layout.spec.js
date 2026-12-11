// @ts-check
const { test, expect } = require('@playwright/test');
const { openGame } = require('./helpers');

for (const width of [320, 768, 1024, 1440]) {
  test(`panel fits without horizontal scrolling at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await openGame(page);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: testInfo.outputPath(`panel-${width}.png`), fullPage: true });

    expect(overflow).toBeLessThanOrEqual(0);
    const canvas = await page.locator('.runner-canvas').boundingBox();
    const panel = await page.locator('#ai-panel').boundingBox();
    expect(panel.y).toBeGreaterThanOrEqual(canvas.y + canvas.height);
  });
}

test('the panel can be used with the keyboard alone', async ({ page }) => {
  await openGame(page);

  await page.locator('input[name=speed][value="4"]').focus();
  await page.keyboard.press('ArrowRight');

  await expect(page.locator('input[name=speed][value="8"]')).toBeChecked();
  expect(await page.evaluate(() => Runner.instance_.timeScale)).toBe(8);
});

test('the three steps sit side by side on a desktop and stack on a phone', async ({ page }) => {
  await openGame(page);
  const tops = () => page.locator('.step').evaluateAll((steps) => steps.map((s) => s.getBoundingClientRect().top));

  const wide = await tops();
  await page.setViewportSize({ width: 360, height: 900 });
  const narrow = await tops();

  expect(new Set(wide.map(Math.round)).size).toBe(1);
  expect(narrow[0]).toBeLessThan(narrow[1]);
  expect(narrow[1]).toBeLessThan(narrow[2]);
});

test('the steps come in the order demonstrate, train, let the AI play', async ({ page }) => {
  await openGame(page);

  const titles = await page.locator('.step__title').allTextContents();

  expect(titles).toEqual(['我來示範', '用示範資料訓練', '請 AI 玩看看']);
});

test('learning while playing sits next to autosave in the settings', async ({ page }) => {
  await openGame(page);

  const row = page.locator('.settings__row:has([data-ref=autoSave])');

  await expect(row.locator('[data-ref=learning]')).toHaveCount(1);
  await expect(page.locator('.step [data-ref=learning]')).toHaveCount(0);
  const [autoSave, learning] = await Promise.all([
    row.locator('label:has([data-ref=autoSave])').boundingBox(),
    row.locator('label:has([data-ref=learning])').boundingBox(),
  ]);
  expect(Math.abs(autoSave.y - learning.y)).toBeLessThan(4);
});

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

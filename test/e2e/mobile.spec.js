// @ts-check
const { test, expect, devices } = require('@playwright/test');
const { openGame } = require('./helpers');

test.use({ ...devices['Pixel 5'] });

test('on a phone the panel can still be tapped after the game starts', async ({ page }) => {
  await openGame(page);

  await page.locator('.runner-canvas').tap();
  await page.waitForFunction(() => Runner.instance_.activated && Boolean(document.querySelector('.controller')));
  await page.locator('label:has(input[name=speed][value="4"])').tap();

  await expect(page.locator('input[name=speed][value="4"]')).toBeChecked();
  expect(await page.evaluate(() => Runner.instance_.timeScale)).toBe(4);
});

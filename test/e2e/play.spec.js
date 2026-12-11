// @ts-check
const { test, expect } = require('@playwright/test');
const { openGame, startAiPlaying, chooseSpeed, chooseMode, readNumber, waitForRuns } = require('./helpers');

test('starts at step 1, demonstrating, with an empty scoreboard', async ({ page }) => {
  const errors = await openGame(page);

  await expect(page.locator('input[name=mode][value=demo]')).toBeChecked();
  await expect(page.locator('.rec-badge')).toBeVisible();
  await expect(page.locator('#ai-panel')).toHaveAttribute('data-next-step', '1');
  await expect(page.locator('[data-ref=trainReadiness]')).toHaveText('至少要示範 10 次跳躍，目前 0 次');
  await expect(page.locator('[data-ref=learning]')).not.toBeChecked();
  await expect(page.locator('[data-ref=learningNote]')).toBeHidden();
  await expect(page.locator('[data-ref=best]')).toHaveText('0');
  await expect(page.locator('[data-ref=runs]')).toHaveText('0');
  await expect(page.locator('.chart-empty')).toHaveText('還沒有成績，開始玩就會出現');
  await expect(page.locator('[data-ref=modelKind]')).toHaveText('自學型網路（原版輸入）');
  await expect(page.locator('[data-ref=hint]')).toContainText('按空白鍵');
  expect(errors).toEqual([]);
});

test('fast-forward runs many game steps per frame and 1x runs at normal speed', async ({ page }) => {
  await openGame(page);
  await startAiPlaying(page);

  const measureSpeedup = () => page.evaluate(() => new Promise((resolve) => {
    const runner = Runner.instance_;
    const onStep = runner.hooks.onStep;
    let gameTime = 0;
    runner.hooks.onStep = (deltaTime) => { gameTime += deltaTime; onStep(deltaTime); };
    const start = performance.now();
    setTimeout(() => {
      runner.hooks.onStep = onStep;
      resolve(gameTime / (performance.now() - start));
    }, 2000);
  }));

  await chooseSpeed(page, 16);
  const fast = await measureSpeedup();
  await chooseSpeed(page, 1);
  const normal = await measureSpeedup();

  expect(fast).toBeGreaterThan(8);
  expect(normal).toBeGreaterThan(0.5);
  expect(normal).toBeLessThan(1.5);
});

test('every AI run shows up in the scoreboard, the chart and the score list', async ({ page }) => {
  const errors = await openGame(page);
  await startAiPlaying(page);
  await chooseSpeed(page, 16);

  await waitForRuns(page, 5, 60_000);

  const runs = await readNumber(page, 'runs');
  const listed = (await page.locator('[data-ref=scoreList] li').allTextContents())
    .map((text) => Number(text.replace(/[^\d]/g, '')));
  expect(listed.length).toBeGreaterThanOrEqual(5);
  expect(listed.length).toBeLessThanOrEqual(runs + 1);
  expect(await page.locator('.chart-bar').count()).toBeGreaterThanOrEqual(5);
  expect(await readNumber(page, 'best')).toBeGreaterThanOrEqual(Math.max(...listed.slice(0, 5)));
  await expect(page.locator('.chart-reference-label')).toContainText('平均');
  await expect(page.locator('.chart-label')).toContainText('最高');
  expect(errors).toEqual([]);
});

test('the chart tooltip works with the mouse and the keyboard', async ({ page }) => {
  await openGame(page);
  await startAiPlaying(page);
  await chooseSpeed(page, 16);
  await waitForRuns(page, 3, 60_000);

  const firstBar = page.locator('.chart-bar').first();
  await firstBar.hover();
  await expect(page.locator('[data-ref=tooltip]')).toBeVisible();
  await expect(page.locator('[data-ref=tooltip]')).toContainText('第 1 局');

  await page.mouse.move(0, 0);
  await expect(page.locator('[data-ref=tooltip]')).toBeHidden();

  await page.locator('[data-ref=chart]').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('[data-ref=tooltip]')).toContainText('第 1 局');
});

test('choosing to demonstrate switches back to normal speed', async ({ page }) => {
  await openGame(page);
  await chooseMode(page, 'ai');
  await chooseSpeed(page, 16);

  await chooseMode(page, 'demo');

  await expect(page.locator('input[name=speed][value="1"]')).toBeChecked();
  expect(await page.evaluate(() => Runner.instance_.timeScale)).toBe(1);
});

/**
 * Saves the model and returns its weights and biases as text, to see whether
 * learning changed them. Left out: activations, which change on every step,
 * and input-layer biases, which synaptic zeroes on first use and never reads.
 */
async function savedWeights(page) {
  await page.click('button[data-action=save]');
  return page.evaluate(() => {
    const { network } = JSON.parse(localStorage.getItem('trex-ai-model'));
    return JSON.stringify({
      weights: network.connections.map((c) => c.weight),
      biases: network.neurons.filter((n) => n.layer !== 'input').map((n) => n.bias),
    });
  });
}

test('the AI keeps its network fixed unless learning while playing is switched on', async ({ page }) => {
  await openGame(page);
  const untouched = await savedWeights(page);
  await startAiPlaying(page);
  await chooseSpeed(page, 16);

  await waitForRuns(page, 5, 60_000);
  const afterFixedRuns = await savedWeights(page);
  await page.click('label:has([data-ref=learning])');
  await expect(page.locator('[data-ref=learningNote]')).toHaveText('「線上學習」開著時，成績不能拿來和別人比。');
  const runs = await readNumber(page, 'runs');
  await waitForRuns(page, runs + 5, 60_000);
  const afterLearningRuns = await savedWeights(page);

  expect(afterFixedRuns).toBe(untouched);
  expect(afterLearningRuns).not.toBe(untouched);
});

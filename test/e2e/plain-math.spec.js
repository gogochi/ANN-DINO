// @ts-check
const { test, expect } = require('@playwright/test');
const { openGame } = require('./helpers');

/** A saved demo with enough jumps (close cactus) and stays (far cactus) to train on. */
async function seedDemo(page) {
  await page.evaluate(() => {
    const samples = [];
    for (let i = 0; i < 40; i++) samples.push([80 + (i % 5) * 4, 1 + (i % 3), 70, 1]);
    for (let i = 0; i < 300; i++) samples.push([150 + (i % 40) * 10, 1 + (i % 3), 70, 0]);
    localStorage.setItem('trex-ai-demo', JSON.stringify({ format: 'trex-ai-demo', version: 1, samples }));
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(Runner.instance_ && Runner.instance_.tRex));
}

test('training runs the Neuron code in synaptic.js, so changes to it take effect', async ({ page }) => {
  await openGame(page);
  await seedDemo(page);
  await page.evaluate(() => {
    const calls = { activate: 0, propagate: 0 };
    const proto = synaptic.Neuron.prototype;
    const { activate, propagate } = proto;
    proto.activate = function (...args) { calls.activate++; return activate.apply(this, args); };
    proto.propagate = function (...args) { calls.propagate++; return propagate.apply(this, args); };
    window.__neuronCalls = calls;
  });

  await page.click('[data-ref=train]');
  await page.click('[data-ref=train]');
  await expect(page.locator('[data-ref=status]')).toHaveAttribute('data-tone', 'success', { timeout: 60_000 });

  const calls = await page.evaluate(() => window.__neuronCalls);
  expect(calls.activate).toBeGreaterThan(0);
  expect(calls.propagate).toBeGreaterThan(0);
});

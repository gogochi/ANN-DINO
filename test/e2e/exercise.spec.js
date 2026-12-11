// @ts-check
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const { buildExercise } = require('../../tools/build-exercise.js');
const { BLANKS, fillAnswers } = require('../../tools/exercise/blanks.js');

/** Builds the student copy into this test's output folder. */
function buildStudentCopy(testInfo) {
  const dir = testInfo.outputPath('student');
  buildExercise(dir);
  return dir;
}

/** @param {import('@playwright/test').Page} page @param {string} dir */
async function openCopy(page, dir) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(pathToFileURL(path.join(dir, 'index.html')).href);
  await page.waitForFunction(() => Boolean(window.Runner && Runner.instance_ && Runner.instance_.tRex));
  return errors;
}

test('the student copy tells students which blank to fill in first', async ({ page }, testInfo) => {
  const dir = buildStudentCopy(testInfo);

  await openCopy(page, dir);

  await expect(page.locator('.exercise-banner')).toHaveText('【填空 1】還沒完成：打開 js/synaptic.js，搜尋「填空 1」。');
});

test('with every answer filled in, the student copy plays like the original', async ({ page }, testInfo) => {
  const dir = buildStudentCopy(testInfo);
  Map.groupBy(BLANKS, (blank) => blank.file).forEach((blanks, file) => {
    const target = path.join(dir, file);
    fs.writeFileSync(target, fillAnswers(fs.readFileSync(target, 'utf8'), blanks));
  });

  const errors = await openCopy(page, dir);
  await page.click('label:has(input[name=mode][value=ai])');
  await page.keyboard.press('Space');
  await page.click('label:has(input[name=speed][value="16"])');
  await expect.poll(async () => Number(await page.textContent('[data-ref=runs]')), { timeout: 60_000 })
    .toBeGreaterThanOrEqual(2);

  await expect(page.locator('.exercise-banner')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the student copy holds only what the game needs to run', async ({}, testInfo) => {
  const dir = buildStudentCopy(testInfo);

  const entries = fs.readdirSync(dir).sort();

  expect(entries).toEqual(['assets', 'css', 'index.html', 'js']);
  expect(fs.existsSync(path.join(dir, 'js', 'exercise.js'))).toBe(true);
});

#!/usr/bin/env node
'use strict';
/**
 * Builds the class exercise:
 *   dist/T-Rex-課堂版.zip       the game with some lines blanked out, for students
 *   dist/T-Rex-課堂版-答案.md   the lines to fill back in, for the teacher
 * Usage: npm run build:exercise   (needs the `zip` command)
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { BLANKS, applyBlanks, renderAnswerKey } = require('./exercise/blanks.js');

const ROOT = path.join(__dirname, '..');
const RUNTIME_PATHS = ['index.html', 'css', 'js', 'assets'];
const RUNTIME_TEMPLATE = path.join(__dirname, 'exercise', 'runtime.js');
const SYNAPTIC_TAG = '<script src="js/synaptic.js"></script>';
const EXERCISE_TAG = '<script src="js/exercise.js"></script>';
const NAME = 'T-Rex-課堂版';
const FOLDER_IN_ZIP = 'T-Rex';

function writeBlankedFiles(outDir) {
  const placed = [];
  Map.groupBy(BLANKS, (blank) => blank.file).forEach((blanks, file) => {
    const target = path.join(outDir, file);
    const result = applyBlanks(fs.readFileSync(target, 'utf8'), blanks);
    fs.writeFileSync(target, result.text);
    placed.push(...result.placed);
  });
  return placed.sort((a, b) => a.blank.number - b.blank.number);
}

function writeExerciseRuntime(outDir) {
  const files = Object.fromEntries(BLANKS.map((blank) => [blank.number, blank.file]));
  const runtime = fs.readFileSync(RUNTIME_TEMPLATE, 'utf8').replace('/*BLANK_FILES*/{}', JSON.stringify(files));
  fs.writeFileSync(path.join(outDir, 'js', 'exercise.js'), runtime);

  const indexPath = path.join(outDir, 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  if (html.split(SYNAPTIC_TAG).length !== 2) {
    throw new Error('index.html 裡找不到唯一的 ' + SYNAPTIC_TAG);
  }
  fs.writeFileSync(indexPath, html.replace(SYNAPTIC_TAG, () => EXERCISE_TAG + '\n        ' + SYNAPTIC_TAG));
}

/**
 * Writes the student copy (runtime files only, with the blanks) into outDir.
 * @param {string} outDir replaced if it exists
 * @returns {Array<{blank: object, line: number}>} where each blank ended up
 */
function buildExercise(outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  RUNTIME_PATHS.forEach((entry) => {
    fs.cpSync(path.join(ROOT, entry), path.join(outDir, entry), { recursive: true });
  });
  const placed = writeBlankedFiles(outDir);
  writeExerciseRuntime(outDir);
  return placed;
}

function main() {
  const dist = path.join(ROOT, 'dist');
  const stage = path.join(dist, FOLDER_IN_ZIP);
  const zipPath = path.join(dist, NAME + '.zip');
  const keyPath = path.join(dist, NAME + '-答案.md');

  const placed = buildExercise(stage);
  fs.rmSync(zipPath, { force: true });
  execFileSync('zip', ['-r', '-q', '-X', zipPath, FOLDER_IN_ZIP], { cwd: dist });
  fs.writeFileSync(keyPath, renderAnswerKey(placed));
  fs.rmSync(stage, { recursive: true, force: true });

  process.stdout.write('學生版：' + zipPath + '\n答案：' + keyPath + '\n');
}

if (require.main === module) {
  main();
}

module.exports = { buildExercise };

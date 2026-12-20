'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wanderer-build-'));
const target = path.join(tmp, 'index.html');
function run(...args) {
  const result = spawnSync(process.execPath, [path.join(tmp, 'build.cjs'), ...args], { cwd: os.tmpdir(), encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}
function ok(result) {
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
try {
  fs.cpSync(path.join(root, 'src'), path.join(tmp, 'src'), { recursive: true });
  fs.copyFileSync(path.join(root, 'build.cjs'), path.join(tmp, 'build.cjs'));
  const expected = fs.readFileSync(path.join(root, 'index.html'));
  assert.notEqual(run('--check').status, 0, 'missing output must fail');
  ok(run());
  assert.deepEqual(fs.readFileSync(target), expected, 'fresh build must reproduce checked-in game');
  ok(run('--check'));
  fs.appendFileSync(path.join(tmp, 'src', 'style.css'), '\n/* build-test source change */\n');
  const stale = run('--check');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /missing or stale/);
  assert.deepEqual(fs.readFileSync(target), expected, '--check must not overwrite stale output');
  ok(run());
  assert.notDeepEqual(fs.readFileSync(target), expected, 'source edits must reach output');
  ok(run('--check'));
  const zh = path.join(tmp, 'src/text/zh-Hant.js'), rules = path.join(tmp, 'src/core.js');
  for (const [file, change, message] of [
    [zh, t => t.replace("'action.rest':'休息恢復體力',", ''), /missing text for action\.rest/],
    [zh, t => t.replace('抵達{town}', '抵達{place}'), /variables differ in action\.arrive/],
    [zh, t => t.replace("'action.rest':", "'action.nap':'小睡','action.rest':"), /unknown message action\.nap/],
    [rules, t => t + "\nfunction wrong(n){return n.role==='商人';}\n", /core\.js:\d+ compares displayed wording/],
    [rules, t => t + "\nfunction wrong(){log('下雨了。');}\n", /core\.js:\d+ writes wording into the journal/],
    [rules, t => t + "\nfunction wrong(){log('journal.rain');}\n", /core\.js:\d+ uses unknown message journal\.rain/]
  ]) {
    const original = fs.readFileSync(file, 'utf8');
    assert.notEqual(change(original), original);
    fs.writeFileSync(file, change(original));
    const failed = run();
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, message);
    fs.writeFileSync(file, original);
  }
  // An unfinished language is listed without stopping the build, but a wrong variable still fails.
  const en = path.join(tmp, 'src/text/en.js'), english = fs.readFileSync(en, 'utf8');
  fs.writeFileSync(en, english.replace(/  'action\.rest':.*\r?\n/, ''));
  const partial = run();
  ok(partial);
  assert.match(partial.stderr, /Not translated yet\nen: missing text for action\.rest/);
  fs.writeFileSync(en, english.replace('Arriving in {town}', 'Arriving in {place}'));
  const wrong = run();
  assert.notEqual(wrong.status, 0);
  assert.match(wrong.stderr, /en: variables differ in action\.arrive/);
  fs.writeFileSync(en, english);
  assert.notEqual(run('--preview-lang=xx').status, 0);
  ok(run());
  console.log('PASS: text tables and wording comparisons are checked');
  console.log('PASS: single-file generation, reproducibility, missing/stale output rejection and rebuild');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

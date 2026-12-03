// 2 December 2026 (a play-through of Body update 82): Reset body puts the mirror body back where a mirror shows you, as
// Reset brain view does, and leaves the brain where the player left it. Before, a mirror body carried with Space, even
// behind the player and out of the picture, stayed there after Reset body, with no cue; only Reset brain view brought it
// back. These read the game's own source, as tests/cam70.test.mjs does (the simulation needs the whole body rig to run),
// and check the words that say what the two resets do. The page itself is checked by tests/browser-mirror-reset.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHELL, RESET_HELP, shellText } from '../scene/src/ns-text.mjs';

const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
const fnBody = (name, from = 0) => {
  const i = appSrc.indexOf(`function ${name}`, from); assert.ok(i >= 0, `function ${name} in ns-app`);
  const ls = appSrc.lastIndexOf('\n', i) + 1, ind = appSrc.slice(ls, i).match(/^\s*/)[0];
  const j = appSrc.indexOf(`\n${ind}function `, i + 10);
  return appSrc.slice(i, j > i ? j : i + 20000);
};

test('the simulation\'s Reset body drops the mirror body\'s carried place, as Reset brain view does, and keeps the brain', () => {
  const sim = fnBody('resetBody(state)');
  assert.match(sim, /objectCarry: \{ \.\.\.ReferenceGraph\.clearObjectCarry\(state\.objectCarry\), mirror: null \}/);
  assert.doesNotMatch(sim, /brainKeyOffset|initialBrainState|orbit: \{ yaw: 0/, 'the brain\'s place and view are not touched');
  assert.match(fnBody('resetBrainView(state)'), /mirror: null/, 'Reset brain view still puts it back too');
});

test('the game\'s Reset body turns the mirror body back and redraws it at once, with nothing about the look or the brain', () => {
  const app = fnBody('resetBody() {');
  const at = app.indexOf('simState = sim.resetBody(simState);');
  assert.ok(at > 0);
  const after = app.slice(at, at + 900);
  assert.match(after, /mirrorView = NM\.resetMirror\(mirrorView\);/);
  assert.match(after, /callScene\('setMirrorCorrection', null\)/);
  assert.match(after, /contact\.skipGuards = 2;/);
  assert.match(after, /applyMirrorView\(\);/);
  assert.doesNotMatch(app, /sim\.resetBrainView|gameLookSeq\+\+/, 'the brain and the look stay as the player left them');
});

test('the words say that Reset body puts the mirror body back, and the brain stays', () => {
  assert.match(SHELL.bodyReset, /The mirror body is back where a mirror shows you\./);
  assert.match(SHELL.bodyReset, /The brain stays where you left it\./);
  assert.match(SHELL.resetHelp, /^Reset body puts your whole body back the way it started, puts the mirror body back where a mirror shows you and clears the marks on used areas\. /);
  assert.match(RESET_HELP.separate, /^Reset body puts your whole body back the way it started, puts the mirror body back where a mirror shows you /);
  assert.doesNotMatch(RESET_HELP.noMirror, /mirror/, 'a build without the mirror body does not name it');
  assert.equal(shellText().resetHelp, SHELL.resetHelp);
  assert.equal(shellText({ mirror: false }).resetHelp, RESET_HELP.noMirror);
  for (const t of [SHELL.bodyReset, SHELL.resetHelp, RESET_HELP.separate]) assert.match(t, /^[\x20-\x7e]+$/, 'plain ASCII');
});

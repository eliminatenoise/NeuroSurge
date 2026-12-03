/** Reset body and the rescue after a long run of skipped frames both put every limb at its start place, and neither
 * keeps a limb's way back from before (2 December 2026: the rescue forgot the places the look's aim had kept,
 * ns-limb-pace AIM_BACK, but kept the ways back, PUSH_BACK, so a limb just put at its start place could be stepped on
 * toward a place from before the rescue). These read the game's own source: the two forget the same things, through
 * one function. They establish what the game's code does; nothing here says anything about a real limb. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
const count = text => appSrc.split(text).length - 1;

test('one function forgets every contact, push and way back of the limbs', () => {
  assert.equal(count('const limbPushForget = () => {'), 1);
  const i = appSrc.indexOf('const limbPushForget = () => {'), forget = appSrc.slice(i, appSrc.indexOf('\n  };', i));
  for (const what of ['limbPush.pen.clear();', 'limbPush.handMove = null;', 'limbPush.endPrev = null;', 'limbPush.rodsPrev = null;', 'limbPush.back.clear();', 'limbPush.first.clear();', 'limbPush.block = null;', 'limbPush.handBack = null;']) {
    assert.ok(forget.includes(what), what);
  }
  // nowhere else: a second list could miss a part again
  assert.equal(count('limbPush.back.clear();'), 1);
  assert.equal(count('limbPush.handBack = null;'), 1);
});

test('Reset body and the display rescue both forget the ways back', () => {
  const r = appSrc.indexOf('function resetBody() {');
  assert.ok(r > 0, 'function resetBody in ns-app');
  assert.match(appSrc.slice(r, appSrc.indexOf('\n  }\n', r)), /\n\s*limbPushForget\(\);\n/, 'Reset body');
  const s = appSrc.indexOf('const rescueAfterLongSkip = () => {');
  assert.ok(s > 0, 'the rescue in ns-app');
  const rescue = appSrc.slice(s, s + 1500), body = rescue.indexOf('sim.resetBody(simState)'), forgot = rescue.indexOf('aimHome.clear(); limbPushForget();');
  assert.ok(body > 0, 'the rescue puts the body at its start place');
  assert.ok(forgot > body, 'and then forgets the kept places and the ways back (before: the kept places only)');
});

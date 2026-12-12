/** The left hand's way back after a movement's push no longer sinks into a limb beside it in one long step (ns-limb-pace
 * PUSH_BACK handNearM, handNearMmS, handNearShare). Pure checks on one line, with the way back as ns-app makes it for
 * the hand: each frame a step toward the hand's place, cut to the share whose test keeps it no deeper in the other limb
 * than the least it lay there since (pushBackAllowM); the test is made on a guess at where the arm goes, and the arm
 * as the game fits it lies deeper than the guess by a share of the step (here the guess sees the step as one along the
 * other limb, which it does not deepen). They establish what this display rule computes; nothing here says anything
 * about a real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const app = await import(path.join(repo, 'scene/src/ns-app.mjs'));
const o = P.PUSH_BACK, slack = app.LIMB_PUSH.slackM;

/** frames of the hand's way back: the hand `homeMm` away from its place, going `stepMm` a frame (the way back's own
 * pace), starting penMm deep in the other limb; each step deepens the overlap by missMm a mm of step that the guess
 * does not see. near: the cap applied. Returns the deepest overlap (mm), where it ends, and the hand's travel. */
function wayBack({ frames = 60, dt = 0.04, homeMm = 60, stepMm = 25, penMm = 3, miss = 0.35, near = true }) {
  let pen = penMm, gone = 0, prev = NaN, deepest = pen, over = 0, steps = 0;
  for (let f = 0; f < frames && gone < homeMm - 1e-9; f++) {
    const allow = P.pushBackAllowM(prev, pen / 1000, slack) * 1000; prev = allow / 1000;
    const len = Math.min(stepMm, homeMm - gone);
    let share = pen <= allow + 1e-9 ? 1 : 0; // (the guess: the step does not deepen it, so it is taken while not deeper than allowed)
    if (near) share = Math.min(share, P.handNearShare(len, dt));
    gone += len * share; pen += miss * len * share;
    if (share > 0) steps++;
    if (P.handNearOver(len * share, dt)) over++; // (the game's count of the steps longer than the rule allows, push.nearOver)
    deepest = Math.max(deepest, pen);
  }
  return { deepestMm: deepest, endMm: pen, goneMm: gone, over, steps };
}

test('PUSH_BACK handNearShare: near another limb, at most handNearMmS a second', () => {
  assert.equal(o.handNearM, 0.02);
  assert.equal(o.handNearMmS, 100);
  assert.equal(o.handNearFrameS, 0.04);
  assert.equal(P.handNearShare(25, 0.04), 4 / 25, 'a 25 mm step on a 40 ms frame: 4 mm of it');
  assert.equal(P.handNearShare(1, 0.04), 1, 'a step shorter than that: all of it');
  assert.ok(Math.abs(P.handNearShare(10, 1 / 60) - (100 / 60) / 10) < 1e-12, 'a 60th of a second: 1.7 mm');
  assert.equal(P.handNearShare(25, 0.157), 4 / 25, 'a frame of 157 ms counts as 40 ms: 4 mm');
  for (const len of [0, -3, NaN]) assert.equal(P.handNearShare(len, 0.04), 1, `${len}: nothing to cut`);
  assert.equal(P.handNearShare(25, 0), 0, '(no time: no step)');
  assert.equal(P.handNearShare(25, 0.04, { ...o, handNearMmS: undefined }), 1, '(not set: the whole step)');
});

test('PUSH_BACK handNearMmS: the hand comes back no more than a short step deeper than the least it lay since', () => {
  for (const [stepMm, dt] of [[13, 0.04], [25, 0.04], [26, 0.08], [14, 0.157], [6, 1 / 60]]) {
    const before = wayBack({ stepMm, dt, near: false });
    const now = wayBack({ stepMm, dt });
    const what = `${stepMm} mm steps, ${Math.round(dt * 1000)} ms frames: now ${now.endMm.toFixed(1)} mm deep, ${before.endMm.toFixed(1)} before`;
    assert.ok(before.endMm >= 3 + 0.35 * Math.min(stepMm, 60) - 1e-9, `(the fault: ${what})`);
    assert.ok(now.endMm <= 3 + 0.35 * o.handNearMmS * Math.min(dt, o.handNearFrameS) + 1e-9, what);
    assert.ok(now.endMm < before.endMm, what);
  }
});

test('PUSH_BACK handNearOver: a step taken near another limb that is longer than handNearMmS allows on its frame', () => {
  assert.equal(P.handNearOver(4, 0.04), false, '4 mm on a 40 ms frame: what the rule allows');
  assert.equal(P.handNearOver(4.01, 0.04), true, 'a hundredth of a mm more: over');
  assert.equal(P.handNearOver(4.000001, 0.04), false, '(rounding is not over)');
  assert.equal(P.handNearOver(1.7, 1 / 60), true, 'a 60th of a second allows 1.67 mm');
  assert.equal(P.handNearOver(1.66, 1 / 60), false);
  assert.equal(P.handNearOver(4, 0.157), false, 'a frame of 157 ms counts as 40 ms: 4 mm is allowed');
  assert.equal(P.handNearOver(14, 0.157), true, 'and the 14 mm such a frame took before is over');
  for (const went of [0, -3, NaN]) assert.equal(P.handNearOver(went, 0.04), false, `${went}: no step`);
  assert.equal(P.handNearOver(0.5, 0), true, '(no time: any step is over)');
  assert.equal(P.handNearOver(25, 0.04, { ...o, handNearMmS: undefined }), false, '(not set: nothing to be over)');
  // every share the rule gives makes a step that is not over, at any frame length; the whole step is over where it cut
  for (const dt of [1 / 240, 1 / 60, 0.025, 0.04, 0.05, 0.157, 0.2]) for (const len of [0.3, 1.7, 4, 6, 13, 25, 26, 300]) {
    const share = P.handNearShare(len, dt);
    assert.equal(P.handNearOver(len * share, dt), false, `a ${len} mm step on a ${Math.round(dt * 1000)} ms frame, cut to ${share.toFixed(3)} of it`);
    assert.equal(P.handNearOver(len, dt), share < 1, `the same step taken whole`);
  }
});

test('PUSH_BACK handNearOver: the count is 0 with the rule and grows with it gone, at any frame length', () => {
  for (const [stepMm, dt] of [[13, 0.04], [25, 0.04], [26, 0.08], [14, 0.157], [6, 1 / 60], [25, 1 / 240]]) {
    const now = wayBack({ stepMm, dt }), before = wayBack({ stepMm, dt, near: false });
    assert.ok(now.steps > 0 && before.steps > 0, '(steps were taken)');
    assert.equal(now.over, 0, `${stepMm} mm steps, ${Math.round(dt * 1000)} ms frames: no step over with the rule`);
    assert.ok(before.over > 0, `${stepMm} mm steps, ${Math.round(dt * 1000)} ms frames: without the rule ${before.over} steps over`);
  }
});

test('the game counts the steps of the hand\'s way back near another limb that were longer than the rule allows', () => {
  const src = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
  const from = src.indexOf('function stepHandBack('), hand = src.slice(from, src.indexOf('function backRoomStep(', from));
  assert.ok(from > 0 && hand.length > 500, '(stepHandBack found)');
  assert.match(hand, /if \(!cl\.near\) return cl;\n\s*nearNow = true;/, 'the frames the test found another limb near are marked');
  assert.match(hand, /const rel = \[[^\n]*\n(?:\s*\/\/[^\n]*\n)*\s*if \(nearNow && !b\.rec\.pass && NsPace\.handNearOver\(Math\.hypot\(rel\[0\] \* 1000 - place\.x, rel\[1\] \* 1000 - place\.y, rel\[2\] \* 1000 - place\.z\), dt\)\) limbPush\.nearOver\+\+;/,
    'on such a frame the way the hand\'s place went, from before the step to after it, is held against the rule');
  assert.match(src, /nearCuts: limbPush\.nearCuts, nearOver: limbPush\.nearOver,/, 'and the count is in the page\'s report for the checks');
});

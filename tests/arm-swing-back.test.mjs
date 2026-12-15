/** A on the folded right arm at the trunk no longer goes back and forth (13 December 2026, ns-limb-pace KEY_SWING_BACK):
 * the rule's own arithmetic, and the fault it was written for played on the key shadow as the game sets it up
 * (tests/game-key-shadow.mjs) on the game's own body loaded from disk. Where A's swing of the folded arm waits, the
 * frame falls back to the turn of the shoulder-to-hand line; at the trunk that turn's answer took the hand straight
 * back the way the swing goes, and the next frames' swing took it on again. These establish what the rule computes on
 * this one reference body; nothing here says anything about a real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameKeyShadow } from './game-key-shadow.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = await import(path.join(repo, 'scene/src/ns-app.mjs'));
const G = await import(path.join(repo, 'scene/src/ns-grasp.mjs'));
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const { apply: collideApply } = await import(path.join(repo, 'scene/src/ns-collide.mjs'));
const { loadBody } = await import(path.join(repo, 'tools/load-body.mjs'));
const { body, rig, baked } = await loadBody(repo);
const K = gameKeyShadow({ app, G, P, collideApply, body, rig, baked });
const { KEY_SWING_BACK: SB, keySwingGoesBack } = P;
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// the right arm at a place (raise, sideways, elbow, the upper arm's turn), the rest of the body at the start posture
const placeOf = v => K.project({ ...K.start, r_shoulder_flex: v[0], r_shoulder_abd: v[1], r_elbow_flex: v[2], r_shoulder_rot: v[3] });
// from the place: S held 2.5 s, a frame with no key, then A held n frames at 60 frames a second; the hand's place after S
// and at each frame of A (m, body frame), and the shadow at the end
const sThenA = (v, n = 150) => {
  const env = K.envOf('rightArm'), q = placeOf(v);
  let sh = K.play(P.keyShadowNew('rightArm', K.chainQ('rightArm', q)), env, [[0, -1, 150]]);
  const ends = [K.points(sh, env).end], shs = [sh];
  for (let i = 0; i < n; i++) { sh = P.keyShadowStep(sh, -1, 0, 1 / 60, env); ends.push(K.points(sh, env).end); shs.push(sh); }
  return { env, ends, shs, sh };
};
// back and forth: the hand's moves split into legs (moves of 0.2 mm or more within 90 degrees of the one before); where a
// leg turns back on the one before (more than 135 degrees), the shorter of the two (mm)
const backAndForth = ends => {
  let osc = 0, leg = 0, prevLeg = 0, dir = null;
  for (let i = 1; i < ends.length; i++) {
    const dv = sub(ends[i], ends[i - 1]), dl = len(dv) * 1000;
    if (dl < 0.2) continue;
    if (dir) {
      const c = dot(dv, dir) / (len(dv) * len(dir));
      if (c < Math.cos(135 * Math.PI / 180)) { prevLeg = leg; leg = dl; osc = Math.max(osc, Math.min(prevLeg, leg)); } else if (c < 0) { leg = dl; prevLeg = 0; } else leg += dl;
      if (prevLeg > 0 && c >= 0) osc = Math.max(osc, Math.min(prevLeg, leg));
    } else leg = dl;
    dir = dv;
  }
  return osc;
};

test('the turn\'s answer goes back when its move is more than 135 degrees from the swing\'s own way', () => {
  assert.equal(SB.on, true);
  assert.equal(SB.backDeg, 135);
  assert.equal(keySwingGoesBack([-1, 0, 0], [1, 0, 0]), true);
  assert.equal(keySwingGoesBack([-1, -0.9, 0], [1, 0, 0]), true); // (138 degrees)
  assert.equal(keySwingGoesBack([-1, -1.1, 0], [1, 0, 0]), false); // (132 degrees)
  assert.equal(keySwingGoesBack([0, 1, 0], [1, 0, 0]), false); // (across the swing's way)
  assert.equal(keySwingGoesBack([2, 1, 0], [1, 0, 0]), false);
  assert.equal(keySwingGoesBack([0, 0, 0], [1, 0, 0]), false);
  assert.equal(keySwingGoesBack([-1, 0, 0], [0, 0, 0]), false);
  assert.equal(keySwingGoesBack(null, [1, 0, 0]), false);
  assert.equal(keySwingGoesBack([-1, 0, 0], [1, 0, 0], { ...SB, on: false }), false); // (the rule off: as before)
});

// places from which S folds the arm and A then took the hand back and forth at the trunk (before: 13.3, 11.9, 8.2, 5.5,
// 6.0 and 4.2 mm)
const WOBBLES = [[120, 0, 90, -56.7], [60, -39, 90, -15], [75, -20, 90, -15], [120, -20, 90, -57.5], [120, -22.5, 90, -57.8], [150, 0, 90, -43.3]];

test('A held 2.5 s on the folded right arm at the trunk does not go back and forth, and goes no deeper into the trunk', () => {
  for (const v of WOBBLES) {
    const r = sThenA(v);
    const osc = backAndForth(r.ends);
    assert.ok(osc <= 3, `${v}: A went back and forth by ${osc.toFixed(1)} mm`);
    let deep = 0; for (const sh of r.shs) deep = Math.max(deep, K.depth(sh, r.env) * 1000);
    assert.ok(deep <= K.depth(r.shs[0], r.env) * 1000 + 1, `${v}: the hand ${deep.toFixed(1)} mm into the trunk`);
  }
});

test('where A stopped at the trunk, A held on or pressed again moves nothing more, and D still takes the arm back out', () => {
  for (const v of WOBBLES.slice(0, 3)) {
    const r = sThenA(v);
    const tail = mm(r.ends[150], r.ends[120]);
    assert.ok(tail < 1, `${v}: A's last half second moved the hand ${tail.toFixed(1)} mm`);
    let b = P.keyShadowStep(r.sh, 0, 0, 1 / 60, r.env); const a0 = K.points(b, r.env).end;
    for (let i = 0; i < 6; i++) b = P.keyShadowStep(b, -1, 0, 1 / 60, r.env);
    assert.ok(mm(K.points(b, r.env).end, a0) < 1, `${v}: A pressed again moved the hand ${mm(K.points(b, r.env).end, a0).toFixed(1)} mm`);
    let d = P.keyShadowStep(r.sh, 0, 0, 1 / 60, r.env);
    for (let i = 0; i < 60; i++) d = P.keyShadowStep(d, 1, 0, 1 / 60, r.env);
    assert.ok(mm(K.points(d, r.env).end, a0) > 30, `${v}: D held 1 s moves the hand (${mm(K.points(d, r.env).end, a0).toFixed(0)} mm)`);
  }
});

test('a turn\'s answer across the swing\'s way is still taken: A brings the folded arm raised overhead down and across', () => {
  // (there the turn's answer lies 112 degrees off the swing's way; refused from 90 degrees on, A moved the hand 3 mm)
  for (const v of [[150, 0, 145, -43.3], [150, 0, 145, -40]]) {
    const r = sThenA(v);
    const got = mm(r.ends[150], r.ends[0]);
    assert.ok(got > 30, `${v}: A held 2.5 s moved the hand ${got.toFixed(0)} mm`);
  }
});

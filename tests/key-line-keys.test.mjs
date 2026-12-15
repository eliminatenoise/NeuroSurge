/** A change of keys with no frame between (9 December 2026, ns-limb-pace KEY_LINE_KEYS): the rule's own arithmetic, and
 * the fault it was written for played on the key shadow as the game sets it up (tests/game-key-shadow.mjs) on the
 * game's own body loaded from disk: S held, then W from the very next frame, as when S is let go and W pressed between
 * two frames. Before the rule the keys' line of S stayed on for W, and in these poses W moved nothing for as long as it
 * was held. These establish what the rule computes on this one reference body; nothing here says anything about a real
 * joint. */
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
const { KEY_LINE_KEYS: LK, keyLineEnds } = P;
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
const KEY = { W: [0, 1], S: [0, -1], A: [-1, 0], D: [1, 0] };
// the limb at a pose (the chain's joints in the chain's order: raise or thigh, sideways, elbow or knee), the rest of the
// body at the start posture
const poseOf = (limb, v) => { const ids = G.LIMB_CHAIN[limb].joints, q = { ...K.start }; ids.forEach((id, i) => { q[id] = v[i]; }); return K.project(q); };
// key 1 held n1 frames, then key 2 held n2 frames, at 60 frames a second, with `gap` frames with no key between; the end
// where key 2 began and where it ended (m, body frame)
const change = (limb, v, k1, k2, { n1 = 60, n2 = 60, gap = 0 } = {}) => {
  let { sh, env } = K.shadowAt(limb, poseOf(limb, v));
  for (let i = 0; i < n1; i++) sh = P.keyShadowStep(sh, ...KEY[k1], 1 / 60, env);
  for (let i = 0; i < gap; i++) sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
  const from = K.points(sh, env).end;
  for (let i = 0; i < n2; i++) sh = P.keyShadowStep(sh, ...KEY[k2], 1 / 60, env);
  return { from, to: K.points(sh, env).end, sh };
};

test('the keys\' line ends when a key it was made with is no longer held, let go or changed for its opposite; a key held on or added keeps it', () => {
  assert.equal(LK.on, true);
  assert.equal(keyLineEnds(null, 0, 1), false); // (no line yet)
  assert.equal(keyLineEnds(undefined, 0, 1), false);
  assert.equal(keyLineEnds([0, -1], 0, -1), false); // S held on
  assert.equal(keyLineEnds([0, -1], 0, 1), true); // S, then W
  assert.equal(keyLineEnds([0, 1], 0, -1), true); // W, then S
  assert.equal(keyLineEnds([-1, 0], 1, 0), true); // A, then D
  assert.equal(keyLineEnds([0, -1], -1, -1), false); // S, then S with A (S still held)
  assert.equal(keyLineEnds([-1, -1], 0, -1), true); // S with A, then S alone (A let go)
  assert.equal(keyLineEnds([-1, 0], -1, 1), false); // A, then A with W
  assert.equal(keyLineEnds([1, 0], 0, 1), true); // D, then W
  // by the key, not its strength (a gamepad's stick)
  assert.equal(keyLineEnds([0, 0.4], 0, 0.9), false);
  assert.equal(keyLineEnds([0, 0.4], 0, -0.3), true);
  assert.equal(keyLineEnds([0.2, 0.8], 0.1, 0.8), false);
  assert.equal(keyLineEnds([0, -1], 0, 1, { on: false }), false); // (the rule off: as before)
});

test('S held 1 s, then W from the very next frame reaches out, as it does after a frame with no key: each leg stretched back and across or lifted high, and the right arm out at the side', () => {
  const cases = [
    ['rightLeg', [-30, -30, -10]], ['rightLeg', [-30, -30, -20]], ['rightLeg', [30, -30, 0]], ['rightLeg', [110, 0, -10]], ['rightLeg', [90, 20, 0]],
    ['leftLeg', [-30, -30, -10]], ['leftLeg', [110, 0, -10]], ['leftLeg', [90, 20, 0]],
    ['rightArm', [0, 90, 30]], ['rightArm', [60, 90, 0]]
  ];
  for (const [limb, v] of cases) {
    const at = change(limb, v, 'S', 'W'), free = change(limb, v, 'S', 'W', { gap: 1 });
    const moved = mm(at.to, at.from);
    assert.ok(moved > 100, `${limb} ${v}: after S held 1 s, W held 1 s from the next frame moves the end (${moved.toFixed(0)} mm; 0 before)`);
    assert.ok(mm(at.to, free.to) < 0.5, `${limb} ${v}: and ends where it ends after a frame with no key (${mm(at.to, free.to).toFixed(2)} mm apart)`);
  }
});

test('W held 1 s, then S from the very next frame draws the right arm in, as it does after a frame with no key', () => {
  for (const v of [[-30, 90, 60], [0, 90, 60]]) {
    const at = change('rightArm', v, 'W', 'S'), free = change('rightArm', v, 'W', 'S', { gap: 1 });
    const moved = mm(at.to, at.from);
    assert.ok(moved > 100, `rightArm ${v}: after W held 1 s, S held 1 s from the next frame moves the hand (${moved.toFixed(0)} mm; 0 before)`);
    assert.ok(mm(at.to, free.to) < 0.5, `rightArm ${v}: and ends where it ends after a frame with no key (${mm(at.to, free.to).toFixed(2)} mm apart)`);
  }
});

test('a key held on keeps its line: S alone keeps one direction from the root, frame after frame, until it stands still a second frame in a row', () => {
  for (const [limb, v] of [['rightLeg', [-30, -30, -10]], ['leftLeg', [110, 0, -10]], ['rightArm', [0, 90, 30]]]) {
    let { sh, env } = K.shadowAt(limb, poseOf(limb, v));
    sh = P.keyShadowStep(sh, 0, -1, 1 / 60, env);
    let u0 = sh.keyU.slice(), off = 0;
    for (let i = 0; i < 59; i++) {
      sh = P.keyShadowStep(sh, 0, -1, 1 / 60, env);
      // (KEY_LINE_GIVES: from the second frame in a row on which S moved nothing the line starts again from the end; the
      // right arm out at the side stands still so after 0.87 s of S, its elbow at 139 degrees, and S then folds it on)
      if (P.keyLineGives(sh.keyStillFrames, 0, -1, sh.q[G.LIMB_CHAIN[limb].bend], env.limits[G.LIMB_CHAIN[limb].bend])) { u0 = sh.keyU.slice(); continue; }
      off = Math.max(off, ...sh.keyU.map((x, k) => Math.abs(x - u0[k])));
    }
    assert.equal(off, 0, `${limb} ${v}: the line of S stays as it began while S is held`);
    assert.deepEqual(sh.keyKeys, [0, -1]);
  }
});

test('a frame of the keys carried by the look records the keys its line is made with, as the hold does on such a frame', () => {
  let { sh, env } = K.shadowAt('rightArm', poseOf('rightArm', [0, 90, 30]));
  for (let i = 0; i < 10; i++) sh = P.keyShadowStep(sh, 0, -1, 1 / 60, env);
  assert.deepEqual(sh.keyKeys, [0, -1]);
  sh = P.keyShadowCarryKeys(sh, K.points(sh, env).end, 0, 1, 1 / 60, env); // (W, with the look turned this frame)
  assert.deepEqual(sh.keyKeys, [0, 1]);
  assert.equal(keyLineEnds(sh.keyKeys, 0, 1), false, 'W held on keeps the line its carried frame made');
});

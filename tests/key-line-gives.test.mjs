/** A single held W or S that stopped part way (13 December 2026, ns-limb-pace KEY_LINE_GIVES): the rule's own arithmetic,
 * and the fault it was written for played on the key shadow as the game sets it up (tests/game-key-shadow.mjs) on the
 * game's own body loaded from disk. With W or S held alone the place stays on the keys' line from the root; where the
 * knee or elbow opens along an arc that leaves that line, the key moved nothing from part way on for as long as it was
 * held, though the same key let go and pressed again moved at once. These establish what the rule computes on this one
 * reference body; nothing here says anything about a real joint. */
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
const { KEY_LINE_GIVES: LG, keyLineGives } = P;
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
const KEY = { W: [0, 1], S: [0, -1], A: [-1, 0], D: [1, 0] };
// the limb at a pose (the chain's joints in the chain's order: raise or thigh, sideways, elbow or knee), the rest of the
// body at the start posture
const poseOf = (limb, v) => { const ids = G.LIMB_CHAIN[limb].joints, q = { ...K.start }; ids.forEach((id, i) => { q[id] = v[i]; }); return K.project(q); };
// from the pose: `before` held that many frames and a frame with no key (none if 0), then `key` held n frames at 60
// frames a second; the end at each frame of `key` (m, body frame) and the shadow at the end
const hold = (limb, v, key, n, before = null, nb = 0) => {
  let { sh, env } = K.shadowAt(limb, poseOf(limb, v));
  if (before) { for (let i = 0; i < nb; i++) sh = P.keyShadowStep(sh, ...KEY[before], 1 / 60, env); sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env); }
  const ends = [K.points(sh, env).end], shs = [sh];
  for (let i = 0; i < n; i++) { sh = P.keyShadowStep(sh, ...KEY[key], 1 / 60, env); ends.push(K.points(sh, env).end); shs.push(sh); }
  return { sh, env, ends, shs };
};
// the same key let go for one frame and pressed again for 6 frames: how far the end goes (mm)
const again = ({ sh, env }, key) => {
  let b = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
  const a = K.points(b, env).end;
  for (let i = 0; i < 6; i++) b = P.keyShadowStep(b, ...KEY[key], 1 / 60, env);
  return mm(K.points(b, env).end, a);
};

test('the keys\' line gives from the second frame in a row on which W or S alone moved nothing, while the knee or elbow can still open for W or close for S', () => {
  assert.equal(LG.on, true);
  assert.equal(LG.frames, 2);
  assert.equal(LG.roomDeg, 1);
  const knee = [-120, 0], elbow = [0, 145];
  assert.equal(keyLineGives(0, 0, 1, -40, knee), false);
  assert.equal(keyLineGives(1, 0, 1, -40, knee), false); // (one still frame between frames that move keeps the line)
  assert.equal(keyLineGives(2, 0, 1, -40, knee), true);
  assert.equal(keyLineGives(5, 0, -1, -40, knee), true);
  assert.equal(keyLineGives(2, 0, 1, -0.5, knee), false); // (W at a leg's full stretch: its end)
  assert.equal(keyLineGives(2, 0, -1, -0.5, knee), true);
  assert.equal(keyLineGives(2, 0, -1, -119.5, knee), false); // (S with the knee fully bent: its end)
  assert.equal(keyLineGives(2, 0, 1, 60, elbow), true);
  assert.equal(keyLineGives(2, 0, 1, 0.5, elbow), false); // (W with the elbow straight)
  assert.equal(keyLineGives(2, 0, -1, 144.5, elbow), false); // (S with the elbow fully bent)
  assert.equal(keyLineGives(3, 0, 0.4, 60, elbow), true); // (a gamepad's stick: by the key, not its strength)
  assert.equal(keyLineGives(3, -1, 0, 60, elbow), false); // (A or D alone turn the line toward the end already)
  assert.equal(keyLineGives(3, 1, 1, 60, elbow), false); // (nor a pair)
  assert.equal(keyLineGives(3, 0, 0, 60, elbow), false); // (no key: the line has ended anyway)
  assert.equal(keyLineGives(3, 0, 1, NaN, elbow), false);
  assert.equal(keyLineGives(3, 0, 1, 60, null), false);
  assert.equal(keyLineGives(3, 0, 1, 60, elbow, { ...LG, on: false }), false); // (the rule off: as before)
});

// each from the grid of poses where a single held key stopped part way: W from the pose, or after S (or W) held 0.25 s
const STOPS = [
  ['rightLeg', [-30, -30, -100], 'W'], ['rightLeg', [-10, 45, -40], 'W'], ['rightLeg', [-30, -30, -10], 'W'],
  ['leftLeg', [-30, -20, -100], 'W'], ['leftLeg', [110, 0, -70], 'S', 'W', 15],
  ['rightArm', [60, 90, 60], 'W'], ['rightArm', [-30, 90, 60], 'W', 'S', 15]
];

test('a single held W or S does not stop part way where the same key pressed again would move: each leg and the right arm', () => {
  for (const [limb, v, key, before, nb] of STOPS) {
    const r = hold(limb, v, key, 150, before, nb);
    // the scan that found the fault: over any 1 s of the hold, the end moved under 1 mm, while the key let go for one
    // frame and pressed again moved it over 10 mm in 6 frames
    for (let i = 60; i < r.ends.length; i += 30) {
      if (mm(r.ends[i], r.ends[i - 60]) >= 1) continue;
      const a = again({ sh: r.shs[i], env: r.env }, key);
      assert.ok(a <= 10, `${limb} ${v}${before ? ` after ${before} ${nb} frames` : ''}: ${key} stood still from ${(i - 60) / 60} s to ${i / 60} s of its hold, though pressed again it moves ${a.toFixed(1)} mm in 6 frames`);
    }
  }
});

test('W held alone takes a leg on to its full stretch and the right arm out straight, where it stopped part way before', () => {
  const bendOf = (limb, sh) => sh.q[G.LIMB_CHAIN[limb].bend];
  for (const [limb, v, key, before, nb] of STOPS.filter(s => s[2] === 'W')) {
    const r = hold(limb, v, key, 150, before, nb);
    const bend = bendOf(limb, r.sh);
    // (before: the knee stopped at 66, 13 and 8 degrees, the elbow at 23 and 74, while still held)
    assert.ok(Math.abs(bend) < 1, `${limb} ${v}${before ? ` after ${before} ${nb} frames` : ''}: W held 2.5 s straightens the ${limb === 'rightArm' ? 'elbow' : 'knee'} (${bend.toFixed(1)} degrees)`);
  }
});

test('one still frame between frames that move keeps the line: W held alone from the start posture keeps to the line it began on', () => {
  for (const limb of ['rightLeg', 'leftLeg', 'rightArm']) {
    let { sh, env } = K.shadowAt(limb);
    sh = P.keyShadowStep(sh, 0, 1, 1 / 60, env);
    const u0 = sh.keyU.slice();
    let gave = 0;
    for (let i = 0; i < 89; i++) {
      const u = sh.keyU;
      sh = P.keyShadowStep(sh, 0, 1, 1 / 60, env);
      if (sh.keyStillFrames < 2 && u && sh.keyU && sh.keyU.some((x, k) => x !== u[k])) gave++;
    }
    assert.equal(gave, 0, `${limb}: W's line changed on a frame that was not the second still frame in a row`);
    assert.ok(sh.keyU.every((x, k) => Number.isFinite(x)) && u0.every(Number.isFinite));
  }
});

test('at the key\'s own end the line holds and the limb settles: S on the right arm drawn in from out at the side, W on a leg at its full stretch', () => {
  // (from out at the side, once the elbow is fully bent, S slides the folded hand on round the shoulder by about 80 mm
  // and settles, as S held from that folded pose already did: no bound on that part)
  for (const [limb, v, key, furtherMm] of [['rightArm', [-30, 45, 90], 'S', 10], ['rightArm', [0, 90, 30], 'S', null], ['rightLeg', [-30, -30, -10], 'W', 10], ['rightLeg', [-30, -30, -100], 'W', 10]]) {
    const c = G.LIMB_CHAIN[limb], r = hold(limb, v, key, 300), range = r.env.limits[c.bend];
    const endBend = key === 'W' ? (Math.abs(range[0]) <= Math.abs(range[1]) ? range[0] : range[1]) : (Math.abs(range[0]) <= Math.abs(range[1]) ? range[1] : range[0]);
    // from the first frame with the knee or elbow at the key's end, the end goes no further round the root (a new line
    // there let the solve slide it round: the folded arm's hand went 140 mm on round the shoulder under a held S)
    const at = r.shs.findIndex(sh => Math.abs(sh.q[c.bend] - endBend) <= 1);
    assert.ok(at > 0, `${limb} ${v}: ${key} reaches the end of the ${limb === 'rightArm' ? 'elbow' : 'knee'}'s range`);
    let after = 0; for (let i = at; i <= 300; i++) after = Math.max(after, mm(r.ends[i], r.ends[at]));
    if (furtherMm !== null) assert.ok(after < furtherMm, `${limb} ${v}: after the ${limb === 'rightArm' ? 'elbow' : 'knee'} reached its end, ${key} took the end ${after.toFixed(1)} mm further`);
    // and it settles: over the last second of 5 s within 1 mm of where it stood at 4 s
    let last = 0; for (let i = 240; i <= 300; i++) last = Math.max(last, mm(r.ends[i], r.ends[240]));
    assert.ok(last < 1, `${limb} ${v}: ${key} held 5 s, the end moved up to ${last.toFixed(1)} mm over the last second`);
  }
});

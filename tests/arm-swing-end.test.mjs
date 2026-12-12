/** The keys on the folded right arm (9 December 2026, ns-limb-pace KEY_SWING_END): the rule's own arithmetic, and the
 * fault it was written for played on the key shadow as the game sets it up (with the trunk
 * keep-out) on the game's own body loaded from disk, from the start posture the right arm has now (the upper arm turned
 * 15 degrees inward). These establish what the rule computes on this one reference body; nothing here says anything
 * about a real joint. */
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
const { KEY_SWING_END: SE, keySwingRises } = P;
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
// the most the hand comes back toward a point it had left (within one second) while the same key is held
const backOf = ends => { let worst = 0; for (let i = 0; i < ends.length; i++) { let far = 0; for (let j = i + 1; j < Math.min(ends.length, i + 61); j++) { const d = mm(ends[j], ends[i]); if (d > far) far = d; else worst = Math.max(worst, far - d); } } return worst; };

test('the swing\'s end: a frame of D that lifts the upper segment above the level without taking it out to the side; not one that goes out, nor one that lifts a hanging arm toward the level', () => {
  assert.equal(SE.on, true);
  const root = [0, 0, 0], right = [-1, 0, 0], up = [0, 0, 1], r = 0.3;
  const at = (side, fwd, upS) => { const n = Math.hypot(side, fwd, upS); return [-side / n * r, -fwd / n * r, upS / n * r]; };
  // the upper arm mostly out to the side and a little up: going on out is the swing, going up instead is its end
  const b0 = at(0.88, 0.40, 0.26);
  assert.equal(keySwingRises(root, b0, at(0.92, 0.33, 0.25), right, up, 1), false, 'out to the side');
  assert.equal(keySwingRises(root, b0, at(0.87, 0.38, 0.33), right, up, 1), true, 'up instead of out');
  assert.equal(keySwingRises(root, b0, at(0.88, 0.25, 0.30), right, up, 1), true, 'up and round to the back');
  // a lift that mostly goes out is still the swing (share of the move toward the side above SE.share)
  assert.equal(keySwingRises(root, at(0.5, 0.8, 0.2), at(0.58, 0.74, 0.22), right, up, 1), false);
  // a hanging arm raised toward the level on the way out: below the level a rise is the swing's own
  assert.equal(keySwingRises(root, at(0.6, 0.55, -0.55), at(0.6, 0.6, -0.5), right, up, 1), false);
  // falling, or not moving: nothing to end
  assert.equal(keySwingRises(root, b0, at(0.86, 0.40, 0.20), right, up, 1), false);
  assert.equal(keySwingRises(root, b0, b0, right, up, 1), false);
  // A's side is the other: the same move judged toward the body's left
  assert.equal(keySwingRises(root, at(-0.88, 0.40, 0.26), at(-0.87, 0.38, 0.33), right, up, -1), true);
  assert.equal(keySwingRises(root, at(-0.88, 0.40, 0.26), at(-0.92, 0.33, 0.25), right, up, -1), false);
  // off, or nothing to judge
  assert.equal(keySwingRises(root, b0, at(0.87, 0.38, 0.33), right, up, 1, { ...SE, on: false }), false);
  assert.equal(keySwingRises(root, root, at(0.87, 0.38, 0.33), right, up, 1), false);
  assert.equal(keySwingRises(root, b0, at(0.87, 0.38, 0.33), right, up, 0), false);
});

test('D held 3 s on the folded right arm raised forward and across the chest takes it out to the side, not over the head (before: raise 161, the upper arm almost straight up)', () => {
  // (raise 75, sideways -43.5, elbow 145 and the start's inward turn of the upper arm, -15)
  const q = K.project({ ...K.start, r_shoulder_flex: 75, r_shoulder_abd: -43.5, r_elbow_flex: 145, r_shoulder_rot: -15 });
  const { sh: s0, env } = K.shadowAt('rightArm', q);
  const u0 = K.upper(s0, env), ends = [K.points(s0, env).end];
  let upMost = u0.up, deepest = 0;
  const s = K.play(s0, env, [[1, 0, 180]], x => { ends.push(K.points(x, env).end); upMost = Math.max(upMost, K.upper(x, env).up); deepest = Math.max(deepest, K.depth(x, env)); });
  const u = K.upper(s, env);
  assert.ok(s.q.r_shoulder_flex <= 100.5, `raise ${s.q.r_shoulder_flex.toFixed(1)} at the end (began at 75; before: 161)`);
  assert.ok(-u.left >= 0.85 && u.up <= 0.35 && upMost <= 0.36, `the upper arm out to the right (${(-u.left).toFixed(2)} along the right, ${u.up.toFixed(2)} up at the end, at most ${upMost.toFixed(2)} on the way; ${u0.up.toFixed(2)} at the start)`);
  assert.ok(mm(ends[ends.length - 1], ends[0]) > 60 && ends[ends.length - 1][0] < ends[0][0] - 0.06, 'the hand went to the right');
  assert.ok(backOf(ends) <= 3, `no back and forth (${backOf(ends).toFixed(1)} mm)`);
  assert.ok(deepest < 1e-3, 'never into the trunk');
  // D's end is no trap: from there at least two of W, S, A, D move the hand
  const works = [[0, 1], [0, -1], [-1, 0], [1, 0]].filter(([ax, az]) => { let x = s; const e0 = K.points(x, env).end; for (let i = 0; i < 6; i++) x = P.keyShadowStep(x, ax, az, 1 / 60, env); return mm(K.points(x, env).end, e0) >= 3; });
  assert.ok(works.length >= 2, `${works.length} keys move it from there`);
});

test('from no folded pose of a grid does D alone carry the arm up over the head: it ends with the upper arm no higher than it began, or below the level', () => {
  const bad = [];
  for (const rot of [-15, -40, -70]) for (const raise of [30, 75, 120]) for (const side of [-43.5, 0, 60, 90]) {
    const q = K.project({ ...K.start, r_shoulder_flex: raise, r_shoulder_abd: side, r_elbow_flex: 145, r_shoulder_rot: rot });
    const { sh: s0, env } = K.shadowAt('rightArm', q);
    if (!P.limbFolded(K.points(s0, env))) continue;
    const u0 = K.upper(s0, env), s = K.play(s0, env, [[1, 0, 150]]), u = K.upper(s, env);
    // (lifted: more than 0.15 higher than it began and above 0.6, about 37 degrees over the level)
    if (u.up > 0.6 && u.up > u0.up + 0.15) bad.push(`${raise},${side},145,${rot}: up ${u0.up.toFixed(2)} -> ${u.up.toFixed(2)}, raise ${s.q.r_shoulder_flex.toFixed(0)}`);
  }
  assert.deepEqual(bad, []);
});

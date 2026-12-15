/** The keys on the folded right arm (9 December 2026, ns-limb-pace KEY_WAY_BACK): the rule's own arithmetic, and the
 * fault it was written for played on the key shadow as the game sets it up (with the trunk
 * keep-out) on the game's own body loaded from disk, from the start posture the right arm has now (the upper arm turned
 * 15 degrees inward). These establish what the rule computes on this one reference body; nothing here says anything
 * about a real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
const { KEY_WAY_BACK: WB, keyTrailAdd, keyTrailBack, keyTrailStill, keyTrailSettle } = P;
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
// the hand's track while keys are held: the longest run of frames moving it under 0.3 mm, and the most it comes back
// toward a point it had left (within one second) while the same key is held
const pauseOf = ends => { let best = 0, cur = 0; for (let i = 1; i < ends.length; i++) { if (mm(ends[i], ends[i - 1]) < 0.3) best = Math.max(best, ++cur); else cur = 0; } return best; };
const backOf = ends => { let worst = 0; for (let i = 0; i < ends.length; i++) { let far = 0; for (let j = i + 1; j < Math.min(ends.length, i + 61); j++) { const d = mm(ends[j], ends[i]); if (d > far) far = d; else worst = Math.max(worst, far - d); } } return worst; };

test('the way back: A\'s frames kept while the limb stands where they left it, gone back through one for each frame of the same length, each with its own time', () => {
  assert.equal(WB.on, true);
  const a = { x: 0 }, b = { x: 1 }, c = { x: 3 }, d = { x: 6 }, s = 0.01;
  // a record starts only on a folded limb
  assert.equal(keyTrailAdd(null, a, b, { stepM: s, folded: false }), null);
  let t = keyTrailAdd(null, a, b, { stepM: s, folded: true, recs: { spinA: { from: -15, last: -15 }, openA: null } });
  t = keyTrailAdd(t, b, c, { stepM: s, folded: false }); // (goes on once begun, folded or not)
  t = keyTrailAdd(t, c, d, { stepM: s, folded: false });
  assert.equal(t.n, 3);
  assert.deepEqual(t.at, d);
  // one frame back, then half a frame, then the rest
  let r = keyTrailBack(t, d, s);
  assert.deepEqual(r.q, c);
  r = keyTrailBack(r.trail, r.q, s / 2);
  assert.ok(Math.abs(r.q.x - 2) < 1e-12 && r.spinA === undefined, 'half of the frame from 1 to 3, the records as they are');
  r = keyTrailBack(r.trail, r.q, 2 * s);
  assert.equal(r.q.x, 0);
  assert.equal(r.trail, null, 'at the record\'s beginning');
  assert.deepEqual(r.spinA, { from: -15, last: -15 }, 'LIMB_ACROSS\'s record as it stood before A');
  // a frame of A after part of the way back goes on from where the limb stands
  r = keyTrailBack(t, d, s / 2);
  const t2 = keyTrailAdd(r.trail, r.q, { x: 5 }, { stepM: s, folded: false });
  let r2 = keyTrailBack(t2, { x: 5 }, s);
  assert.ok(Math.abs(r2.q.x - 4.5) < 1e-12, `back to where the way back had stopped (${r2.q.x})`);
  r2 = keyTrailBack(r2.trail, r2.q, s / 2);
  assert.ok(Math.abs(r2.q.x - 3) < 1e-12, `and on through what was left of that frame (${r2.q.x})`);
  // a frame that moved the limb very little keeps its own frame and time: the way back spends a frame on it, as A did
  let j = keyTrailAdd(null, a, b, { stepM: s, folded: true });
  j = keyTrailAdd(j, b, { x: 1.01 }, { stepM: s, folded: false });
  assert.equal(j.n, 2);
  const j1 = keyTrailBack(j, { x: 1.01 }, s);
  assert.equal(j1.q.x, 1);
  assert.equal(keyTrailBack(j1.trail, j1.q, s).q.x, 0);
  // the limb moved by anything else: the record ends; so it does when the rule is off
  assert.equal(keyTrailBack(t, { x: 6.2 }, s), null);
  const fresh = keyTrailAdd(t, { x: 7 }, { x: 8 }, { stepM: s, folded: true });
  assert.equal(fresh.n, 1, 'a frame from elsewhere starts a new record');
  assert.equal(keyTrailAdd(null, a, b, { stepM: s, folded: true }, { ...WB, on: false }), null);
  assert.equal(keyTrailBack(t, d, s, { ...WB, on: false }), null);
  // at most `most` frames: a longer way starts again
  let m = null; for (let i = 0; i < 5; i++) m = keyTrailAdd(m, { x: i }, { x: i + 1 }, { stepM: s, folded: true }, { ...WB, most: 3 });
  assert.ok(m.n <= 3);
});

test('after S, A held for any time up to its end, D held as long brings the hand back within 40 mm of where S left it, through nowhere A did not go, without a pause (before: 76 mm after 1 s of A)', () => {
  const { sh: s0, env } = K.shadowAt('rightArm');
  const afterS = K.play(s0, env, [[0, -1, 150]]), eS = K.points(afterS, env).end;
  assert.ok(P.limbFolded(K.points(afterS, env)), 'S folds the arm');
  // A's end: no frame moves the hand 0.3 mm any more
  let aEnd = 0; { let x = afterS, prev = eS; for (let i = 1; i <= 300 && i - aEnd <= 60; i++) { x = P.keyShadowStep(x, -1, 0, 1 / 60, env); const e = K.points(x, env).end; if (mm(e, prev) >= 0.3) aEnd = i; prev = e; } }
  assert.ok(aEnd > 30 && aEnd < 200, `A ends after ${aEnd} frames`);
  const got = [];
  for (const n of [6, 15, 30, 45, 60, aEnd]) {
    let deepA = K.depth(afterS, env), deepD = 0;
    const endsD = [];
    const afterA = K.play(afterS, env, [[-1, 0, n]], x => { deepA = Math.max(deepA, K.depth(x, env)); });
    endsD.push(K.points(afterA, env).end);
    const afterD = K.play(afterA, env, [[1, 0, n]], x => { endsD.push(K.points(x, env).end); deepD = Math.max(deepD, K.depth(x, env)); });
    const off = mm(K.points(afterD, env).end, eS);
    got.push(`A ${n}: ${off.toFixed(1)} mm`);
    assert.ok(off <= 40, `A and D ${n} frames each: the hand ${off.toFixed(1)} mm from where S left it`);
    assert.ok(deepD <= deepA + 5e-4, `A and D ${n}: D no deeper in the trunk than A went (${(deepD * 1000).toFixed(1)} / ${(deepA * 1000).toFixed(1)} mm)`);
    assert.ok(pauseOf(endsD) <= 12, `A and D ${n}: D pauses ${pauseOf(endsD)} frames at most`);
    assert.ok(backOf(endsD) <= 3, `A and D ${n}: no back and forth (${backOf(endsD).toFixed(1)} mm)`);
  }
  // held on past where S left the hand, D goes on as before: out to the side
  const out = K.play(afterS, env, [[-1, 0, aEnd], [1, 0, aEnd + 90]]), u = K.upper(out, env);
  assert.ok(-u.left > 0.8 && Math.abs(u.up) < 0.4, `then out to the right (${(-u.left).toFixed(2)}, up ${u.up.toFixed(2)}): ${got.join('; ')}`);
});

test('the way back turns the upper arm as A turned it: where A turns it while the hand creeps, no frame of D moves the elbow further than A\'s frames moved it, and D held as long ends where S left the hand (before: the elbow 89 mm in one frame)', () => {
  // the folded arm out at the side, where S held after D 3 s from the start stood still with the elbow at 135 degrees until
  // the keys' line gave (KEY_LINE_GIVES; S now folds it on to 145): A turns the upper arm about the shoulder there while
  // the hand moves under half a millimetre a frame
  const env = K.envOf('rightArm');
  const afterS = P.keyShadowNew('rightArm', K.chainQ('rightArm', K.project({ ...K.start, r_shoulder_flex: -59.68, r_shoulder_abd: 79.46, r_elbow_flex: 135.34, r_shoulder_rot: -15 })));
  const eS = K.points(afterS, env).end;
  assert.ok(P.limbFolded(K.points(afterS, env)), 'S folds the arm');
  const got = [];
  for (const n of [6, 15, 30, 60]) {
    let prev = K.points(afterS, env), elbowA = 0, elbowD = 0, creep = 0;
    const afterA = K.play(afterS, env, [[-1, 0, n]], x => { const p = K.points(x, env); elbowA = Math.max(elbowA, mm(p.bend, prev.bend)); if (mm(p.end, prev.end) < 0.5) creep += 1; prev = p; });
    prev = K.points(afterA, env);
    const afterD = K.play(afterA, env, [[1, 0, n]], x => { const p = K.points(x, env); elbowD = Math.max(elbowD, mm(p.bend, prev.bend)); prev = p; });
    const off = mm(K.points(afterD, env).end, eS);
    got.push(`A ${n}: elbow ${elbowA.toFixed(1)} / ${elbowD.toFixed(1)} mm a frame, ${off.toFixed(1)} mm off`);
    assert.ok(elbowD <= elbowA + 0.5, `A and D ${n} frames each: the elbow ${elbowD.toFixed(1)} mm in one frame of D, ${elbowA.toFixed(1)} at most in A's`);
    assert.ok(off <= 40, `A and D ${n} frames each: the hand ${off.toFixed(1)} mm from where S left it`);
    if (n === 30) assert.ok(creep >= 10, `A turns the upper arm while the hand creeps (${creep} frames under 0.5 mm)`);
  }
  assert.ok(got.length === 4, got.join('; '));
});

test('frames of A that moved nothing are kept with the next frame of A that moves, up to stillS: D held as long goes back through them more slowly instead of being back early and swinging on (before: 95 mm past where S left the hand); after A\'s last move they are not kept', () => {
  const s = 0.01, speed = 0.6, most = WB.stillS * speed;
  let t = keyTrailAdd(null, { x: 0 }, { x: 1 }, { stepM: s, folded: true });
  t = keyTrailStill(t, { x: 1 }, s, speed);
  assert.ok(Math.abs(t.still - s) < 1e-12 && Math.abs(t.top.step - s) < 1e-12 && t.n === 1, 'the still frame is counted, the kept frame is as it was');
  assert.equal(keyTrailBack(t, { x: 1 }, s).q.x, 0, 'after A\'s last move the still frames are not gone back through');
  const t2 = keyTrailAdd(t, { x: 1 }, { x: 2 }, { stepM: s });
  assert.ok(Math.abs(t2.top.step - 2 * s) < 1e-12 && !(t2.still > 0) && t2.n === 2, 'the next frame that moves takes their time with its own');
  const half = keyTrailBack(t2, { x: 2 }, s);
  assert.ok(Math.abs(half.q.x - 1.5) < 1e-12, `one frame of D goes half way back through it (${half.q.x})`);
  for (let i = 0; i < 100; i++) t = keyTrailStill(t, { x: 1 }, s, speed);
  assert.ok(Math.abs(t.still - most) < 1e-12, `at most stillS of standing still counted (${t.still})`);
  assert.equal(keyTrailStill(t, { x: 1.5 }, s, speed), t, 'the limb moved by something else: nothing counted');
  assert.equal(keyTrailStill(null, { x: 1 }, s, speed), null);
  assert.equal(keyTrailStill(t, { x: 1 }, s, speed, { ...WB, on: false }), t);
  // the game's case: from the folded arm raised 75 and turned in 40, A stops and goes on frame by frame near its end
  const q = K.project({ ...K.start, r_shoulder_flex: 75, r_shoulder_abd: -20, r_elbow_flex: 90, r_shoulder_rot: -40 });
  const { sh: s0, env } = K.shadowAt('rightArm', q);
  const afterS = K.play(s0, env, [[0, -1, 150]]), eS = K.points(afterS, env).end;
  assert.ok(P.limbFolded(K.points(afterS, env)), 'S folds the arm');
  let still = 0, prevQ = null;
  const afterA = K.play(afterS, env, [[-1, 0, 60]], x => { if (prevQ && Object.keys(x.q).every(id => x.q[id] === prevQ[id])) still += 1; prevQ = { ...x.q }; });
  assert.ok(still >= 5, `A moved nothing on ${still} of its frames`);
  const afterD = K.play(afterA, env, [[1, 0, 60]]), off = mm(K.points(afterD, env).end, eS);
  assert.ok(off <= 40, `A and D 1 s each: the hand ${off.toFixed(1)} mm from where S left it`);
});

test('after S and A held on past its end, D sets off at once at A\'s own pace (before: the hand 0.5 mm in its first six frames)', () => {
  const { sh: s0, env } = K.shadowAt('rightArm');
  const afterS = K.play(s0, env, [[0, -1, 150]]), eS = K.points(afterS, env).end;
  const afterA = K.play(afterS, env, [[-1, 0, 150]]), eA = K.points(afterA, env).end;
  const six = K.play(afterA, env, [[1, 0, 6]]), first = mm(K.points(six, env).end, eA);
  assert.ok(first >= 30, `D's first six frames move the hand ${first.toFixed(1)} mm`);
  const back = K.play(afterA, env, [[1, 0, 150]]);
  assert.ok(mm(K.points(back, env).end, eS) <= 40, 'and D held as long brings it back to where S left it');
});

test('the hold takes a frame of the way back however small (before: a share of a frame A crept by was under the hold\'s least move, taken for no move, and D waited for as long as it was held)', () => {
  const src = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
  assert.match(src, /changed = lt\.move \? applyLimbJoints\(r\.joints, out, lt\.light \|\| false\) : false;\n(\s*\/\/.*\n)*\s*if \(!lt\.move && spun && spun\.phase === 'back'\) changed = applyLimbJoints\(r\.joints, out, false\);/);
  // a share of a crept frame is under the least move: the case the hold must take
  const least = P.HOLD_LIGHT.minDeg, s = 0.01;
  const t = keyTrailAdd(null, { x: 0 }, { x: 1.5 * least }, { stepM: s, folded: true });
  const r = keyTrailBack(t, { x: 1.5 * least }, s / 2);
  assert.ok(Math.abs(r.q.x - 1.5 * least) < least && r.trail, 'half of the frame: a change under the least move, the record goes on');
});

test('the frame a key is let go may settle the arm a little out of the trunk\'s keep-out: the settle is kept as one more frame of the record, gone back through at the keys\' pace before A\'s own frames (before: the record ended, and in the game D swung the arm out and ended 75 to 77 mm from where S had left the hand on 4 runs of 15)', () => {
  assert.ok(WB.settleMm >= 5.5 && WB.settleMm <= 20);
  const s = 0.01, a = { x: 0, y: 0 }, b = { x: 1, y: 0 }, c = { x: 2, y: 0 }, settled = { x: 2.4, y: 0.2 };
  let t = keyTrailAdd(null, a, b, { stepM: s, folded: true });
  t = keyTrailAdd(t, b, c, { stepM: s, folded: false });
  const recs = { spinA: { from: -15, last: -20 }, openA: null };
  const k = keyTrailSettle(t, c, settled, 4, recs);
  assert.deepEqual(k.at, settled);
  assert.equal(k.n, 3);
  assert.ok(Math.abs(k.top.step - 0.004) < 1e-12 && k.top.spinA === recs.spinA, 'the settle\'s step is its own move (4 mm), with LIMB_ACROSS\'s records as they stood');
  // the way back from where the arm settled: half the settle's step goes half way back to where A left the arm, the rest
  // there, then A's own frames to where A began, one for each frame of the same length
  let r = keyTrailBack(k, settled, 0.002);
  assert.ok(Math.abs(r.q.x - 2.2) < 1e-9 && Math.abs(r.q.y - 0.1) < 1e-9 && r.trail);
  r = keyTrailBack(r.trail, r.q, 0.002);
  assert.deepEqual(r.q, c);
  assert.equal(r.spinA, recs.spinA);
  r = keyTrailBack(r.trail, c, s);
  assert.deepEqual(r.q, b);
  r = keyTrailBack(r.trail, b, s);
  assert.deepEqual(r.q, a);
  assert.equal(r.trail, null);
  // without it the record no longer matches where the arm stands, and the way back has nothing to go through
  assert.equal(keyTrailBack(t, settled, s), null);
  // a larger move ends the record, as does an arm no longer where the record left it, and no record stays none
  assert.equal(keyTrailSettle(t, c, settled, WB.settleMm + 0.1, recs), null);
  assert.equal(keyTrailSettle(t, { x: 2.5, y: 0 }, settled, 1, recs), null);
  assert.equal(keyTrailSettle(null, c, settled, 1, recs), null);
  // the hold asks it on the frame the key is let go (and not on a frame carried by the look or a drag), with the larger
  // of the hand's and the elbow's move; any other move of the limb still ends the record
  const src = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
  assert.match(src, /\} else if \(h\.trail && keyedBefore && !keyed && !carried && !dragged\) \{\n(\s*\/\/.*\n)*[^\n]*\n[^\n]*\n\s*const moveMm = Math\.max\(\.\.\.\['end', 'bend'\][^\n]*\n\s*h\.trail = NsPace\.keyTrailSettle\(h\.trail, trailFrom, after, moveMm, trailRecs\);\n\s*\} else h\.trail = null;/);
});

test('A on the folded arm at the trunk: never through the trunk, never stopped for good before its end (it may be slower than the keys\' pace there)', () => {
  const { sh: s0, env } = K.shadowAt('rightArm');
  const afterS = K.play(s0, env, [[0, -1, 150]]), d0 = K.depth(afterS, env), ends = [K.points(afterS, env).end];
  let deepest = d0;
  const afterA = K.play(afterS, env, [[-1, 0, 150]], x => { ends.push(K.points(x, env).end); deepest = Math.max(deepest, K.depth(x, env)); });
  let last = 0; for (let i = 1; i < ends.length; i++) if (mm(ends[i], ends[i - 1]) >= 0.3) last = i;
  assert.ok(deepest <= d0 + 1.5e-3, `at most ${((deepest - d0) * 1000).toFixed(1)} mm deeper into the keep-out than where S left the hand`);
  assert.ok(pauseOf(ends.slice(0, last + 1)) <= 12, `no stop longer than 0.2 s before A's end (${pauseOf(ends.slice(0, last + 1))} frames)`);
  const across = (ends[last][0] - ends[0][0]) * 1000;
  assert.ok(across > 200, `the hand ${across.toFixed(0)} mm across by A's end`);
  assert.ok(afterA.spinA && afterA.openA, 'the turn and the opening both made');
});

test('a leg keeps no record of A (it has no upper arm\'s turn): its A then D is as before', () => {
  for (const [limb, a] of [['rightLeg', -1], ['leftLeg', 1]]) {
    const { sh: s0, env } = K.shadowAt(limb);
    const folded = K.play(s0, env, [[0, -1, 150]]);
    assert.ok(P.limbFolded(K.points(folded, env)), `${limb}: S folds the leg`);
    const afterA = K.play(folded, env, [[a, 0, 15]]);
    assert.ok(!afterA.trail, `${limb}: no record kept`);
  }
});

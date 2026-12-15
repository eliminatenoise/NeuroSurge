/** A leg raised, bent and out to the side that answered neither A nor D (13 December 2026, ns-limb-pace KEY_HIP_TURN,
 * ns-grasp solveLimb `turn`): the solve's own arithmetic at that pose, and the fault played on the key shadow as the game
 * sets it up, on the game's own body loaded from disk, after the limb turn has turned the legs to its inward end; and
 * the turn the keys add, which goes back once the key is let go (KEY_HIP_TURN back) and never goes further than the
 * stall needs (mostDeg). These establish what the rule computes on this one reference body; nothing here says anything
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
const { KEY_HIP_TURN, keyHipTurn, keyAnswerMoves, keyHipTurnBack } = P;
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]);
const angleDeg = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (len(a) * len(b))))) * 180 / Math.PI;
// per leg: the limb turn's joint, and which key takes the leg outward and which inward (ax: -1 A, +1 D)
const LEG = { leftLeg: { turn: 'leg_turn_L', out: -1, in: 1 }, rightLeg: { turn: 'leg_turn_R', out: 1, in: -1 } };
// the body with the legs turned to the limb turn's inward end (a double tap of Space; the hip's own turn stays at the
// start posture's -15)
const turnedIn = (limb, more = {}) => K.project({ ...K.start, [LEG[limb].turn]: -65, ...more });
// the two root columns (mm the end moves per degree of the hip's lift and of its sideways joint), probed as the solve does
const columns = (limb, q) => {
  const [a, b] = G.LIMB_CHAIN[limb].joints, e = G.limbPoint(rig, K.asDrawn(q), limb, 'end');
  const col = id => { const h = q[id] + 0.5 <= K.limits[id][1] ? 0.5 : -0.5; return sub(G.limbPoint(rig, K.asDrawn(K.project({ ...q, [id]: q[id] + h })), limb, 'end'), e).map(v => v / h); };
  return [col(a), col(b)];
};
// the most the foot comes back toward a point it had left (within one second) while the same key is held
const backOf = ends => { let worst = 0; for (let i = 0; i < ends.length; i++) { let far = 0; for (let j = i + 1; j < Math.min(ends.length, i + 61); j++) { const d = mm(ends[j], ends[i]); if (d > far) far = d; else worst = Math.max(worst, far - d); } } return worst; };
// S held 2.5 s and the outward key 2.5 s from the body q: where the keys leave the leg (as the game's shadow plays them)
const stallOf = (limb, q) => { const { sh, env } = K.shadowAt(limb, q); return { sh: K.play(sh, env, [[0, -1, 150], [LEG[limb].out, 0, 150]]), env }; };
const turnOf = (limb, sh, q) => { const id = G.LIMB_CHAIN[limb].dial.joint; return Number.isFinite(sh.q[id]) ? sh.q[id] : q[id]; };
// how far apart the hip's two columns stand (degrees to one line) with the shadow's leg on the body q
const apartOf = (limb, sh, q, env) => G.limbRootApartDeg({ rig, segmentsFor: K.asDrawn, targets: { ...q, ...sh.q }, limb, limits: env.limits, project: K.project, opts: G.LIMB_HOLD_TRACK });

test('the rule: a leg\'s turn is its dial joint, outward only; the arm has none; an answer that changes no joint by the hold\'s least move is no move', () => {
  assert.equal(KEY_HIP_TURN.on, true);
  assert.deepEqual(keyHipTurn(G.LIMB_CHAIN.leftLeg), { joint: 'hip_rot_L', parallelDeg: KEY_HIP_TURN.parallelDeg, weight: KEY_HIP_TURN.weight, sign: 1 });
  assert.equal(keyHipTurn(G.LIMB_CHAIN.rightLeg).joint, 'hip_rot_R');
  assert.equal(keyHipTurn(G.LIMB_CHAIN.rightArm), null, 'the right arm has its own turn (spin)');
  assert.equal(keyHipTurn(G.LIMB_CHAIN.leftLeg, { ...KEY_HIP_TURN, on: false }), null);
  const q = { a: 10, b: 20 };
  assert.equal(keyAnswerMoves(null, q), false, 'refused');
  assert.equal(keyAnswerMoves({ joints: { a: 10.01, b: 20 } }, q), false, 'under HOLD_LIGHT minDeg');
  assert.equal(keyAnswerMoves({ joints: { a: 10, b: 20 + 2 * P.HOLD_LIGHT.minDeg } }, q), true);
});

test('the way back of the turn the keys added: its pace, the key that holds it near the stall, and the turn held where the columns would meet again', () => {
  const K = KEY_HIP_TURN, dt = 1 / 60, far = () => 60;
  assert.ok(K.back === true && K.backDegS === 10 && K.freeDeg === 25 && K.parallelDeg === 20 && K.mostDeg === 16, 'the values the design record gives');
  assert.equal(keyHipTurn(G.LIMB_CHAIN.leftLeg, K, -15).most, -15 + K.mostDeg, 'the keys turn the hip at most mostDeg outward of where it was left');
  assert.ok(!('most' in keyHipTurn(G.LIMB_CHAIN.leftLeg)), 'no cap without where it was left');
  // let go: back toward `from` at backDegS, never past it, and done there
  let st = keyHipTurnBack({ now: -10, from: -15, dt, apartAt: far });
  assert.ok(Math.abs(st.to - (-10 - K.backDegS * dt)) < 1e-9 && !st.done, `one frame goes back ${(-10 - st.to).toFixed(3)} degrees`);
  st = keyHipTurnBack({ now: -15 + K.backDegS * dt / 2, from: -15, dt, apartAt: far });
  assert.ok(st.to === -15 && st.done, 'the last frame ends where the turn was left');
  // a key held: not while the columns stand within freeDeg (the key may still need the turn), yes once they stand further apart
  assert.equal(keyHipTurnBack({ now: -10, from: -15, dt, held: true, apartAt: () => K.freeDeg - 1 }).to, -10);
  assert.ok(keyHipTurnBack({ now: -10, from: -15, dt, held: true, apartAt: () => K.freeDeg + 1 }).to < -10);
  // a step that would bring the columns within parallelDeg is not taken: the turn is held there
  const edge = v => (v < -12 ? K.parallelDeg - 0.5 : K.parallelDeg + 5);
  st = keyHipTurnBack({ now: -11.95, from: -15, dt, apartAt: edge });
  assert.ok(st.to === -11.95 && !st.done, 'held where the stall would return');
  assert.ok(keyHipTurnBack({ now: -11.5, from: -15, dt, apartAt: edge }).to < -11.5, 'and taken while it stays clear of it');
  // the way back off: the turn stays (as before); the rule off: the record ends
  assert.equal(keyHipTurnBack({ now: -10, from: -15, dt, apartAt: far }, { ...K, back: false }).to, -10);
  assert.equal(keyHipTurnBack({ now: -10, from: -15, dt, apartAt: far }, { ...K, on: false }).done, true);
  // no time, no step
  assert.equal(keyHipTurnBack({ now: -10, from: -15, dt: 0, apartAt: far }).to, -10);
});

test('the solve at the stall: the hip\'s two columns lie along one line, the answer without the turn goes off the key\'s way, with it along the way and the hip turned outward', () => {
  const limb = 'leftLeg', q = turnedIn(limb, { hip_flex_L: 68.5, hip_abd_L: 43.4, knee_ext_L: -120 });
  const [c1, c2] = columns(limb, q), th = angleDeg(c1, c2);
  assert.ok(Math.min(th, 180 - th) < 2, `the columns are ${th.toFixed(1)} degrees apart`);
  const sg = K.asDrawn(q), end = G.limbPoint(rig, sg, limb, 'end'), root = G.limbPoint(rig, sg, limb, 'root');
  // D (inward for the left leg), one frame at 60 frames a second, and a place 50 mm along its way
  const step = app.LIMB_KEYS.view.speedMps / 60, way = sub(app.limbKeyMove(end.map(v => v / 1000), root.map(v => v / 1000), [-1, 0, 0], 1, 0, step), end.map(v => v / 1000));
  const target = end.map((v, i) => v + way[i] / len(way) * 50);
  const env = K.envOf(limb, q), solve = turn => G.solveLimb({ rig, segmentsFor: K.asDrawn, targets: q, limb, targetMm: target, limits: env.limits, opts: G.LIMB_HOLD_TRACK, project: K.project, memo: null, turn });
  const plain = solve(null), turned = solve(keyHipTurn(G.LIMB_CHAIN[limb]));
  const off = r => angleDeg(sub(r.endMm, end), way);
  assert.equal(app.keyMoveCut(sub(plain.endMm, end).map(v => v / 1000), way), 0, `without the turn the answer is refused (${off(plain).toFixed(0)} degrees off the way)`);
  assert.equal(turned.turned, true);
  assert.ok(off(turned) < 15 && app.keyMoveCut(sub(turned.endMm, end).map(v => v / 1000), way) > 0, `with the turn the answer goes the key's way (${off(turned).toFixed(1)} degrees off)`);
  assert.ok(turned.joints.hip_rot_L > q.hip_rot_L, `the hip turns outward (${q.hip_rot_L} -> ${turned.joints.hip_rot_L.toFixed(1)})`);
  // the outward key A there: a turn inward would be its only way on; the turn is left out
  const wayA = sub(app.limbKeyMove(end.map(v => v / 1000), root.map(v => v / 1000), [-1, 0, 0], -1, 0, step), end.map(v => v / 1000));
  const rA = G.solveLimb({ rig, segmentsFor: K.asDrawn, targets: q, limb, targetMm: end.map((v, i) => v + wayA[i] / len(wayA) * 50), limits: env.limits, opts: G.LIMB_HOLD_TRACK, project: K.project, memo: null, turn: keyHipTurn(G.LIMB_CHAIN[limb]) });
  assert.ok(!(rA.turned && rA.joints.hip_rot_L < q.hip_rot_L), 'the turn never goes inward');
  // where the columns stand apart (the start posture, the leg bent and raised) the turn takes no part
  const q0 = K.project({ ...K.start, hip_flex_L: 60, hip_abd_L: 20, knee_ext_L: -90 }), e0 = G.limbPoint(rig, K.asDrawn(q0), limb, 'end');
  const t0 = e0.map((v, i) => v + [30, 0, 0][i]), env0 = K.envOf(limb, q0);
  const a = G.solveLimb({ rig, segmentsFor: K.asDrawn, targets: q0, limb, targetMm: t0, limits: env0.limits, opts: G.LIMB_HOLD_TRACK, project: K.project, memo: null });
  const b = G.solveLimb({ rig, segmentsFor: K.asDrawn, targets: q0, limb, targetMm: t0, limits: env0.limits, opts: G.LIMB_HOLD_TRACK, project: K.project, memo: null, turn: keyHipTurn(G.LIMB_CHAIN[limb]) });
  assert.equal(b.turned, false);
  assert.ok(!('hip_rot_L' in b.joints) && a.errorMm < 30, 'its answer holds no turn');
});

test('after the limb turn\'s inward end, S and then the outward key leave the leg where the inward key moved nothing; now it moves the leg back in, both legs', () => {
  for (const limb of ['leftLeg', 'rightLeg']) {
    const q = turnedIn(limb), [hf, ha, kn] = G.LIMB_CHAIN[limb].joints;
    let { sh, env } = stallOf(limb, q);
    // the stall's pose: the thigh raised about 70 to 77 degrees, out 43 to 45, the knee bent to its end, the columns along one line
    assert.ok(sh.q[hf] > 60 && sh.q[hf] < 85 && sh.q[ha] > 40 && sh.q[kn] <= -119, `${limb}: S and the outward key leave the leg raised, out and bent (${[hf, ha, kn].map(id => sh.q[id].toFixed(1)).join(', ')})`);
    const [c1, c2] = columns(limb, { ...q, ...sh.q }), th = angleDeg(c1, c2);
    assert.ok(Math.min(th, 180 - th) < 2, `${limb}: the hip's columns lie along one line there (${th.toFixed(1)} degrees)`);
    const turn0 = turnOf(limb, sh, q), e0 = K.points(sh, env).end, ends = [e0];
    let turnLeast = turn0, turnMost = turn0;
    for (let i = 0; i < 60; i++) { sh = P.keyShadowStep(sh, LEG[limb].in, 0, 1 / 60, env); ends.push(K.points(sh, env).end); turnLeast = Math.min(turnLeast, turnOf(limb, sh, q)); turnMost = Math.max(turnMost, turnOf(limb, sh, q)); }
    sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
    const moved = mm(K.points(sh, env).end, e0);
    assert.ok(moved > 150, `${limb}: the inward key held 1 s moves the foot (${moved.toFixed(0)} mm; 0 before)`);
    assert.ok(turnMost > turn0 && turnMost - turn0 < 5 && turnLeast >= turn0 - 1e-9, `${limb}: the hip turned outward by a little (${(turnMost - turn0).toFixed(2)} degrees), never inward`);
    // (KEY_HIP_TURN back: once the leg is free and its columns stand apart, the turn has gone back while the key was held)
    assert.ok(Math.abs(turnOf(limb, sh, q) - turn0) < 1e-6 && apartOf(limb, sh, q, env) > KEY_HIP_TURN.freeDeg, `${limb}: and back where it was by the end (${turnOf(limb, sh, q).toFixed(2)}, the columns ${apartOf(limb, sh, q, env).toFixed(0)} degrees apart)`);
    assert.ok(backOf(ends) < 3, `${limb}: the foot does not go back and forth (${backOf(ends).toFixed(1)} mm)`);
    // and the keys go on as their letters say: the outward key takes it out again, the inward key back in
    const e1 = K.points(sh, env).end; sh = K.play(sh, env, [[LEG[limb].out, 0, 60]]);
    const e2 = K.points(sh, env).end; sh = K.play(sh, env, [[LEG[limb].in, 0, 60]]);
    assert.ok(mm(e2, e1) > 100 && mm(K.points(sh, env).end, e2) > 100, `${limb}: out ${mm(e2, e1).toFixed(0)} mm, in again ${mm(K.points(sh, env).end, e2).toFixed(0)} mm`);
  }
});

test('the hip\'s turn is left alone wherever the columns stand apart: from the start posture and the limb turn\'s outward end, S, A, D and W never turn it', () => {
  for (const limb of ['leftLeg', 'rightLeg']) for (const legTurn of [-25, 25]) {
    const q = K.project({ ...K.start, [LEG[limb].turn]: legTurn }), { out, in: inw } = LEG[limb];
    for (const keys of [[[0, -1, 150], [out, 0, 150], [inw, 0, 210], [out, 0, 60], [inw, 0, 120]], [[0, -1, 150], [inw, 0, 150], [out, 0, 210]], [[0, 1, 60], [out, 0, 150], [0, -1, 150], [inw, 0, 150]]]) {
      const { sh: sh0, env } = K.shadowAt(limb, q);
      const sh = K.play(sh0, env, keys, s => assert.equal(turnOf(limb, s, q), q[G.LIMB_CHAIN[limb].dial.joint], `${limb} turned ${legTurn}: the hip's turn stays`));
      assert.equal(turnOf(limb, sh, q), q[G.LIMB_CHAIN[limb].dial.joint]);
    }
  }
});

test('no stall at the limb turn\'s inward end: from every raised, bent pose on a grid the inward key moves the foot', () => {
  // (the thigh raised 30 to 110, out 30 to 45, the knee bent 100 to 120: the corner where the columns come together;
  // before this rule the inward key moved the foot under 2 mm in 12 frames at three of these poses, two of the right leg
  // and one of the left, all with the knee at its end)
  for (const limb of ['leftLeg', 'rightLeg']) {
    const [hf, ha, kn] = G.LIMB_CHAIN[limb].joints, seen = new Set();
    for (let f = 30; f <= 110; f += 5) for (const a of [30, 35, 40, 45]) for (const k of [-100, -110, -120]) {
      const q = turnedIn(limb, { [hf]: f, [ha]: a, [kn]: k }), key = [hf, ha, kn].map(id => q[id].toFixed(1)).join(',');
      if (seen.has(key)) continue; seen.add(key);
      let { sh, env } = K.shadowAt(limb, q);
      const e0 = K.points(sh, env).end;
      for (let i = 0; i < 12; i++) sh = P.keyShadowStep(sh, LEG[limb].in, 0, 1 / 60, env);
      const moved = mm(K.points(sh, env).end, e0);
      assert.ok(moved >= 3, `${limb} at ${key}: the inward key moved the foot ${moved.toFixed(1)} mm in 12 frames`);
    }
  }
});

test('the turn a short press added goes back once the key is let go, at backDegS, or is held where the hip\'s columns would come within parallelDeg again', () => {
  for (const limb of ['leftLeg', 'rightLeg']) {
    const q = turnedIn(limb), { sh: sh0, env } = stallOf(limb, q), turn0 = turnOf(limb, sh0, q);
    let backSeen = false, heldSeen = false;
    for (const n of [2, 12]) {
      let sh = sh0;
      for (let i = 0; i < n; i++) sh = P.keyShadowStep(sh, LEG[limb].in, 0, 1 / 60, env);
      const up = turnOf(limb, sh, q);
      assert.ok(up > turn0 && up - turn0 <= KEY_HIP_TURN.mostDeg, `${limb}, ${n} frames: the key turned the hip outward ${(up - turn0).toFixed(2)} degrees`);
      let prev = up, fastest = 0;
      for (let i = 0; i < 120; i++) {
        sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
        const t = turnOf(limb, sh, q);
        fastest = Math.max(fastest, prev - t); prev = t;
        assert.ok(t >= turn0 - 1e-9 && t <= up + 1e-9, `${limb}, ${n} frames: the way back goes no further than where the turn was left (${t.toFixed(2)})`);
      }
      assert.ok(fastest <= KEY_HIP_TURN.backDegS / 60 + 1e-9, `${limb}, ${n} frames: at most backDegS (${(fastest * 60).toFixed(2)} degrees a second)`);
      const t = turnOf(limb, sh, q), ap = apartOf(limb, sh, q, env);
      if (Math.abs(t - turn0) < 1e-6) { backSeen = true; assert.equal(sh.hipBack, null, 'the record ends there'); continue; }
      // held: the next step back would leave the columns within parallelDeg, where the stall returns
      heldSeen = true;
      const step = Math.max(t - KEY_HIP_TURN.backDegS / 60, turn0), apBack = apartOf(limb, { ...sh, q: { ...sh.q, [G.LIMB_CHAIN[limb].dial.joint]: step } }, q, env);
      assert.ok(!(apBack > KEY_HIP_TURN.parallelDeg), `${limb}, ${n} frames: held at ${t.toFixed(2)} (columns ${ap.toFixed(1)} apart) because a step back leaves them ${apBack.toFixed(1)} apart`);
      // the leg is free there: the inward key moves it on, and the turn then goes back
      const e1 = K.points(sh, env).end;
      sh = K.play(sh, env, [[LEG[limb].in, 0, 60]]);
      for (let i = 0; i < 60; i++) sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
      assert.ok(mm(K.points(sh, env).end, e1) > 150, `${limb}, ${n} frames: from the held turn the inward key moves the leg on`);
      assert.ok(Math.abs(turnOf(limb, sh, q) - turn0) < 1e-6, `${limb}, ${n} frames: and the turn is back where it was (${turnOf(limb, sh, q).toFixed(2)})`);
    }
    if (limb === 'leftLeg') assert.ok(backSeen && heldSeen, 'the left leg shows both: a short press held at the stall, a longer one going back');
  }
});

test('after a drag has turned the hip inward the keys turn it out no further than mostDeg, still free the leg, and give the turn back', () => {
  // (the drag's inward end, hip turn -40 with the start's limb turn, the leg raised, out 45 and the knee bent to its end:
  // the inward key moved nothing before the hip's turn; with it the hip turned 20.2 (left) and 14.6 (right) degrees
  // outward in 2.5 s and kept that turn, a half of the drag's)
  const cases = [['leftLeg', { hip_rot_L: -40, hip_flex_L: 42.5, hip_abd_L: 45, knee_ext_L: -120 }, -25], ['rightLeg', { hip_rot_R: -40, hip_flex_R: 72.5, hip_abd_R: 45, knee_ext_R: -120 }, -25]];
  for (const [limb, more, legTurn] of cases) {
    const q = K.project({ ...K.start, [LEG[limb].turn]: legTurn, ...more }), id = G.LIMB_CHAIN[limb].dial.joint, ha = G.LIMB_CHAIN[limb].joints[1];
    let { sh, env } = K.shadowAt(limb, q);
    const e0 = K.points(sh, env).end;
    let most = q[id];
    for (let i = 0; i < 150; i++) { sh = P.keyShadowStep(sh, LEG[limb].in, 0, 1 / 60, env); most = Math.max(most, turnOf(limb, sh, q)); }
    const moved = mm(K.points(sh, env).end, e0);
    assert.ok(most - q[id] > 1 && most - q[id] <= KEY_HIP_TURN.mostDeg + 1e-9, `${limb} turned ${q[id]}: the keys turned the hip ${(most - q[id]).toFixed(1)} degrees outward, at most mostDeg (before: 20.2 left, 14.6 right)`);
    assert.ok(moved > 150 && sh.q[ha] < 0, `${limb} turned ${q[id]}: the inward key still brings the leg in (${moved.toFixed(0)} mm, out ${sh.q[ha].toFixed(1)})`);
    for (let i = 0; i < 90; i++) sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
    assert.ok(Math.abs(turnOf(limb, sh, q) - q[id]) < 1e-6, `${limb} turned ${q[id]}: the drag's turn is given back (${turnOf(limb, sh, q).toFixed(2)})`);
  }
});

test('S and the inward key held together can spend the whole of mostDeg before the leg reaches the stall: the inward key still frees the leg', () => {
  // (a sequence from a random key search on the key shadow, 60 frames a second: the right leg, its hip turned to the
  // drag's inward end with the start's limb turn; S+A held 0.5 s took the turn to the cap with the leg raised about 70,
  // out 44 and the knee at its end, the hip's columns about a degree from one line. With mostDeg 12 the inward key then
  // moved the foot 0 mm for 2.5 s; with 16 it brings the leg in)
  const limb = 'rightLeg', id = G.LIMB_CHAIN[limb].dial.joint, [hf, ha, kn] = G.LIMB_CHAIN[limb].joints;
  const q = K.project({ ...K.start, hip_rot_R: -40, leg_turn_R: -25 });
  let { sh, env } = K.shadowAt(limb, q);
  // [ax, az, frames held, key-free frames after]: S, D, S+D, S+A, W+D, D, S+A
  for (const [ax, az, n, gap] of [[0, -1, 150, 1], [1, 0, 150, 1], [1, -1, 300, 1], [-1, -1, 24, 1], [1, 1, 6, 10], [1, 0, 60, 0], [-1, -1, 30, 60]]) {
    for (let i = 0; i < n; i++) sh = P.keyShadowStep(sh, ax, az, 1 / 60, env);
    for (let i = 0; i < gap; i++) sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
  }
  const added = turnOf(limb, sh, q) - q[id];
  assert.ok(added > KEY_HIP_TURN.mostDeg - 0.5 && added <= KEY_HIP_TURN.mostDeg + 1e-9, `S+A took the turn to the cap (${added.toFixed(2)} degrees added)`);
  assert.ok(sh.q[hf] > 60 && sh.q[hf] < 80 && sh.q[ha] > 40 && sh.q[kn] <= -119, `the leg raised, out and bent (${[hf, ha, kn].map(j => sh.q[j].toFixed(1)).join(', ')})`);
  const e0 = K.points(sh, env).end;
  for (let i = 0; i < 150; i++) sh = P.keyShadowStep(sh, -1, 0, 1 / 60, env);
  const moved = mm(K.points(sh, env).end, e0);
  assert.ok(moved > 150 && sh.q[ha] < 0, `the inward key held 2.5 s brings the leg in (${moved.toFixed(0)} mm, out ${sh.q[ha].toFixed(1)}; 0 mm with mostDeg 12)`);
  for (let i = 0; i < 60; i++) sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
  assert.ok(Math.abs(turnOf(limb, sh, q) - q[id]) < 1e-6, `and the turn is back where the drag left it (${turnOf(limb, sh, q).toFixed(2)})`);
});

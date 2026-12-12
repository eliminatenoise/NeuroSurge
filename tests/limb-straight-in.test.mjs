/** A straight limb drawn in with S starts to bend (8 December 2026, ns-limb-pace KEY_STRAIGHT_IN): the rule's own
 * arithmetic, and the pose it was written for played on the key shadow (the hold's own frame of the keys on a limb at
 * rest) on the game's own body loaded from disk. These establish what the rule computes on this one reference body;
 * nothing here says anything about a real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { LIMB_KEYS, limbKeyMove, limbKeyFollow, keyMoveCut } = await import(path.join(repo, 'scene/src/ns-app.mjs'));
const G = await import(path.join(repo, 'scene/src/ns-grasp.mjs'));
const PACE = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const { loadBody } = await import(path.join(repo, 'tools/load-body.mjs'));
const { body, rig, baked } = await loadBody(repo);
const { KEY_STRAIGHT_IN: K, keyStraightIn } = PACE;

test('the rule: only a straight limb, only drawn straight in, only a move that brings the end nearer, never a long one', () => {
  assert.equal(K.on, true);
  assert.equal(K.most, LIMB_KEYS.view.keyLatFar, 'no longer than the sideways part the keys allow a move far off their way');
  assert.ok(K.straightDeg >= 6 && K.straightDeg <= 15, 'from 6 degrees of knee the keys\' own rule takes the move; an elbow or knee bent further is not straight');
  const root = [0, 1, 0], end = [0, 0, 0], way = [0, 0.01, 0]; // (the limb hangs straight down; S draws its end up, 10 mm)
  // 4.5 mm almost all aside, 88 degrees off the way: the keys' own rule refuses it, this one takes it whole
  const aside = [0.0045 * Math.cos(2 * Math.PI / 180), 0.0045 * Math.sin(2 * Math.PI / 180), 0];
  assert.equal(keyMoveCut(aside, way), 0, 'the keys\' own rule refuses a move 88 degrees off the way');
  assert.equal(keyStraightIn(root, end, 0, aside, way), 1);
  assert.equal(keyStraightIn(root, end, -3, aside, way), 1, 'a knee counts from straight either way round');
  assert.equal(keyStraightIn(root, end, K.straightDeg + 1, aside, way), 0, 'a bent limb: the keys\' own rule alone');
  assert.equal(keyStraightIn(root, end, -K.straightDeg - 1, aside, way), 0);
  // a longer move is cut to half the keys' step
  const long = aside.map(v => v * 4), k = keyStraightIn(root, end, 0, long, way);
  assert.ok(Math.abs(k * Math.hypot(...long) - K.most * 0.01) < 1e-12 && k < 1);
  // a move that only slides aside, or takes the end away from the root, still waits
  assert.equal(keyStraightIn(root, end, 0, [0.0045, 0, 0], way), 0, 'nothing of it goes toward the root');
  assert.equal(keyStraightIn(root, end, 0, [0.0045, -0.0002, 0], way), 0, 'away from the root');
  // the keys' way is not straight in: W, A or D, or S with A or D
  assert.equal(keyStraightIn(root, end, 0, aside, [0, -0.01, 0]), 0, 'W');
  assert.equal(keyStraightIn(root, end, 0, aside, [0.01, 0, 0]), 0, 'D');
  assert.equal(keyStraightIn(root, end, 0, aside, [0.007, 0.007, 0]), 0, 'S with D');
  // nothing to work with
  assert.equal(keyStraightIn(root, end, 0, [0, 0, 0], way), 0);
  assert.equal(keyStraightIn(root, end, 0, aside, [0, 0, 0]), 0);
  assert.equal(keyStraightIn(root, root, 0, aside, way), 0);
  assert.equal(keyStraightIn(root, end, NaN, aside, way), 0);
  assert.equal(keyStraightIn(root, end, 0, aside, way, { ...K, on: false }), 0);
});

const rest = body.bodyPostureAngles(baked);
const opts = { anchor: 'pelvis', baked, holdChest: false };
const asDrawn = q => body.poseBodySegments(rig, body.softExtensionAngles(body.passiveKneeAngles(q)), opts);
const limits = body.bodyPostureLimits(baked);
const project = t => body.clampBodyJointTargets(t).applied;
const start = project(rest);
const shadowOf = (limb, q) => {
  const c = G.LIMB_CHAIN[limb], q0 = {};
  for (const id of [...c.joints, ...(c.spin ? [c.spin.joint] : [])]) q0[id] = q[id];
  const env = { rig, chain: c, base: q, asDrawn, limbPoint: G.limbPoint, solveLimb: G.solveLimb, limits: G.holdLimits(limits, limb, q), project,
    opts: { follow: G.LIMB_HOLD_FOLLOW, track: G.LIMB_HOLD_TRACK, reach: G.LIMB_HOLD_REACH }, keyMove: limbKeyMove, keyFollow: limbKeyFollow, keyCut: keyMoveCut,
    speedMps: LIMB_KEYS.view.speedMps, leadM: LIMB_KEYS.view.leadM, maxDt: 0.1, keepOut: null };
  return { c, env, sh: PACE.keyShadowNew(limb, q0) };
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;

test('a straight leg stretched back and across answers S: the knee bends from the first frame, slowly, then at the keys\' pace', () => {
  const stepMm = LIMB_KEYS.view.speedMps / 60 * 1000;
  for (const [limb, s] of [['rightLeg', 'R'], ['leftLeg', 'L']]) {
    for (const flex of [-30, -20]) {
      const q = project({ ...start, ['hip_flex_' + s]: flex, ['hip_abd_' + s]: -30, ['knee_ext_' + s]: 0 });
      let { c, env, sh } = shadowOf(limb, q);
      const p0 = PACE.keyShadowPoints(sh, env);
      let prev = p0.end, reach = dist(p0.end, p0.root), first6 = 0, most = 0;
      for (let i = 0; i < 60; i++) {
        sh = PACE.keyShadowStep(sh, 0, -1, 1 / 60, env);
        const p = PACE.keyShadowPoints(sh, env), d = dist(p.end, prev), r = dist(p.end, p.root);
        assert.ok(r <= reach + 0.05, `${limb} ${flex}, frame ${i}: the foot never goes away from the hip (${reach.toFixed(2)} to ${r.toFixed(2)} mm)`);
        if (i < 6) { assert.ok(d > 2, `${limb} ${flex}, frame ${i}: the foot moves (${d.toFixed(2)} mm)`); first6 += d; }
        most = Math.max(most, d); prev = p.end; reach = r;
      }
      assert.ok(first6 <= 6 * stepMm * 0.75, `${limb} ${flex}: slowly at first (${first6.toFixed(1)} mm in 6 frames; the keys' own step is ${stepMm.toFixed(1)} a frame)`);
      assert.ok(most <= stepMm * LIMB_KEYS.view.keyMost + 0.5, `${limb} ${flex}: never thrown (${most.toFixed(1)} mm in a frame at the most)`);
      assert.ok(sh.q[c.bend] < -25, `${limb} ${flex}: the knee has bent (${sh.q[c.bend].toFixed(1)})`);
      assert.ok(reach < dist(p0.end, p0.root) - 30, `${limb} ${flex}: the foot has come nearer the hip (${dist(p0.end, p0.root).toFixed(0)} to ${reach.toFixed(0)} mm)`);
      // and W takes it back out: nothing of it stays (S let go first: a frame with no key ends S's own line)
      const bent = reach;
      sh = PACE.keyShadowStep(sh, 0, 0, 1 / 60, env);
      for (let i = 0; i < 60; i++) sh = PACE.keyShadowStep(sh, 0, 1, 1 / 60, env);
      const p1 = PACE.keyShadowPoints(sh, env);
      assert.ok(dist(p1.end, p1.root) > bent + 25, `${limb} ${flex}: W stretches it again (${bent.toFixed(0)} to ${dist(p1.end, p1.root).toFixed(0)} mm)`);
    }
  }
});

test('where the keys\' own rule takes S, this rule changes nothing: a straight leg hanging, lifted forward, or out to the side', () => {
  for (const [limb, s] of [['rightLeg', 'R'], ['leftLeg', 'L']]) {
    for (const [flex, abd] of [[0, 0], [60, 0], [0, 30], [-30, 0]]) {
      const q = project({ ...start, ['hip_flex_' + s]: flex, ['hip_abd_' + s]: abd, ['knee_ext_' + s]: 0 });
      let { env, sh } = shadowOf(limb, q);
      const cut = env.keyCut, e0 = PACE.keyShadowPoints(sh, env).end;
      let refused = 0;
      env.keyCut = (m, way) => { const k = cut(m, way); if (!(k > 0)) refused++; return k; };
      for (let i = 0; i < 12; i++) sh = PACE.keyShadowStep(sh, 0, -1, 1 / 60, env);
      assert.equal(refused, 0, `${limb} at ${flex}, ${abd}: the keys' own rule never refuses the cut-back move, so this rule is never asked`);
      assert.ok(dist(PACE.keyShadowPoints(sh, env).end, e0) > 100, `${limb} at ${flex}, ${abd}: S draws the foot in at the keys' pace`);
    }
  }
});

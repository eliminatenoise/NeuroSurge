/** A limb pushed by a movement from the brain of the chosen limb goes back with that movement (25 November 2026; a
 * browser hunt of Body update 78, finding 7: with your left arm chosen, "Swing left arm in across the body" left the left
 * leg 26 mm off its place until Reset body; the rule: no movement is permanent). Pure checks of
 * ns-limb-pace PUSH_BACK byMove (pushMoverMove, pushBackAfter's `by`) and of the way back stepped on the game's own
 * activity (ns-actions), as ns-app stepPushBack steps it. They establish what this display rule computes; nothing here
 * says anything about a real limb. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const { createActivity, CLICK_HALF_S } = await import(path.join(repo, 'scene/src/ns-actions.mjs'));
const B = await import(path.join(repo, 'scene/src/ns-body.mjs'));
const H = 1 / 60, REST = B.bodyPostureAngles(B.DEFAULT_BODY_POSTURE), LIM = B.bodyPostureLimits(B.DEFAULT_BODY_POSTURE);

test('PUSH_BACK byMove: which movements carry each limb, and how far', () => {
  assert.equal(P.PUSH_BACK.byMove, true);
  assert.ok(P.PUSH_BACK.handRestMmS >= 100);
  // the game arm: its shoulder, elbow and wrist movements, not the hand's own
  const arm = { armJerk: { shoulder_adduction: [0.4, 0] }, drive: { shoulder_adduction: 0.6 } };
  assert.deepEqual(P.pushMoverMove(arm, 'leftArm'), { moving: true, away: 60 });
  assert.equal(P.pushMoverMove({ armJerk: { grasp_close: [0.4, 0] }, drive: { grasp_close: 1 } }, 'leftArm').moving, false, 'a fist moves no rod of the arm');
  // a leg: its hip and knee, measured from the joints' places; not the ankle or the toes
  const leg = { bodyJerk: { hip_flex_L: [110, 0.3, 1] }, bodyPos: { hip_flex_L: 40 }, bodyGoal: { hip_flex_L: 10 } };
  assert.deepEqual(P.pushMoverMove(leg, 'leftLeg'), { moving: true, away: 30 });
  assert.equal(P.pushMoverMove(leg, 'rightLeg').moving, false, 'the other leg is not carried');
  assert.equal(P.pushMoverMove({ bodyJerk: { ankle_dorsi_L: [20, 0.3, 1] }, bodyPos: {}, bodyGoal: {} }, 'leftLeg').moving, false);
  assert.equal(P.pushMoverMove({ bodyJerk: { r_elbow_flex: [90, 0, 0] }, bodyPos: { r_elbow_flex: 50 }, bodyGoal: { r_elbow_flex: 8 } }, 'rightArm').moving, true, 'a return counts too');
  assert.deepEqual(P.pushMoverMove(null, 'leftLeg'), { moving: false, away: 0 });
  assert.deepEqual(P.pushMoverMove(leg, 'tail'), { moving: false, away: 0 });
  for (const m of Object.values(P.PUSH_BACK_MOVERS)) for (const id of m.joints || []) assert.ok(B.BODY_JOINT_IDS.includes(id), `${id} is a body joint`);
  // the record keeps who pushed; a record of the trunk is as it was
  const r = P.pushBackAfter(null, { hip_flex_L: 0 }, { hip_flex_L: -2 }, 60, 'leftArm');
  assert.equal(r.by, 'leftArm');
  assert.equal('by' in P.pushBackAfter(null, { hip_flex_L: 0 }, { hip_flex_L: -2 }, 20), false);
  assert.equal(P.pushBackStep(r, { place: { hip_flex_L: -2 }, away: 60, dt: H }).rec.by, 'leftArm', 'kept through the way back');
});

/** The movement `press` on the activity; at frame pushAt the limb `joints` is pushed by `push` (its places, a limbPlace, as
 * the app's push sets them), recorded with the mover's own `away`, and stepped back each frame as ns-app stepPushBack
 * does. Returns the places of those joints frame by frame and the frame the movement and the record ended. */
function run(press, mover, push, pushAt = 12) {
  const A = createActivity({ bodyRest: REST, bodyJointLimits: LIM });
  let s = A.step(A.state, [], 2.5); s = A.step(s, [{ type: 'gaze', kind: 'empty', at: 0 }], H);
  const ids = Object.keys(push), before = Object.fromEntries(ids.map(id => [id, s.bodyGoal[id]]));
  let rec = null, moveEnd = null, recEnd = null;
  const frames = [];
  for (let f = 0; f < 240; f++) {
    s = A.stepGated(s, f === 3 ? [{ type: 'muscle', regionOnly: false, at: 0, ...press }] : [], H).state;
    const mv = P.pushMoverMove(s, mover);
    if (f === pushAt) {
      assert.ok(mv.moving, 'the push comes while the mover\'s own movement runs');
      const after = Object.fromEntries(ids.map(id => [id, before[id] + push[id]]));
      s = A.step(s, [{ type: 'limbPlace', joints: after }], 0);
      rec = P.pushBackAfter(null, before, after, mv.away, mover);
    } else if (rec) {
      const b = P.pushBackStep(rec, { place: s.bodyGoal, away: mv.moving ? mv.away : 0, atRest: !mv.moving, dt: H });
      if (Object.keys(b.joints).length) s = A.step(s, [{ type: 'limbPlace', joints: b.joints }], 0);
      rec = b.done ? null : b.rec;
      if (!rec) recEnd = f;
    }
    if (f > 3 && !mv.moving && moveEnd === null) moveEnd = f;
    frames.push({ f, away: mv.away, moving: mv.moving, places: Object.fromEntries(ids.map(id => [id, s.bodyGoal[id]])) });
  }
  return { frames, before, moveEnd, recEnd, end: Object.fromEntries(ids.map(id => [id, s.bodyGoal[id]])) };
}

test('PUSH_BACK byMove on the activity: the left leg pushed by "Swing left arm in across the body" goes back with the arm and ends exactly at its places', () => {
  // (the push the hunt traced: hip flexion -2.05, knee -6 to -2.2, hip abduction +0.4 degrees)
  const push = { hip_flex_L: -2.05, knee_ext_L: 3.8, hip_abd_L: 0.4 };
  const r = run({ regionId: 'rh_shoulder', actionId: 'shoulder_adduction' }, 'leftArm', push);
  // (3 December 2026: since dbdad5c a press's movement lasts 2 CLICK_HALF_S, out and back: it ends about 22 frames after
  // the press at frame 3)
  assert.ok(r.moveEnd >= 3 + Math.round(2 * CLICK_HALF_S / H) - 2 && r.moveEnd < 200, `the arm's movement ends (frame ${r.moveEnd})`);
  assert.ok(r.recEnd !== null && r.recEnd <= r.moveEnd + 6, `the way back ends with it (frame ${r.recEnd}; the movement ${r.moveEnd})`);
  for (const id of Object.keys(push)) assert.ok(Math.abs(r.end[id] - r.before[id]) < 1e-9, `${id} back at its place (${r.end[id]} for ${r.before[id]})`);
  // while the arm still comes in the leg stays pushed (nothing is pulled back into the arm); once the arm goes back the
  // leg goes back in step with it, and never past its place
  const peak = r.frames.reduce((a, b) => (b.away > a.away ? b : a));
  for (const fr of r.frames.filter(x => x.f > 12 && x.f <= peak.f)) assert.ok(Math.abs(fr.places.hip_flex_L - (r.before.hip_flex_L + push.hip_flex_L)) < 1e-9, `frame ${fr.f}: still where the push left it`);
  const mid = r.frames.find(x => x.f > peak.f && x.away < 0.5 * r.frames[12].away);
  assert.ok(mid && mid.places.hip_flex_L > r.before.hip_flex_L + push.hip_flex_L + 0.3, `halfway back with the arm (${mid && mid.places.hip_flex_L.toFixed(2)})`);
  for (const fr of r.frames) assert.ok(fr.places.hip_flex_L <= r.before.hip_flex_L + 1e-9 && fr.places.hip_flex_L >= r.before.hip_flex_L + push.hip_flex_L - 1e-9, `frame ${fr.f}: between the push and the place`);
});

test('PUSH_BACK byMove on the activity: the right arm pushed by "Lift right thigh" (the right leg chosen) goes back with the thigh', () => {
  const push = { r_shoulder_abd: 10.2, r_shoulder_flex: -6.4 };
  const r = run({ regionId: 'lh_hip', actionId: 'lh_hip_flex' }, 'rightLeg', push, 20);
  assert.ok(r.recEnd !== null && r.recEnd <= r.moveEnd + 6, `the way back ends with the thigh's return (frame ${r.recEnd}; ${r.moveEnd})`);
  for (const id of Object.keys(push)) assert.ok(Math.abs(r.end[id] - r.before[id]) < 1e-9, `${id} back at its place (${r.end[id]} for ${r.before[id]})`);
});

test('PUSH_BACK moveClear: the allowed overlap never grows, and a cut step keeps its places', () => {
  assert.equal(P.PUSH_BACK.moveClear, true);
  assert.equal(P.PUSH_BACK.restPushEnds, true);
  // touching at least; then the least overlap seen since the way back began
  assert.equal(P.pushBackAllowM(NaN, -0.05, 0.003), 0.003, 'apart: touching');
  assert.equal(P.pushBackAllowM(NaN, 0.012, 0.003), 0.012, 'already in: as deep as now');
  assert.equal(P.pushBackAllowM(0.012, 0.02, 0.003), 0.012, 'never deeper than before');
  assert.equal(P.pushBackAllowM(0.012, 0.006, 0.003), 0.006, 'out a little: the less');
  assert.equal(P.pushBackAllowM(0.006, -0.1, 0.003), 0.003, 'out: touching again');
  // a step cut to a share: its joints move that share, `last` holds the cut places, it is not done
  const rec = P.pushBackAfter(null, { a: 0, b: 5 }, { a: 10, b: 5 }, 0, 'rightLeg');
  const step = P.pushBackStep(rec, { place: { a: 10, b: 5 }, atRest: true, dt: 0.05 }, { ...P.PUSH_BACK, restDegS: 100 });
  assert.deepEqual(step.joints, { a: 5 });
  const cut = P.pushBackCut(step, { a: 10, b: 5 }, 0.4);
  assert.deepEqual(cut.joints, { a: 8 });
  assert.equal(cut.rec.last.a, 8);
  assert.equal(cut.rec.last.b, 5);
  assert.equal(cut.done, false);
  assert.equal(cut.rec.by, 'rightLeg');
  assert.deepEqual(P.pushBackCut(step, { a: 10, b: 5 }, 0).joints, {}, 'share 0: nothing set');
  assert.equal(P.pushBackCut(step, { a: 10, b: 5 }, 1), step, 'nothing cut: the step itself');
  // the next frame goes on from the cut place (not taken for a change made by something else)
  const next = P.pushBackStep(cut.rec, { place: { a: 8, b: 5 }, atRest: true, dt: 0.05 }, { ...P.PUSH_BACK, restDegS: 100 });
  assert.deepEqual(next.joints, { a: 3 });
});

/** A way back on one joint, a, from 10 to 0 degrees, cut as ns-app stepPushBack cuts it (moveClear) against a limb in
 * the way: overlapAt(a, frame) in metres. Returns, frame by frame, the place and the overlap, and the frame it ended.
 * allowOf(prev, now): the rule for the allowed overlap. */
function wayBack(overlapAt, frames, allowOf) {
  let rec = P.pushBackAfter(null, { a: 0 }, { a: 10 }, 40, 'rightLeg'), place = 10, prev = NaN;
  const tr = [];
  for (let f = 0; f < frames; f++) {
    const away = Math.max(0, 40 - f * 2), atRest = away === 0;
    let b = P.pushBackStep(rec, { place: { a: place }, away, atRest, dt: H });
    if (Object.keys(b.joints).length) {
      const allow = allowOf(prev, overlapAt(place, f)); prev = allow;
      const share = P.aheadShare(s => overlapAt(place + (b.joints.a - place) * s, f) - allow);
      if (share < 1) b = P.pushBackCut(b, { a: place }, share);
    }
    if (Number.isFinite(b.joints.a)) place = b.joints.a;
    rec = b.rec;
    tr.push({ f, place, over: overlapAt(place, f) });
    if (b.done) return { tr, end: f };
  }
  return { tr, end: null };
}

test('PUSH_BACK moveClear: a way back against a limb still in the way waits touching it, does not creep in, and goes home once it is clear', () => {
  // the other limb lies where the pushed one was (held up by the look) for 1200 frames: at a = 0 they would overlap
  // 30 mm, at a = 10 they are 10 mm apart; then it is gone (the look lowered the leg)
  const inWay = (a, f) => (f < 1200 ? 0.03 - a * 0.004 : -0.1);
  const r = wayBack(inWay, 1800, (prev, now) => P.pushBackAllowM(prev, now, 0.003));
  const held = r.tr.filter(x => x.f < 1200), deepest = Math.max(...held.map(x => x.over)), at = held[held.length - 1];
  assert.ok(deepest <= 0.003 + P.LIMB_BLOCK.tolM + 1e-9, `no deeper than touching (${(deepest * 1000).toFixed(2)} mm)`);
  assert.ok(at.place < 7.5 && at.place > 6.4, `it waits where they touch (${at.place.toFixed(2)} degrees left)`);
  assert.ok(r.end !== null && r.end > 1200 && r.tr[r.tr.length - 1].place === 0, `then it goes home, exactly (frame ${r.end})`);
  // measured against the frame before (the first version of this rule), the stop's tolerance let it sink a little each frame
  const creep = wayBack(inWay, 1200, (prev, now) => Math.max(0.003, now));
  assert.ok(Math.max(...creep.tr.map(x => x.over)) > 0.02, 'the old measure crept in');
});

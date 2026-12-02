/** "Straighten knee" and "Straighten right elbow" are drawn straightening (25 November 2026; section 219, point 3; a
 * play-through of update 78, finding 5). Each brain area is to give a clear movement. The soft bend (ns-body
 * EXTENSION_SOFT_BEND) drew a straight knee at 10 degrees and a straight elbow at 12, so the knee's 6 degrees of
 * straightening from the start posture were drawn as 1.7 (the foot moved 5 px at 1600x900) and the elbow's 8 as 2.4.
 * While a movement from the brain drives such a joint to full extension half the soft bend now fades with the movement
 * (ns-body softBendRelease), as ns-app draws it: the joint is drawn 5 (knee) or 6 (elbow) degrees bent at the
 * movement's end, never straight (the soft bend's aim: a slight bend, never a joint held dead straight). Display rules;
 * nothing measured. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createActivity, JOINT_LATCH } from '../scene/src/ns-actions.mjs';
import { DEFAULT_BODY_POSTURE, bodyPostureAngles, bodyPostureLimits, softExtensionAngles, softBendRelease, easeSoftRelease, SOFT_EXTENSION_JOINTS, EXTENSION_SOFT_BEND } from '../scene/src/ns-body.mjs';

const H = 1 / 60;
const REST = bodyPostureAngles(DEFAULT_BODY_POSTURE), LIM = bodyPostureLimits(DEFAULT_BODY_POSTURE);
const press = (regionId, actionId) => ({ type: 'muscle', regionId, actionId, regionOnly: false, at: 0 });
function started(opts = {}) {
  const A = createActivity({ bodyRest: REST, bodyJointLimits: LIM, ...opts });
  let s = A.step(A.state, [], 2.5);
  s = A.step(s, [{ type: 'gaze', kind: 'empty', at: 0 }], H);
  return { A, s };
}
// the frame's drawn angles, as ns-app draws them: the activity's own angles with the soft bend, released by a movement
const drawn = st => {
  const release = {};
  for (const j of SOFT_EXTENSION_JOINTS) release[j] = softBendRelease(st.bodyJerk[j], st.bodyGoal[j], st.bodyPos[j]);
  return softExtensionAngles({ ...REST, ...st.bodyPos }, EXTENSION_SOFT_BEND, release);
};
const run = (A, s, n) => { const out = []; for (let i = 0; i < n; i++) { s = A.stepGated(s, [], H).state; out.push(s); } return out; };

test('softBendRelease: the share of a movement to full extension, else 0', () => {
  assert.deepEqual(SOFT_EXTENSION_JOINTS, ['r_elbow_flex', 'knee_ext_L', 'knee_ext_R']);
  assert.equal(softBendRelease(undefined, -6, -3), 0, 'no movement: the soft bend stays');
  assert.equal(softBendRelease([-90, 0.4, -1], -6, -30), 0, 'a bend is not a straightening');
  assert.equal(softBendRelease([-3, 0.4, 1], -6, -4), 0, 'a movement that stops short of full extension keeps the soft bend');
  assert.equal(softBendRelease([0, 0.4, 1], 0, 0), 0, 'no room (the keys left the knee straight): the light only, the soft bend stays');
  assert.equal(softBendRelease([0, 0.4, 1], -6, -6), 0);
  assert.equal(softBendRelease([0, 0.4, 1], -6, -3), 0.5);
  assert.equal(softBendRelease([0, 0, 1], -6, -1.5), 0.75, 'on the way back too');
  assert.equal(softBendRelease([0, 0.4, 1], -6, 0), 1);
  assert.equal(softBendRelease([0, 0.4, -1], 8, 2), 0.75, 'the elbow: positive is bent');
  assert.equal(softBendRelease([0, 0.4, 1], -6, -7), 0, 'never below 0');
  assert.equal(softBendRelease([0, 0.4, 1], -6, NaN), 0);
});

test('softExtensionAngles: without a release the soft bend is as before; a full release keeps half the bend', () => {
  assert.equal(EXTENSION_SOFT_BEND.moveRelease, 0.5, 'a straightening movement takes away half the soft bend, never all of it');
  const q = { r_elbow_flex: 8, knee_ext_L: -6, knee_ext_R: 0 };
  assert.deepEqual(softExtensionAngles(q), softExtensionAngles(q, EXTENSION_SOFT_BEND, null));
  assert.deepEqual(softExtensionAngles(q), softExtensionAngles(q, EXTENSION_SOFT_BEND, { knee_ext_L: 0, r_elbow_flex: 0 }));
  const a = softExtensionAngles(q);
  assert.ok(Math.abs(a.knee_ext_L + Math.hypot(6, 10)) < 1e-9 && a.knee_ext_R === -10 && Math.abs(a.r_elbow_flex - Math.hypot(8, 12)) < 1e-9);
  const b = softExtensionAngles({ r_elbow_flex: 0, knee_ext_L: 0, knee_ext_R: 0 }, EXTENSION_SOFT_BEND, { knee_ext_L: 1, knee_ext_R: 1, r_elbow_flex: 1 });
  assert.deepEqual([b.knee_ext_L, b.knee_ext_R, b.r_elbow_flex], [-5, -5, 6], 'at a straightening\'s end: the knee 5 degrees bent, the elbow 6');
  const c = softExtensionAngles(q, EXTENSION_SOFT_BEND, { knee_ext_R: 0.5 });
  assert.equal(c.knee_ext_R, -7.5, 'three quarters of the bend at half the movement');
  assert.equal(c.knee_ext_L, a.knee_ext_L, 'the other joints keep theirs');
  const full = softExtensionAngles(q, { ...EXTENSION_SOFT_BEND, moveRelease: 1 }, { knee_ext_L: 1, knee_ext_R: 1, r_elbow_flex: 1 });
  assert.deepEqual([full.knee_ext_L, full.knee_ext_R, full.r_elbow_flex], [-6, -0, 8], 'moveRelease 1 would draw the joint at its own angle');
});

test('"Straighten left / right knee" and "Straighten right elbow" are drawn from their drawn rest to slightly bent and back', () => {
  for (const reduced of [false, true]) {
    const { A, s } = started(reduced ? { jointSpring: JOINT_LATCH.reducedMotion, armPoseTau: JOINT_LATCH.reducedArmPoseTau } : {});
    const base = drawn(s);
    for (const [rid, aid, j, restDrawn, endDrawn] of [['rh_knee', 'rh_knee_extend', 'knee_ext_L', -Math.hypot(6, 10), 5], ['lh_knee', 'lh_knee_extend', 'knee_ext_R', -Math.hypot(6, 10), 5],
      ['lh_elbow', 'lh_r_elbow_extend', 'r_elbow_flex', Math.hypot(8, 12), 6]]) {
      const tag = `${aid}${reduced ? ' (reduced motion)' : ''}`;
      assert.ok(Math.abs(base[j] - restDrawn) < 1e-9, `${tag}: drawn at ${base[j].toFixed(2)} at rest`);
      const frames = run(A, A.stepGated(s, [press(rid, aid)], H).state, 150).map(drawn);
      const bend = frames.map(d => Math.abs(d[j]));
      // it goes the named way first and never past where it was drawn at rest
      assert.ok(bend.every(b => b <= Math.abs(restDrawn) + 1e-9), `${tag}: never drawn more bent than at rest`);
      const first = bend.findIndex(b => b < Math.abs(restDrawn) - 1e-6);
      assert.ok(first >= 0 && first < 3, `${tag}: it starts straightening at once`);
      // at the movement's end it is drawn with half its soft bend (before: 10 for the knee, 12 for the elbow), never straight
      assert.ok(Math.abs(Math.min(...bend) - endDrawn) < 0.05, `${tag}: drawn ${Math.min(...bend).toFixed(2)} degrees bent at its end (want ${endDrawn})`);
      assert.ok(Math.abs(restDrawn) - Math.min(...bend) > 5.5, `${tag}: drawn ${(Math.abs(restDrawn) - Math.min(...bend)).toFixed(2)} degrees straighter at its end than at rest`);
      // and back where it was drawn at rest, once the movement has returned
      assert.ok(Math.abs(frames[frames.length - 1][j] - restDrawn) < 0.05, `${tag}: back at ${frames[frames.length - 1][j].toFixed(2)}`);
      // the other soft joints keep their soft bend all along
      for (const k of SOFT_EXTENSION_JOINTS) if (k !== j) assert.ok(frames.every(d => Math.abs(d[k] - base[k]) < 1e-9), `${tag}: ${k} unchanged`);
    }
  }
});

test('a knee bend, and a straightening with no room, keep the soft bend', () => {
  const { A, s } = started();
  const bend = run(A, A.stepGated(s, [press('rh_knee', 'rh_knee_flex')], H).state, 90);
  assert.ok(bend.some(t => t.bodyPos.knee_ext_L < REST.knee_ext_L - 20), 'the knee bends');
  for (const t of bend) assert.equal(drawn(t).knee_ext_L, softExtensionAngles({ ...REST, ...t.bodyPos }).knee_ext_L);
  // a knee already straight has no room: it shows its light only (no kick, JOINT_LATCH) and stays drawn soft
  assert.ok(JOINT_LATCH.restEpsDeg > 0);
  assert.equal(softBendRelease([0, 0.4, 1], 0, 0), 0);
});

test('easeSoftRelease: a movement is drawn exactly; a movement cut short by the player\'s hold eases the bend back in about 0.1 s', () => {
  assert.equal(easeSoftRelease(0, 0.4, H), 0.4, 'a rise at once');
  assert.equal(easeSoftRelease(undefined, 0, H), 0);
  assert.ok(Math.abs(easeSoftRelease(1, 0, H) - (1 - EXTENSION_SOFT_BEND.releaseFallPerS * H)) < 1e-12, 'a fall at releaseFallPerS');
  assert.equal(easeSoftRelease(1, 0, 0), 1, 'paused: unchanged');
  // cut short (the activity's limbPose drops the movement's note): no frame changes the drawn knee by more than 2 degrees
  let r = 1, last = softExtensionAngles({ knee_ext_L: 0 }, EXTENSION_SOFT_BEND, { knee_ext_L: r }).knee_ext_L, frames = 0;
  while (r > 0) { r = easeSoftRelease(r, 0, H); const d = softExtensionAngles({ knee_ext_L: 0 }, EXTENSION_SOFT_BEND, { knee_ext_L: r }).knee_ext_L; assert.ok(Math.abs(d - last) <= 2, `a step of ${Math.abs(d - last).toFixed(2)}`); last = d; frames++; }
  assert.ok(frames <= 7, `${frames} frames`);
  // the movements' own way, contraction and return, at 60 frames a second: the eased release is the release itself
  for (const opts of [{}, { jointSpring: JOINT_LATCH.reducedMotion, armPoseTau: JOINT_LATCH.reducedArmPoseTau }]) {
    const { A, s } = started(opts);
    for (const [rid, aid, j] of [['rh_knee', 'rh_knee_extend', 'knee_ext_L'], ['lh_elbow', 'lh_r_elbow_extend', 'r_elbow_flex']]) {
      let e = 0;
      for (const st of run(A, A.stepGated(s, [press(rid, aid)], H).state, 150)) {
        const raw = softBendRelease(st.bodyJerk[j], st.bodyGoal[j], st.bodyPos[j]);
        e = easeSoftRelease(e, raw, H);
        assert.ok(Math.abs(e - raw) < 1e-9, `${aid}: eased ${e.toFixed(3)} against ${raw.toFixed(3)}`);
      }
    }
  }
});

test('the cards of "Straighten knee" and "Straighten right elbow" say they move the limb from the start', async () => {
  const { actionById } = await import('../scene/src/ns-bodymap.mjs');
  for (const id of ['rh_knee_extend', 'lh_knee_extend', 'lh_r_elbow_extend']) {
    const a = (actionById(id) || {}).action;
    assert.ok(a && a.note && a.plainNote, `${id}: has its notes`);
    for (const text of [a.note, a.plainNote]) {
      assert.doesNotMatch(text, /starts straight|already straight, so|without moving (your leg|the knee|the elbow);?/i, `${id}: no longer says it does not move from the start: ${text}`);
      assert.match(text, /a little bent/, `${id}: says the start is a little bent`);
      assert.match(text, /slightly bent at the end/, `${id}: says the picture keeps it slightly bent at the end`);
    }
  }
});

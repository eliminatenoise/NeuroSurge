// 16 December 2026 (no movement is permanent): the touch-free hip range of the leg posture (a 'danceRange' event,
// ns-app from ns-body hipRotationClearRange) moved both hips' turn to its edge while it was narrow, and the turn stayed
// there for good once the range opened again: with a leg carried out to the side while the trunk bent forward, its
// frames coming slowly, both hips ended 15 degrees from where they began and the carried leg's foot 27.6 mm from its
// place. The activity now gives the turn back as far as the range allows, until it is back, unless something else has
// set the turn in between (ns-actions clampDanceRange, danceKept).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createActivity } from '../scene/src/ns-actions.mjs';
import { BODY_POSTURES } from '../scene/src/ns-body.mjs';

const range = (lo, hi) => ({ type: 'danceRange', joints: { hip_rot_L: [lo, hi], hip_rot_R: [lo, hi] } });
const start = () => {
  const A = createActivity({ bodyRest: { ...BODY_POSTURES.open } });
  const s = A.step(A.state, [], 2.5);
  assert.equal(s.bodyGoal.hip_rot_L, -15);
  assert.equal(s.bodyGoal.hip_rot_R, -15);
  return { A, s };
};

test('a hip turn the touch-free range moved goes back once the range opens again', () => {
  let { A, s } = start();
  s = A.step(s, [range(0, 20)], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, 0, 'while the range is narrow the turn stands at its edge');
  assert.equal(s.bodyGoal.hip_rot_R, 0);
  s = A.step(s, [range(-8, 20)], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, -8, 'a range that opens part way gives the turn back part way');
  s = A.step(s, [range(-45, 30)], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, -15, 'the range open again: the turn is back where it was');
  assert.equal(s.bodyGoal.hip_rot_R, -15);
  s = A.step(s, [], 2.0);
  assert.ok(Math.abs(s.bodyPos.hip_rot_L + 15) < 0.05 && Math.abs(s.bodyPos.hip_rot_R + 15) < 0.05, `the hips are drawn back (${s.bodyPos.hip_rot_L}, ${s.bodyPos.hip_rot_R})`);
  assert.deepEqual(s.danceKept, {}, 'nothing is owed back any more');
});

test('a turn set by something else while the range was narrow is kept, and Reset body ends what is owed', () => {
  let { A, s } = start();
  s = A.step(s, [range(0, 20)], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, 0);
  // a place given to the hip's turn while the range is narrow (as a drag or the keys give it): that turn is the player's
  s = A.step(s, [{ type: 'limbPlace', joints: { hip_rot_L: 5 } }], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, 5);
  s = A.step(s, [range(-45, 30)], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, 5, 'the turn the player set stays; the earlier one is not given back over it');
  assert.equal(s.bodyGoal.hip_rot_R, -15, 'the other hip, which nothing else moved, is given back');
  // Reset body while a turn is owed back: the turn from before the reset is not given back afterwards, only the start's
  ({ A, s } = start());
  s = A.step(s, [{ type: 'limbPlace', joints: { hip_rot_L: 10, hip_rot_R: 10 } }], 0.02);
  s = A.step(s, [range(12, 30)], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, 12);
  assert.deepEqual(s.danceKept.hip_rot_L, { want: 10, last: 12 });
  s = A.step(s, [{ type: 'reset' }], 0.02);
  assert.equal(s.danceKept.hip_rot_L.want, -15, 'after Reset body the turn owed back is the start\'s, not the one from before it');
  s = A.step(s, [range(-45, 30)], 0.02);
  assert.equal(s.bodyGoal.hip_rot_L, -15);
  assert.deepEqual(s.danceKept, {});
});

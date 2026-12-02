/** 25 November 2026 (section 219, point 1: "Open right hand" and each right finger's "Straighten" read as bending). The
 * right hand's digit angles are turns from the BodyParts3D source pose, whose fingers are not straight
 * (ns-body FINGER_SOURCE_BEND, measured from the bones). Before, a full extension took the knuckle 30 degrees past the
 * source pose and left the middle joint as bent as the source pose (its extension share was 0): a claw. Now every joint
 * of every finger ends straight, never past, by the time the open (or the finger's "Straighten") is done, from the
 * start look's closing as from a level look; the bend is unchanged. Pure checks of the shares the pose uses. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_JOINT_SHARES, FINGER_SOURCE_BEND, digitJointDeg } from '../scene/src/ns-body.mjs';
import { regionById } from '../scene/src/ns-bodymap.mjs';

const FINGERS = ['index', 'middle', 'ring', 'little'], JOINTS = ['mcp', 'pip', 'dip'];
// the look's closing of the right hand at the start look (ns-app GRIP_FEET: r_grasp 12.9)
const START_GRASP = 12.9;

test('the right fingers end straight at all three joints, never past, when opened or straightened', () => {
  assert.deepEqual(Object.keys(FINGER_SOURCE_BEND), FINGERS);
  for (const f of FINGERS) for (const v of FINGER_SOURCE_BEND[f]) assert.ok(v > 0 && v < 30, `${f}: the source pose's bend ${v}`);
  const ext = { open: regionById('lh_hand').actions.find(a => a.id === 'lh_r_open') };
  for (const f of FINGERS) ext[f] = regionById(`lh_${f}`).actions.find(a => a.id === `lh_r_${f}_extend`);
  for (const [name, a] of Object.entries(ext)) for (const f of FINGERS) {
    const id = `r_${f}_flex`;
    if (!(id in a.joints)) continue;
    for (const grasp of [START_GRASP, 0]) {
      const net = grasp + a.joints[id];
      JOINTS.forEach((k, i) => {
        const drawn = FINGER_SOURCE_BEND[f][i] + digitJointDeg(net, BODY_JOINT_SHARES.finger[f][k]);
        assert.ok(drawn >= 0 && drawn <= 3, `${name}: ${f} ${k} drawn ${drawn.toFixed(1)} degrees from straight (net ${net})`);
      });
    }
  }
  // at net -15 already (so a look a little higher or lower ends the same)
  for (const f of FINGERS) JOINTS.forEach((k, i) => assert.ok(Math.abs(FINGER_SOURCE_BEND[f][i] + digitJointDeg(-15, BODY_JOINT_SHARES.finger[f][k])) < 1e-9, `${f} ${k} at -15`));
});

test('the right fingers\' bend is unchanged: MCP 90, PIP 104, DIP 85 at full flexion; the rest pose untouched', () => {
  for (const f of FINGERS) {
    const s = BODY_JOINT_SHARES.finger[f];
    assert.equal(digitJointDeg(90, s.mcp), 90);
    assert.ok(Math.abs(digitJointDeg(90, s.pip) - 104.4) < 1e-9);
    assert.equal(digitJointDeg(90, s.dip), 85);
    for (const k of JOINTS) assert.equal(digitJointDeg(0, s[k]), 0, `${f} ${k}: no net angle, the source pose`);
    // partway the joints straighten together, never past straight
    for (const net of [-1, -5, -10, -14]) JOINTS.forEach((k, i) => { const d = FINGER_SOURCE_BEND[f][i] + digitJointDeg(net, s[k]); assert.ok(d >= 0 && d < FINGER_SOURCE_BEND[f][i], `${f} ${k} at ${net}: ${d}`); });
  }
  // the thumb's flexion and its stops are unchanged (IP to 20 past the source pose, the adult norm; MCP 10)
  const T = BODY_JOINT_SHARES.thumb;
  assert.deepEqual([T.ip[0], T.ip[2], T.ip[3], T.mcp[0], T.mcp[2], T.mcp[3]], [0.9, -20, 80, 0.56, -10, 50]);
  assert.deepEqual([...T.cmc], [0.35, 0.5, -15, 40]);
});

test('"Extend right thumb" ends at the thumb\'s own extension stops from the start look and from a level look', () => {
  // a check of the hand fix: the start look's closing took 13 of the thumb's 20 degrees, so the tip moved 6.2 px from
  // the eye and 3.6 on the mirror body
  const T = BODY_JOINT_SHARES.thumb, a = regionById('lh_thumb').actions.find(x => x.id === 'lh_r_thumb_extend');
  for (const grasp of [START_GRASP, 0]) {
    const net = grasp + a.joints.r_thumb_flex;
    assert.ok(Math.abs(digitJointDeg(net, T.ip) - -20) < 1e-9, `IP at net ${net}`);
    assert.ok(Math.abs(digitJointDeg(net, T.mcp) - -10) < 1e-9, `MCP at net ${net}`);
  }
  // from the start look's rest the IP turns 31.6 degrees and the MCP 17.2 (were 18.7 and 9.3)
  assert.ok(digitJointDeg(START_GRASP, T.ip) - digitJointDeg(START_GRASP + a.joints.r_thumb_flex, T.ip) > 31);
  assert.ok(digitJointDeg(START_GRASP, T.mcp) - digitJointDeg(START_GRASP + a.joints.r_thumb_flex, T.mcp) > 17);
  // partway it moves on its way, never jumping: each degree of net moves the IP at most 20/7 degrees
  for (let n = 0; n >= -7; n -= 0.5) assert.ok(digitJointDeg(n, T.ip) - digitJointDeg(n - 0.5, T.ip) <= 0.5 * 20 / 7 + 1e-9);
});

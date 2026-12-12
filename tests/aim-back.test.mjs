/** A limb the look has aimed goes back once another limb is chosen (2 December 2026, ns-limb-pace AIM_BACK; a play-through
 * of Body update 82: the left hip aimed to 110 degrees by a look up stayed there after another limb was chosen, with no
 * cue, until Reset body; the left hand lifted about 1 m stayed above the head; an arm the aimed leg had pushed stayed off
 * its place). Pure checks of the AIM_BACK rules, a way back stepped on the game's own activity (ns-actions) as ns-app
 * stepPushBack steps it, and checks that the game wires the rules where it runs them (as tests/cam70.test.mjs reads the
 * source). They establish what this display rule computes; nothing here says anything about a real limb. The page itself
 * is checked by tests/browser-aim-back.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const { createActivity } = await import(path.join(repo, 'scene/src/ns-actions.mjs'));
const B = await import(path.join(repo, 'scene/src/ns-body.mjs'));
const H = 1 / 60, REST = B.bodyPostureAngles(B.DEFAULT_BODY_POSTURE), LIM = B.bodyPostureLimits(B.DEFAULT_BODY_POSTURE);

test('AIM_BACK: the home is the place before the FIRST aim, and is kept when the aim is taken up again', () => {
  assert.equal(P.AIM_BACK.on, true);
  assert.equal(P.AIM_BACK.pushes, true);
  assert.ok(Object.isFrozen(P.AIM_BACK));
  const home = P.aimHomeTake(null, { hip_flex_L: 0 });
  assert.deepEqual(home, { places: { hip_flex_L: 0 } });
  // (the aim taken up again after the outside view or an area key starts from the raised leg: its home stays 0)
  assert.equal(P.aimHomeTake(home, { hip_flex_L: 110 }), home);
  assert.deepEqual(P.aimHomeTake(null, { x: -264, y: -445, z: -409 }), { places: { x: -264, y: -445, z: -409 } }, 'the left hand, in mm');
  assert.equal(P.aimHomeTake(null, { hip_flex_L: NaN }), null, 'nothing known: no home');
  assert.equal(P.aimHomeTake(null, null), null);
});

test('AIM_BACK: at home within a thousandth of a degree for a joint, a twentieth of a millimetre for the hand', () => {
  const leg = { places: { hip_flex_L: 0 } }, hand = { places: { x: 0, y: 0, z: 0 } };
  assert.equal(P.aimAtHome(leg, { hip_flex_L: 0.0005 }), true);
  assert.equal(P.aimAtHome(leg, { hip_flex_L: 0.5 }), false);
  assert.equal(P.aimAtHome(leg, { hip_flex_L: 110, knee_ext_L: 30 }), false, 'only the aimed joint counts');
  assert.equal(P.aimAtHome(hand, { x: 0.04, y: 0, z: 0 }, true), true);
  assert.equal(P.aimAtHome(hand, { x: 0, y: 1038, z: 0 }, true), false);
  assert.equal(P.aimAtHome(null, {}), true, 'no home: nothing to go back to');
});

test('AIM_BACK: what a frame does with a home', () => {
  const A = o => P.aimHomeAction(o);
  // the keys or a drag place the limb: that place stays, the home is forgotten (chosen or not)
  assert.equal(A({ placed: true, chosen: true }), 'drop');
  assert.equal(A({ placed: true, running: true }), 'drop');
  // while the limb is chosen the look's aim is the player's: kept
  assert.equal(A({ chosen: true }), 'keep');
  assert.equal(A({ chosen: true, atHome: true }), 'keep', 'chosen and home: the look may aim it again from here');
  // another limb chosen: start the way back; while it runs, keep; once home, forget
  assert.equal(A({}), 'start');
  assert.equal(A({ running: true }), 'keep');
  assert.equal(A({ atHome: true }), 'drop');
  // a Space hold, the room keeping the hand, another way back on the limb: wait, then start
  assert.equal(A({ wait: true }), 'keep');
  assert.equal(A({ wait: true, atHome: true }), 'drop');
  assert.equal(A(), 'start');
});

test('AIM_BACK: the way back is a push-back record from the place now to the home, marked aim, at rest', () => {
  const home = { places: { hip_flex_L: 0 } };
  const rec = P.aimBackRecord(null, home, { hip_flex_L: 110, knee_ext_L: 6 });
  assert.equal(rec.aim, true);
  assert.deepEqual(rec.to, { hip_flex_L: 0 });
  assert.deepEqual(rec.from, { hip_flex_L: 110 });
  assert.equal(rec.away0, 0, 'no movement to go back with: it goes at the rest pace');
  assert.equal('by' in rec, false, 'nothing pushed it: no other limb holds its way back');
  assert.equal(P.aimBackRecord(null, home, { hip_flex_L: 0 }), null, 'home already: none');
  // a record already on the limb keeps the places it goes back to
  const pushed = P.pushBackAfter(null, { hip_flex_L: -3 }, { hip_flex_L: 4 }, 20);
  assert.equal(P.aimBackRecord(pushed, home, { hip_flex_L: 110 }).to.hip_flex_L, -3);
  // the hand
  const hr = P.aimBackRecord(null, { places: { x: -264, y: -445, z: -409 } }, { x: -299, y: 560, z: -256 }, true);
  assert.deepEqual(hr.to, { x: -264, y: -445, z: -409 });
});

test('AIM_BACK pushes: the way back of a limb pushed by an aimed limb waits while the aim still holds that limb up', () => {
  const rec = { ...P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 0, 'rightLeg'), aimBy: true };
  const home = { places: { hip_flex_R: 0 } };
  assert.equal(P.aimPushWaits(rec, 'rightLeg', home, { hip_flex_R: 110 }), true, 'the leg chosen and held up: wait');
  assert.equal(P.aimPushWaits(rec, 'rightLeg', home, { hip_flex_R: 0 }), false, 'the look has lowered the leg home: go');
  assert.equal(P.aimPushWaits(rec, 'leftArm', home, { hip_flex_R: 110 }), false, 'another limb chosen: the leg goes back, the arm with it');
  assert.equal(P.aimPushWaits(rec, 'rightLeg', null, { hip_flex_R: 110 }), false, 'the keys placed the leg (its home forgotten): go');
  assert.equal(P.aimPushWaits({ ...rec, aimBy: undefined }, 'rightLeg', home, { hip_flex_R: 110 }), false, 'a push by a movement from the brain goes with that movement');
});

test('AIM_BACK pushes: such a way back waits on the aim that pushed it only, not on a home taken since', () => {
  // (5 December 2026: once the keys had placed the aimed leg (D), a look down to lower it took a new home, the leg's
  // place from the keys, and the right arm the first aim had pushed waited for the leg to go back up there: it stayed
  // 703 mm off its start with the leg down and clear of it)
  const rec = { ...P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 0, 'rightLeg'), aimBy: true, aimN: 1 };
  const first = { places: { hip_flex_R: 0 }, n: 1 }, later = { places: { hip_flex_R: 110 }, n: 2 };
  assert.equal(P.aimPushWaits(rec, 'rightLeg', first, { hip_flex_R: 110 }), true, 'the aim that pushed it holds the leg up: wait');
  assert.equal(P.aimPushWaits(rec, 'rightLeg', later, { hip_flex_R: 0 }), false, 'a later aim has lowered the leg from where the keys put it: go');
  assert.equal(P.aimPushWaits({ ...rec, aimN: 2 }, 'rightLeg', later, { hip_flex_R: 0 }), true, 'pushed again by the later aim: wait on that one');
  const { aimN, ...old } = rec;
  assert.equal(aimN, 1);
  assert.equal(P.aimPushWaits(old, 'rightLeg', later, { hip_flex_R: 0 }), true, 'a record with no number waits on any home, as before');
  // a home keeps its number when a carry adds places to it
  assert.equal(P.aimHomeWiden(first, { hip_abd_R: 4 }).n, 1);
  // the game numbers a home taken anew, and a push by an aimed limb keeps the number of its aim
  assert.match(fnBody('aimHomeKeep('), /const was = aimHome\.get\(limb\) \|\| null, home = NsPace\.aimHomeWiden\(was, places\);\s*if \(home\) aimHome\.set\(limb, was \? home : \{ \.\.\.home, n: \+\+aimHomeN \}\);/);
  assert.equal((fnBody('stepLimbPush(').match(/\.\.\.\(aimBy \? \{ aimBy: true, aimN: aimHome\.get\(mover\)\.n \} : \{\}\)/g) || []).length, 2, 'the arm\'s and the hand\'s records');
});

test('PUSH_BACK aimKept, restPushEndsBack: a push at rest ends the way back of a push by a movement, not of one by an aimed limb', () => {
  // (5 December 2026: a slow lift of the right leg by the view carried the right arm up with the thigh; D, which swings
  // the leg out against the arm, ended the arm's way back, and the arm stayed about 696 mm off its start until Reset body)
  // (9 December 2026, PUSH_BACK keyBack: a push at rest has a way back of its own, and ends none; what follows is the
  // rule with keyBack off, and tests/push-back-keys.test.mjs the rule with it)
  assert.equal(P.PUSH_BACK.aimKept, true);
  assert.equal(P.PUSH_BACK.restPushEnds, true);
  const byMove = P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 5, 'rightLeg');
  const byAim = { ...byMove, aimBy: true };
  const O = { ...P.PUSH_BACK, keyBack: false };
  assert.equal(P.restPushEndsBack(byMove), false, 'keyBack: a push at rest ends no way back');
  assert.equal(P.restPushEndsBack(byMove, O), true, 'pushed by "Lift right thigh": a push at rest ends its way back, as before');
  assert.equal(P.restPushEndsBack(byAim, O), false, 'pushed by the leg the look aimed: its way back goes on');
  assert.equal(P.restPushEndsBack(byAim, { ...O, aimKept: false }), true, 'aimKept off: it ends too, as before');
  for (const r of [byMove, byAim]) assert.equal(P.restPushEndsBack(r, { ...O, restPushEnds: false }), false, 'restPushEnds off: none ends');
  assert.equal(P.restPushEndsBack(P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 5)), false, 'pushed by the trunk: no way back of that kind');
  assert.equal(P.restPushEndsBack(P.aimBackRecord(null, { places: { hip_flex_R: 0 } }, { hip_flex_R: 110 })), false, 'the look\'s own aim going home');
  assert.equal(P.restPushEndsBack(null), false);
  // the hand's record is made the same way, its places in mm
  assert.equal(P.restPushEndsBack({ ...P.pushBackAfter(null, { x: 1, y: 2, z: 3 }, { x: 1, y: 2, z: 3 }, 0, 'leftLeg'), aimBy: true }), false);
});

test('AIM_BACK on the activity: the left hip aimed to 110 degrees glides home unlit in about 1.2 s, to exactly its place', () => {
  const A = createActivity({ bodyRest: REST, bodyJointLimits: LIM });
  let s = A.step(A.state, [], 2.5); s = A.step(s, [{ type: 'gaze', kind: 'empty', at: 0 }], H);
  const start = s.bodyGoal.hip_flex_L;
  const home = P.aimHomeTake(null, { hip_flex_L: start });
  // the look's aim, a place (limbPlace) as ns-app updateJointAim sets it
  s = A.step(s, [{ type: 'limbPlace', joints: { hip_flex_L: 110 } }], 0);
  for (let f = 0; f < 90; f++) s = A.step(s, [], H);
  assert.equal(s.bodyGoal.hip_flex_L, 110);
  // another limb chosen: the way back, stepped as stepPushBack steps a record with no `by` (the trunk at rest)
  let rec = P.aimBackRecord(null, home, s.bodyGoal), end = null, prev = 110;
  for (let f = 0; f < 240 && rec; f++) {
    const b = P.pushBackStep(rec, { place: s.bodyGoal, away: 0, atRest: true, dt: H });
    if (Object.keys(b.joints).length) s = A.step(s, [{ type: 'limbPlace', joints: b.joints }], 0);
    s = A.step(s, [], H);
    assert.ok(s.bodyGoal.hip_flex_L <= prev + 1e-9, `frame ${f}: only ever down`);
    prev = s.bodyGoal.hip_flex_L;
    rec = b.done ? null : b.rec;
    if (!rec) end = f;
  }
  assert.ok(end !== null && end >= 70 && end <= 76, `home after ${end} frames at 60 a second (110 degrees at PUSH_BACK restDegS, ${P.PUSH_BACK.restDegS} a second)`);
  assert.equal(s.bodyGoal.hip_flex_L, start);
  assert.equal(P.aimAtHome(home, s.bodyGoal), true);
});

// (these read the game's own source, as tests/cam70.test.mjs does: the rule must be wired where the game runs it)
const appSrc = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
const fnBody = name => {
  const i = appSrc.indexOf(`function ${name}`); assert.ok(i >= 0, `function ${name} in ns-app`);
  const ls = appSrc.lastIndexOf('\n', i) + 1, ind = appSrc.slice(ls, i).match(/^\s*/)[0];
  const j = appSrc.indexOf(`\n${ind}function `, i + 10);
  return appSrc.slice(i, j > i ? j : i + 20000);
};

test('the joint aim keeps the home of the limb it aims, and the frame sends a limb no longer chosen home before the aim', () => {
  const aim = fnBody('updateJointAim(');
  assert.match(aim, /const goal = simState\.activity\.bodyGoal, before = \{\};\s*for \(const id of Object\.keys\(joints\)\) before\[id\] = goal\[id\];\s*if \(!holdTrunkAtRest\(\)\) \{[^\n]*NsGrasp\.LIMB_CHAIN\[limb\][^\n]*\}\s*aimHomeKeep\(limb, before\);/, 'a leg or the right arm: the places of the joints the aim moves, before it first moved them (during a trunk movement every joint of the limb)');
  // (during a trunk movement those of the last frame the trunk was at rest: aimHomeKeep, as for the carry)
  assert.match(aim, /aimHomeKeep\(limb, \{ x: rel\[0\] \* 1000, y: rel\[1\] \* 1000, z: rel\[2\] \* 1000 \}\);/, 'the left hand: its place beside the shoulder in mm');
  assert.doesNotMatch(aim, /NsPace\.aimHome(Take|Widen)\(/, 'no home is kept past aimHomeKeep');
  assert.match(aim, /if \(limbPush\.back\.get\(limb\)\?\.aim\) limbPush\.back\.delete\(limb\);/, 'the look aiming it again ends an earlier way back');
  assert.match(aim, /NsPace\.AIM_BACK\.on && !aimHome\.has\(limb\)/, 'the left hand: taken once');
  const step = fnBody('aimHomeStep(');
  assert.match(step, /NsPace\.aimHomeAction\(/);
  assert.match(step, /limbPush\.handBack = rec;/);
  assert.match(step, /limbPush\.back\.set\(limb, rec\);/);
  assert.doesNotMatch(step, /setLook|cs = /, 'the look is never changed');
  const call = appSrc.indexOf('if (live) aimHomeStep(controlsApi.axes(cs));'), aimCall = appSrc.indexOf('const aimInput = live && updateJointAim(controlsApi.axes(cs));');
  assert.ok(call > 0 && call < aimCall, 'once a frame, before the joint aim');
  assert.match(fnBody('resetBody() {'), /aimHome\.clear\(\);/, 'Reset body forgets every home');
  const rescue = appSrc.slice(appSrc.indexOf('const rescueAfterLongSkip'), appSrc.indexOf('const rescueAfterLongSkip') + 1500);
  assert.match(rescue, /aimHome\.clear\(\);/, 'so does the display rescue');
});

test('pushes by an aimed limb are recorded and wait; a hand pushed this frame keeps its record until the push lands', () => {
  const push = fnBody('stepLimbPush(');
  assert.match(push, /const aimBy = trunkRest && !moverMove && NsPace\.AIM_BACK\.on && NsPace\.AIM_BACK\.pushes && aimHome\.has\(mover\);/);
  assert.match(push, /\(!trunkRest \|\| moverMove \|\| aimBy \|\| keyBack\) && !aimBack/); // (keyBack: tests/push-back-keys.test.mjs)
  // (5 December 2026, PUSH_BACK aimKept: nor does a push at rest end the way back of a push by an aimed limb)
  assert.match(push, /if \(gave && trunkRest && !moverMove && !aimBy && P\.back\.has\(other\) && NsPace\.restPushEndsBack\(P\.back\.get\(other\)\)\) P\.back\.delete\(other\);/, 'an aimed limb\'s push does not end a way back');
  assert.match(push, /else if \(P\.handBack && !aimBack && trunkRest && !moverMove && !aimBy && NsPace\.restPushEndsBack\(P\.handBack\)\) P\.handBack = null;/, 'the hand\'s neither');
  assert.doesNotMatch(push, /NsPace\.PUSH_BACK\.restPushEnds\b/, 'a push at rest ends a way back only through restPushEndsBack');
  assert.match(fnBody('stepPushBack('), /if \(aimPushWaits\(rec\)\) continue;/);
  const hand = fnBody('stepHandBack(');
  assert.match(hand, /if \(aimPushWaits\(rec\)\) return;/);
  assert.match(hand, /P\.handBack = b\.done && !P\.handMove \? null : b\.rec;/);
});

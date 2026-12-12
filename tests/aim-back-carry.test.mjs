/** A limb the look's turn to the side has carried goes back once another limb is chosen (2 December 2026, ns-limb-pace
 * AIM_BACK carry and waitS; a check of the first version of AIM_BACK: a 150 px turn to the side with the left leg chosen
 * left the hip 37 degrees out and the right leg it had pushed 6 degrees off for good; the right arm 88 and 61 degrees
 * off at the shoulder; the left hand 801 mm from its place), also when the look was turned while the trunk moved (a
 * check then: the leg 19 to 37 degrees off for good, the right arm 25, the left hand 271 mm). Pure checks of the
 * rules, a way back of all three joints
 * stepped on the game's own activity (ns-actions) as ns-app stepPushBack steps it, the wait that cannot last for good,
 * and checks that the game wires the rules where it runs them (as tests/aim-back.test.mjs reads the source). They
 * establish what this display rule computes; nothing here says anything about a real limb. The page itself is checked
 * by tests/browser-aim-back.mjs. */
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
const LEG = ['hip_flex_L', 'hip_abd_L', 'knee_ext_L'];

test('AIM_BACK carry: the places before the first carry join the home; a place already kept stays', () => {
  assert.equal(P.AIM_BACK.carry, true);
  assert.equal(typeof P.aimHomeWiden, 'function');
  // nothing kept yet: all the places the carry sets
  const first = P.aimHomeWiden(null, { hip_flex_L: 0, hip_abd_L: 0, knee_ext_L: 0 });
  assert.deepEqual(first, { places: { hip_flex_L: 0, hip_abd_L: 0, knee_ext_L: 0 } });
  // the next frame of the same carry starts from carried places: none of them replaces the first
  assert.equal(P.aimHomeWiden(first, { hip_flex_L: 0.4, hip_abd_L: -3.1, knee_ext_L: 0 }), first, 'the same home: nothing added');
  // the look's up and down had aimed the hip from 0 (one joint kept); the carry then adds the other two only
  const aimed = P.aimHomeTake(null, { hip_flex_L: 0 });
  const wide = P.aimHomeWiden(aimed, { hip_flex_L: 110, hip_abd_L: 2, knee_ext_L: 5 });
  assert.deepEqual(wide.places, { hip_flex_L: 0, hip_abd_L: 2, knee_ext_L: 5 });
  assert.deepEqual(aimed.places, { hip_flex_L: 0 }, 'the home given is not changed');
  // the left hand, in mm beside the shoulder
  assert.deepEqual(P.aimHomeWiden(null, { x: -264, y: -445, z: -409 }), { places: { x: -264, y: -445, z: -409 } });
  assert.equal(P.aimHomeWiden(null, { hip_flex_L: NaN }), null, 'nothing known: no home');
  assert.equal(P.aimHomeWiden(null, null), null);
});

test('AIM_BACK carry on the activity: a leg carried 37 degrees to the side goes home in all three joints, in under a second', () => {
  const A = createActivity({ bodyRest: REST, bodyJointLimits: LIM });
  let s = A.step(A.state, [], 2.5); s = A.step(s, [{ type: 'gaze', kind: 'empty', at: 0 }], H);
  const start = Object.fromEntries(LEG.map(id => [id, s.bodyGoal[id]]));
  // the look's turn to the side: the view's hold sets all three joints, frame by frame (limbPose, as applyLimbJoints does)
  let home = null;
  const carried = { hip_flex_L: start.hip_flex_L + 3.55, hip_abd_L: start.hip_abd_L - 37, knee_ext_L: start.knee_ext_L + 1 };
  for (let f = 1; f <= 20; f++) {
    home = P.aimHomeWiden(home, Object.fromEntries(LEG.map(id => [id, s.bodyGoal[id]])));
    s = A.step(s, [{ type: 'limbPose', joints: Object.fromEntries(LEG.map(id => [id, start[id] + (carried[id] - start[id]) * f / 20])) }], 0);
    s = A.step(s, [], H);
  }
  assert.deepEqual(home.places, start, 'the home is where the leg was before the first frame of the carry');
  for (const id of LEG) assert.ok(Math.abs(s.bodyGoal[id] - carried[id]) < 1e-6, `${id} carried`);
  assert.equal(P.aimAtHome(home, s.bodyGoal), false);
  // another limb chosen: the way back, stepped as stepPushBack steps a record (the trunk at rest)
  let rec = P.aimBackRecord(null, home, s.bodyGoal), end = null;
  assert.deepEqual(Object.keys(rec.to).sort(), LEG.slice().sort(), 'all three joints go back');
  for (let f = 0; f < 240 && rec; f++) {
    const b = P.pushBackStep(rec, { place: s.bodyGoal, away: 0, atRest: true, dt: H });
    if (Object.keys(b.joints).length) s = A.step(s, [{ type: 'limbPlace', joints: b.joints }], 0);
    s = A.step(s, [], H);
    rec = b.done ? null : b.rec;
    if (!rec) end = f;
  }
  assert.ok(end !== null && end >= 23 && end <= 27, `home after ${end} frames at 60 a second (37 degrees at PUSH_BACK restDegS, ${P.PUSH_BACK.restDegS} a second)`);
  for (const id of LEG) assert.equal(s.bodyGoal[id], start[id], `${id} exactly home`);
  assert.equal(P.aimAtHome(home, s.bodyGoal), true);
});

test('AIM_BACK carry during a trunk movement: the home is the place of the last frame the trunk was at rest', () => {
  assert.equal(typeof P.aimCarryPlaces, 'function');
  const rest = { hip_flex_L: 0, hip_abd_L: 7, knee_ext_L: -6, hip_flex_R: 0, r_elbow_flex: 8 };
  // the trunk at rest: the places before this frame's carry, as they are
  const before = { hip_flex_L: 0.5, hip_abd_L: 3, knee_ext_L: -6 };
  assert.equal(P.aimCarryPlaces({ trunkAtRest: true, before, rest }), before);
  assert.equal(P.aimCarryPlaces({ before }), before, 'the trunk counts as at rest unless told');
  // the trunk moving: the hold has shifted the places already; those of the last frame at rest are taken, by the same names
  const shifted = { hip_flex_L: -1.4, hip_abd_L: 5.9, knee_ext_L: -3.8 };
  const taken = P.aimCarryPlaces({ trunkAtRest: false, before: shifted, rest });
  assert.deepEqual(taken, { hip_flex_L: 0, hip_abd_L: 7, knee_ext_L: -6 }, 'only what the carry sets, at its place with the trunk at rest');
  assert.deepEqual(P.aimHomeWiden(null, taken).places, { hip_flex_L: 0, hip_abd_L: 7, knee_ext_L: -6 });
  // a place the look's up and down had kept before stays the first one
  assert.deepEqual(P.aimHomeWiden({ places: { hip_flex_L: 20 } }, taken).places, { hip_flex_L: 20, hip_abd_L: 7, knee_ext_L: -6 });
  // the left hand, in mm beside the shoulder
  assert.deepEqual(P.aimCarryPlaces({ trunkAtRest: false, before: { x: -273, y: -230, z: -429 }, rest: { x: -264, y: -445, z: -409 } }), { x: -264, y: -445, z: -409 });
  // the player placed this limb with the keys or a drag since the trunk left rest: that place stays, no home from before it
  assert.equal(P.aimCarryPlaces({ trunkAtRest: false, before: shifted, rest, placed: true }), null);
  // nothing known from a frame at rest, or one place missing: nothing to add (never a home made of shifted places)
  assert.equal(P.aimCarryPlaces({ trunkAtRest: false, before: shifted, rest: null }), null);
  assert.equal(P.aimCarryPlaces({ trunkAtRest: false, before: shifted, rest: { hip_flex_L: 0, hip_abd_L: 7 } }), null);
  assert.equal(P.aimCarryPlaces({ trunkAtRest: false, before: null, rest }), null);
  assert.equal(P.aimCarryPlaces(), null);
  assert.deepEqual(rest, { hip_flex_L: 0, hip_abd_L: 7, knee_ext_L: -6, hip_flex_R: 0, r_elbow_flex: 8 }, 'what is given is not changed');
});

test('AIM_BACK carry on the activity: a leg carried while the trunk moves goes back to where it stood before the trunk moved', () => {
  const A = createActivity({ bodyRest: REST, bodyJointLimits: LIM });
  let s = A.step(A.state, [], 2.5); s = A.step(s, [{ type: 'gaze', kind: 'empty', at: 0 }], H);
  const start = Object.fromEntries(LEG.map(id => [id, s.bodyGoal[id]]));
  const pose = (g, d) => Object.fromEntries(LEG.map(id => [id, g[id] + (d[id] || 0)]));
  // 40 frames of a trunk movement. The hold shifts the leg's joints to keep it in the room, out and back again
  // (shift), and from frame 6 the look's turn carries the leg as well (carry), all in the same places.
  const out = f => 1 - Math.abs(f - 20) / 20, shift = f => ({ hip_flex_L: -3.4 * out(f), knee_ext_L: 6 * out(f) });
  const carry = f => ({ hip_abd_L: -37 * Math.min(1, Math.max(0, f - 5) / 20), hip_flex_L: 3.55 * Math.min(1, Math.max(0, f - 5) / 20) });
  const sum = (a, b) => Object.fromEntries(LEG.map(id => [id, (a[id] || 0) + (b[id] || 0)]));
  const restPlaces = s.bodyGoal; // (the places at the last frame the trunk was at rest)
  let home = null, late = null;
  for (let f = 1; f <= 40; f++) {
    const before = Object.fromEntries(LEG.map(id => [id, s.bodyGoal[id]])), atRest = f === 40;
    if (f >= 6 && f <= 25) {
      const places = P.aimCarryPlaces({ trunkAtRest: false, before, rest: restPlaces });
      if (places) home = P.aimHomeWiden(home, places);
    }
    s = A.step(s, [{ type: 'limbPose', joints: pose(start, sum(shift(f), carry(f))) }], 0);
    s = A.step(s, [], H);
    // (a home taken only once the trunk is at rest again: the place the carry has made by then)
    if (atRest) late = P.aimHomeWiden(null, Object.fromEntries(LEG.map(id => [id, s.bodyGoal[id]])));
  }
  assert.deepEqual(home.places, start, 'the home is where the leg stood with the trunk at rest, not a shifted place');
  assert.ok(Math.abs(s.bodyGoal.hip_abd_L - (start.hip_abd_L - 37)) < 1e-6, 'the leg is carried 37 degrees out, the trunk at rest again');
  assert.equal(P.aimAtHome(late, s.bodyGoal), true, 'with the late home the leg counted as home where the look left it: it never went back');
  assert.equal(P.aimAtHome(home, s.bodyGoal), false);
  // another limb chosen: the way back, stepped as stepPushBack steps a record (the trunk at rest)
  let rec = P.aimBackRecord(null, home, s.bodyGoal), end = null;
  for (let f = 0; f < 240 && rec; f++) {
    const b = P.pushBackStep(rec, { place: s.bodyGoal, away: 0, atRest: true, dt: H });
    if (Object.keys(b.joints).length) s = A.step(s, [{ type: 'limbPlace', joints: b.joints }], 0);
    s = A.step(s, [], H);
    rec = b.done ? null : b.rec;
    if (!rec) end = f;
  }
  assert.ok(end !== null && end <= 30, `home after ${end} frames at 60 a second`);
  for (const id of LEG) assert.equal(s.bodyGoal[id], start[id], `${id} exactly where it stood before the trunk moved`);
});

test('the way back of a limb the look aimed or carried is tested for room, like a limb pushed by another limb', () => {
  const aim = P.aimBackRecord(null, { places: { hip_abd_L: 0 } }, { hip_abd_L: -37 });
  assert.equal('by' in aim, false);
  assert.equal(P.pushBackRoomChecked(aim), true, 'the aimed limb itself (before: untested, it came home through a limb in its way)');
  assert.equal(P.pushBackRoomChecked(P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 0, 'leftLeg')), true, 'pushed by a limb: as before');
  assert.equal(P.pushBackRoomChecked(P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 20)), false, 'pushed by the trunk: goes back with the trunk, untested, as before');
  assert.equal(P.pushBackRoomChecked({ ...aim, pass: true }), false, 'one that has stood too long goes on untested');
  assert.equal(P.pushBackRoomChecked(aim, { ...P.PUSH_BACK, moveClear: false }), false);
  assert.equal(P.pushBackRoomChecked(null), false);
});

test('AIM_BACK waitS: a way back that can take no step waits half a second at most, then goes on to its home', () => {
  assert.equal(P.AIM_BACK.waitS, 0.5);
  assert.deepEqual(P.aimBackWait(undefined, H, false), { waitedS: 0, pass: false }, 'a step taken: no wait');
  assert.deepEqual(P.aimBackWait(0.3, H, false), { waitedS: 0, pass: false }, 'a step taken ends the count');
  const w = P.aimBackWait(0.2, H, true);
  assert.ok(Math.abs(w.waitedS - (0.2 + H)) < 1e-12 && w.pass === false);
  assert.equal(P.aimBackWait(0.49, H, true).pass, true);
  assert.equal(P.aimBackWait(0, 5, true).waitedS, 0.1, 'one long frame counts as a tenth of a second');
  assert.equal(P.aimBackWait(NaN, H, true).waitedS, H);
  // The measured case: the left hand, carried beyond the right arm it pushed, has no room for any step home, and the
  // arm waits for the hand. Stepped as ns-app backRoomStep steps it: no step while it waits, then every step whole.
  const home = { places: { x: -264, y: -445, z: -409 } };
  let place = { x: 477, y: -155, z: -477 }, rec = P.aimBackRecord(null, home, place, true), waited = 0, firstMove = null, end = null;
  for (let f = 0; f < 600 && rec; f++) {
    let b = P.pushBackStep(rec, { place, away: 0, atRest: true, dt: H }, { ...P.PUSH_BACK, restDegS: P.PUSH_BACK.handRestMmS });
    if (P.pushBackRoomChecked(rec)) {
      const wait = P.aimBackWait(waited, H, true); // (the room test gives share 0 every frame: nothing else moves)
      waited = wait.waitedS;
      b = wait.pass ? { ...b, rec: { ...b.rec, pass: true } } : P.pushBackCut(b, place, 0);
    }
    if (Object.keys(b.joints).length) { if (firstMove === null) firstMove = f; place = { ...place, ...b.joints }; }
    rec = b.done ? null : b.rec;
    if (!rec) end = f;
  }
  assert.ok(firstMove >= 28 && firstMove <= 31, `the first step after ${firstMove} frames (half a second at 60 a second)`);
  assert.ok(end !== null && end <= firstMove + 152, `home after ${end} frames (741 mm at ${P.PUSH_BACK.handRestMmS} mm a second)`);
  assert.deepEqual(place, home.places, 'exactly home');
  // with no end to the wait (as before), it never moves
  let stuck = { x: 477, y: -155, z: -477 }, r2 = P.aimBackRecord(null, home, stuck, true);
  for (let f = 0; f < 600; f++) { const b = P.pushBackCut(P.pushBackStep(r2, { place: stuck, away: 0, atRest: true, dt: H }, { ...P.PUSH_BACK, restDegS: P.PUSH_BACK.handRestMmS }), stuck, 0); stuck = { ...stuck, ...b.joints }; r2 = b.rec; }
  assert.deepEqual(stuck, { x: 477, y: -155, z: -477 });
});

// (these read the game's own source: the rule must be wired where the game runs it)
const appSrc = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
const fnBody = name => {
  const i = appSrc.indexOf(`function ${name}`); assert.ok(i >= 0, `function ${name} in ns-app`);
  const ls = appSrc.lastIndexOf('\n', i) + 1, ind = appSrc.slice(ls, i).match(/^\s*/)[0];
  const j = appSrc.indexOf(`\n${ind}function `, i + 10);
  return appSrc.slice(i, j > i ? j : i + 20000);
};

test('the view\'s hold keeps the home of the limb the look\'s turn carries, from the places before that frame\'s carry', () => {
  const take = fnBody('aimCarryHome('), keep = fnBody('aimHomeKeep(');
  assert.match(take, /if \(!NsPace\.AIM_BACK\.on \|\| !NsPace\.AIM_BACK\.carry \|\| !before\) return;\s*aimHomeKeep\(limb, before\);/);
  assert.doesNotMatch(take + keep, /!before \|\| !holdTrunkAtRest\(\)/, 'a carry during a trunk movement is no longer left without a home');
  // during a trunk movement: the places of the last frame the trunk was at rest (the hand's in mm), unless the player
  // placed the limb since (aimHomeKeep, which the joint aim uses too)
  assert.match(keep, /NsPace\.aimCarryPlaces\(\{ trunkAtRest: holdTrunkAtRest\(\), before, placed: aimRest\.placed\.has\(limb\),\s*rest: hand \? \(h \? \{ x: h\[0\] \* 1000, y: h\[1\] \* 1000, z: h\[2\] \* 1000 \} : null\) : aimRest\.goal \}\);/);
  // (5 December 2026: the home as kept, `was`, numbered when taken anew; aim-back.test.mjs)
  assert.match(keep, /if \(!places\) return;\s*const was = aimHome\.get\(limb\) \|\| null, home = NsPace\.aimHomeWiden\(was, places\);/);
  assert.match(take, /if \(limb !== 'leftArm' && limbPush\.back\.get\(limb\)\?\.aim\) limbPush\.back\.delete\(limb\);/, 'the carry ends an earlier way back of the limb');
  const hold = fnBody('stepLimbHoldCore(');
  // the left hand: its place beside the shoulder before this frame's step, only when the look carries it and no key does
  assert.match(hold, /if \(carried && !keyed\) \{ const rel = Array\.isArray\(handBefore\) \? handBefore : FREE_HAND\.startBodyM; aimCarryHome\(limb, \{ x: rel\[0\] \* 1000, y: rel\[1\] \* 1000, z: rel\[2\] \* 1000 \}\); \}/);
  // a leg or the right arm: the joints' places before the hold sets the solved ones
  const i = hold.indexOf('if (lt.move && carried && !keyed) {'), j = hold.indexOf('changed = lt.move ? applyLimbJoints(r.joints, out, lt.light || false) : false;');
  assert.ok(i > 0 && j > i, 'the home is taken before the joints are set');
  assert.match(hold.slice(i, j), /for \(const id of Object\.keys\(r\.joints\)\) before\[id\] = g\[id\]; aimCarryHome\(limb, before\);/);
  assert.doesNotMatch(take + hold.slice(i, j), /setLook|cs = /, 'the look is never changed');
  assert.match(appSrc, /stepLimbHold\(timing\.dt, out, [^;]*attempted\.holdAxes,\s*clockMs\(\), prevSim && prevSim\.hand && Array\.isArray\(prevSim\.hand\.rel\) \? prevSim\.hand\.rel : null\);/, 'the frame hands the hold the hand\'s place before the step');
});

test('the places with the trunk at rest are kept each frame before the step, and a limb the player places meanwhile is left out', () => {
  const step = fnBody('aimRestStep(');
  assert.match(step, /if \(holdTrunkAtRest\(\)\) \{\s*aimRest\.goal = simState && simState\.activity \? simState\.activity\.bodyGoal \|\| null : null;\s*aimRest\.hand = simState && simState\.hand && Array\.isArray\(simState\.hand\.rel\) \? simState\.hand\.rel : null;\s*if \(aimRest\.placed\.size\) aimRest\.placed\.clear\(\);\s*return;\s*\}/);
  assert.match(step, /if \(dragOf\) aimRest\.placed\.add\(dragOf\);/, 'a drag of a limb during the trunk movement');
  assert.match(step, /if \(chosen && axes && \(axes\.x \|\| axes\.z\) && !holdBusy\(\)\) aimRest\.placed\.add\(chosen\);/, 'the keys on the chosen limb');
  assert.doesNotMatch(step, /setLook|cs = |cs\.yaw =|cs\.pitch =/, 'the look is never changed');
  // once a frame, before the frame's step (the step is asked for after the hold's keys are read)
  const i = appSrc.indexOf('if (live) aimRestStep(holdAxes);'), j = appSrc.indexOf('stepLimbHold(timing.dt, out,');
  assert.ok(i > 0 && j > i, 'kept before the frame\'s step and the hold');
  // Reset body and the rescue after a stall forget them with the homes
  const forgets = appSrc.split('\n').filter(l => l.includes('aimRest.goal = null; aimRest.hand = null; aimRest.placed.clear();'));
  assert.equal(forgets.length, 2);
  for (const l of forgets) assert.ok(l.includes('aimHome.clear();'), 'on the line that forgets the homes');
});

test('both ways back run the room test through one step, which ends a wait', () => {
  const back = fnBody('stepPushBack(');
  assert.match(back, /if \(NsPace\.pushBackRoomChecked\(rec\) && Object\.keys\(b\.joints\)\.length\) b = backRoomStep\(rec, b, act\.bodyGoal, dt, \(joints, prev\) => backClearShare\(limb, out, act\.bodyGoal, joints, prev\)\);/);
  assert.doesNotMatch(back, /if \(rec\.by && NsPace\.PUSH_BACK\.moveClear/, 'no longer for pushed limbs only');
  const hand = fnBody('stepHandBack(');
  assert.match(hand, /if \(NsPace\.PUSH_BACK\.moveClear && !rec\.pass && Object\.keys\(b\.joints\)\.length\) b = backRoomStep\(rec, b, place, dt, \(joints, prev\) => \{\n\s*const cl = handBackClearShare\(out, place, joints, prev\);/);
  assert.match(hand, /const near = NsPace\.handNearShare\(len, dt\);\n\s*if \(near < cl\.share\) limbPush\.nearCuts\+\+;[^\n]*\n\s*return \{ \.\.\.cl, share: Math\.min\(cl\.share, near\) \};\n\s*\}\);/, '(PUSH_BACK handNearMmS: near another limb the hand\'s step is shorter, in the same room test; the frames it cut are counted)');
  const room = fnBody('backRoomStep(');
  assert.match(room, /if \(cl\.share < 1\) \{ step = NsPace\.pushBackCut\(b, place, cl\.share\); limbPush\.cuts\+\+; \}/);
  assert.match(room, /if \(rec\.aim\) \{\s*const w = NsPace\.aimBackWait\(rec\.clear && rec\.clear\.waitedS, dt, !\(cl\.share > 0\)\);\s*if \(w\.pass\) return \{ \.\.\.b, rec: \{ \.\.\.b\.rec, clear: null, pass: true \} \};/, 'only a limb the look aimed or carried; a pushed limb still goes back as far as there is room');
});

/** A limb pushed aside at rest, by the chosen limb moved with your keys, a drag or the look, goes back once that limb is
 * out of its way (9 December 2026; a play-test of update 86: with the right leg chosen, S held a second drew the leg in
 * and pushed the right arm 92 to 94 mm aside; W brought the leg back and the arm stayed off for good, until its own keys
 * or Reset body; the rule: no movement stays for good unless the player set it). Pure checks of ns-limb-pace PUSH_BACK
 * keyBack (restPushEndsBack), of such a way back stepped on the game's own activity as ns-app stepPushBack steps it at
 * rest, with the room test (moveClear, pushBackCut) standing for the limb that pushed, and of where ns-app records such a
 * push. They establish what this display rule computes; nothing here says anything about a real limb. */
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
const appSrc = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
const fnBody = name => {
  const i = appSrc.indexOf(`function ${name}`); assert.ok(i >= 0, `function ${name} in ns-app`);
  const ls = appSrc.lastIndexOf('\n', i) + 1, ind = appSrc.slice(ls, i).match(/^\s*/)[0];
  const j = appSrc.indexOf(`\n${ind}function `, i + 10);
  return appSrc.slice(i, j > i ? j : i + 20000);
};

test('PUSH_BACK keyBack: a push at rest ends no way back; off, it ends one as before', () => {
  assert.equal(P.PUSH_BACK.keyBack, true);
  const byMove = P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 5, 'rightLeg');
  const byKeys = P.pushBackAfter(null, { r_shoulder_flex: 33 }, { r_shoulder_flex: 27 }, 0, 'rightLeg');
  for (const r of [byMove, byKeys, { ...byMove, aimBy: true }]) assert.equal(P.restPushEndsBack(r), false, 'a later push at rest goes back with the rest');
  const off = { ...P.PUSH_BACK, keyBack: false };
  assert.equal(P.restPushEndsBack(byMove, off), true, 'keyBack off: a push at rest ends the way back of a movement\'s push, as before');
  assert.equal(P.restPushEndsBack({ ...byMove, aimBy: true }, off), false, 'and not one of a push by an aimed limb (aimKept), as before');
  // the record of a push at rest: marked with the limb that pushed, nothing to follow (away 0), the places from before
  assert.equal(byKeys.by, 'rightLeg');
  assert.equal(byKeys.away0, 0);
  assert.deepEqual(byKeys.to, { r_shoulder_flex: 33 });
  assert.equal(P.pushBackRoomChecked(byKeys), true, 'its steps are tested for room: it never goes back through the limb that pushed it');
  // a second push keeps the place from before the first
  assert.deepEqual(P.pushBackAfter(byKeys, { r_shoulder_flex: 27 }, { r_shoulder_flex: 20 }, 0, 'rightLeg').to, { r_shoulder_flex: 33 });
});

/** The right arm placed with its own keys (`own`, as a limbPlace), then pushed at rest by `push` (recorded as ns-app
 * records a push with keyBack) and stepped back each frame as ns-app stepPushBack steps it, the room test giving
 * `room(f)` (0..1) of each step (0 while the limb that pushed it is in its way). Returns the places frame by frame. */
function run(own, push, room, frames = 150) {
  const A = createActivity({ bodyRest: REST, bodyJointLimits: LIM });
  let s = A.step(A.state, [], 2.5);
  s = A.step(s, [{ type: 'limbPlace', joints: Object.fromEntries(Object.keys(own).map(id => [id, s.bodyGoal[id] + own[id]])) }], 0);
  const ids = Object.keys(push), before = Object.fromEntries(ids.map(id => [id, s.bodyGoal[id]]));
  const after = Object.fromEntries(ids.map(id => [id, before[id] + push[id]]));
  s = A.step(s, [{ type: 'limbPlace', joints: after }], 0);
  let rec = P.pushBackAfter(null, before, after, 0, 'rightLeg'), done = null;
  const rows = [];
  for (let f = 0; f < frames; f++) {
    if (rec) {
      const mv = P.pushMoverMove(s, rec.by);
      let b = P.pushBackStep(rec, { place: s.bodyGoal, away: mv.moving ? mv.away : 0, atRest: !mv.moving, dt: H });
      const share = room(f);
      if (share < 1) b = P.pushBackCut(b, s.bodyGoal, share);
      if (Object.keys(b.joints).length) s = A.step(s, [{ type: 'limbPlace', joints: b.joints }], 0);
      rec = b.done ? null : b.rec;
      if (!rec) done = f;
    }
    rows.push(Object.fromEntries(ids.map(id => [id, s.bodyGoal[id]])));
  }
  return { rows, before, after, done };
}

test('PUSH_BACK keyBack on the activity: the pushed right arm waits while the leg is in its way, then goes back to the place its own keys gave it, at the pace at rest', () => {
  // (a push of about the size the play-test traced, on an arm its own keys had moved first)
  const own = { r_shoulder_flex: 6 }, push = { r_shoulder_abd: 10.2, r_shoulder_flex: -6.4 };
  const leftAt = 40, r = run(own, push, f => (f < leftAt ? 0 : 1));
  for (let f = 0; f < leftAt; f++) for (const id of Object.keys(push)) assert.ok(Math.abs(r.rows[f][id] - r.after[id]) < 1e-9, `frame ${f}: ${id} waits where the push left it while the leg is there`);
  assert.ok(r.done !== null, 'the way back ends');
  for (const id of Object.keys(push)) assert.ok(Math.abs(r.rows.at(-1)[id] - r.before[id]) < 1e-9, `${id} back at the place from its own keys (${r.rows.at(-1)[id]} for ${r.before[id]})`);
  assert.ok(Math.abs(r.before.r_shoulder_flex - (REST.r_shoulder_flex + own.r_shoulder_flex)) < 1e-9, 'that place is the keys\', not the start posture');
  // at the pace of the way back at rest, restDegS: never faster, and home within a frame of that pace
  const most = Math.max(...Object.values(push).map(Math.abs));
  for (let f = leftAt + 1; f < r.rows.length; f++) for (const id of Object.keys(push)) assert.ok(Math.abs(r.rows[f][id] - r.rows[f - 1][id]) <= P.PUSH_BACK.restDegS * H + 1e-9, `frame ${f}: ${id} at most restDegS a second`);
  assert.ok(r.done - leftAt <= Math.ceil(most / (P.PUSH_BACK.restDegS * H)) + 1, `home in ${r.done - leftAt} frames once the leg left`);
  // and never past its place on the way
  for (const id of Object.keys(push)) for (const row of r.rows) assert.ok((row[id] - r.before[id]) * Math.sign(push[id]) >= -1e-9, `${id} never past its place`);
});

test('PUSH_BACK keyBack on the activity: the leg back in the way part-way stops the arm where it is, and once it leaves again the arm still ends exactly home', () => {
  const push = { r_shoulder_abd: 10.2, r_shoulder_flex: -6.4 };
  const r = run({}, push, f => (f < 10 ? 0 : f < 14 ? 1 : f < 40 ? 0 : 1));
  for (let f = 14; f < 40; f++) assert.deepEqual(r.rows[f], r.rows[13], `frame ${f}: it waits where it had come to`);
  assert.ok(Math.abs(r.rows[13].r_shoulder_abd - r.after.r_shoulder_abd) > 1 && Math.abs(r.rows[13].r_shoulder_abd - r.before.r_shoulder_abd) > 1, 'part-way');
  for (const id of Object.keys(push)) assert.ok(Math.abs(r.rows.at(-1)[id] - r.before[id]) < 1e-9, `${id} home in the end`);
  // with room for part of each step only (the leg just touching), it creeps on toward home, never away
  const half = run({}, push, () => 0.5, 400);
  for (const id of Object.keys(push)) assert.ok(Math.abs(half.rows.at(-1)[id] - half.before[id]) < 0.01, `${id} near home with half of each step (${half.rows.at(-1)[id]})`);
  for (let f = 1; f < half.rows.length; f++) for (const id of Object.keys(push)) assert.ok(Math.abs(half.rows[f][id] - half.before[id]) <= Math.abs(half.rows[f - 1][id] - half.before[id]) + 1e-12, `frame ${f}: ${id} never away from home`);
});

test('PUSH_BACK keyBack: the pushed arm chosen during its way back is yours: the place its keys give it is kept', () => {
  // (chosenKept with KEY_SHADOW: the place to go back to is where the keys take the arm from the place it goes back to)
  const before = { r_shoulder_abd: 20, r_shoulder_flex: 30 }, after = { r_shoulder_abd: 30.2, r_shoulder_flex: 23.6 };
  let rec = P.pushBackAfter(null, before, after, 0, 'rightLeg'), place = { ...after }, b = null;
  const ownTo = { r_shoulder_abd: 20, r_shoulder_flex: 38 }; // (the keys moved the shadow 8 degrees forward)
  for (let f = 0; f < 120 && rec; f++) {
    b = P.pushBackStep(rec, { place, atRest: true, dt: H, own: true, ownTo });
    place = { ...place, ...b.joints };
    rec = b.done ? null : b.rec;
  }
  assert.equal(rec, null, 'the way back ends');
  assert.deepEqual(place, ownTo, 'at the place the keys gave it, not where the push left it nor where it stood before');
});

test('PUSH_BACK keyStillS: such a way back waits until the push has stopped for a moment, then never waits again', () => {
  assert.ok(P.PUSH_BACK.keyStillS > 0.1 && P.PUSH_BACK.keyStillS <= 0.5, 'a moment: a quarter of a second or so');
  const rec = { ...P.pushBackAfter(null, { r_shoulder_abd: 20 }, { r_shoulder_abd: 30 }, 0, 'rightLeg'), keyBy: true, stillS: 0 };
  // a push by a movement or an aim does not wait here (its own rules: the movement's return, aimPushWaits)
  assert.equal(P.keyPushWait(P.pushBackAfter(null, { a: 1 }, { a: 2 }, 5, 'rightLeg'), 1 / 60).waits, false);
  assert.equal(P.keyPushWait(null, 1 / 60).waits, false);
  // frames of 1/60 s: it waits until keyStillS has gone by since the last push, at 20 frames a second the same time
  for (const dt of [1 / 60, 1 / 20]) {
    let r = { ...rec }, n = 0;
    for (; n < 100; n++) { const w = P.keyPushWait(r, dt); r = { ...r, stillS: w.stillS }; if (!w.waits) break; }
    assert.ok(Math.abs((n + 1) * dt - P.PUSH_BACK.keyStillS) <= dt + 1e-9, `${dt}: goes on after ${((n + 1) * dt).toFixed(3)} s`);
    // once it goes on, a shorter frame never makes it wait again
    for (const d of [1 / 240, 0, 1 / 60]) assert.equal(P.keyPushWait(r, d).waits, false);
  }
  // a long frame counts as 0.1 s at most, and no time passes in a frame of none
  assert.equal(P.keyPushWait(rec, 5).stillS, 0.1);
  assert.equal(P.keyPushWait(rec, 0).waits, true);
  assert.equal(P.keyPushWait(rec, 1 / 60, { ...P.PUSH_BACK, keyStillS: 0 }).waits, false, 'keyStillS 0: no wait');
});

test('ns-app: a push at rest by your keys, a drag or the look is recorded with a way back, for the legs, the right arm and the hand', () => {
  const push = fnBody('stepLimbPush(');
  assert.match(push, /const keyBack = trunkRest && !moverMove && !aimBy && NsPace\.PUSH_BACK\.on && NsPace\.PUSH_BACK\.keyBack && HOLD_BODY\.on;/);
  assert.match(push, /\(!trunkRest \|\| moverMove \|\| aimBy \|\| keyBack\) && !aimBack && !\(other === 'rightArm' && rightBack\)/, 'a leg or the right arm');
  assert.match(push, /const rel = \(moverMove \|\| aimBy \|\| keyBack\) && !aimBack && !leftKept/, 'the hand');
  // marked with the limb that pushed (pushBackAfter's `by`), nothing to follow (away 0 without a movement); a first push
  // made with the keys is kept aside until it stops (keyPend), and any later push goes on from the record kept aside
  assert.match(push, /const prior = P\.back\.get\(other\) \|\| P\.keyWait\.get\(other\) \|\| null;\s*if \(keyBack && !P\.back\.has\(other\)\) P\.keyWait\.set\(other, \{ \.\.\.NsPace\.pushBackAfter\(prior, before, after, 0, mover\), keyBy: true, stillS: 0 \}\);/);
  assert.match(push, /NsPace\.pushBackAfter\(prior, before, after, moverMove \? moverMove\.away : 0, mover\)/);
  assert.match(push, /if \(rel && keyBack && !P\.handBack\) \{[^\n]*P\.handKeyWait = \{ \.\.\.NsPace\.pushBackAfter\(P\.handKeyWait, mm, mm, 0, mover\), keyBy: true, stillS: 0 \}; \}/);
  const pend = fnBody('keyPend(');
  assert.match(pend, /if \(rec\.stillS >= wait\) \{ if \(!P\.back\.has\(limb\)\) P\.back\.set\(limb, rec\); P\.keyWait\.delete\(limb\); \}/, 'it joins the ways back once its push has stopped for keyStillS');
  assert.match(pend, /if \(chosenLimb\(\) === 'leftArm' \|\| leftKept \|\| holdBusy\(\)\) \{ P\.handKeyWait = null; return; \}/, 'the hand\'s as stepHandBack drops a way back');
  assert.match(fnBody('stepPushBack('), /const P = limbPush, act = simState && simState\.activity;\s*keyPend\(dt\);\s*if \(P\.handBack\) stepHandBack/, 'every frame the ways back are stepped, before them');
  assert.match(appSrc, /limbPush\.keyWait\.clear\(\); limbPush\.handKeyWait = null;/, 'Reset body and the rescue forget them');
  assert.match(appSrc, /back: \[\.\.\.limbPush\.back\.keys\(\), \.\.\.\(limbPush\.handBack \? \['leftArm'\] : \[\]\), \.\.\.limbPush\.keyWait\.keys\(\), /, 'the page lists them with the ways back');
  // such a record is marked, and made anew with no time gone at each push (keyStillS)
  assert.equal((push.match(/\.\.\.\(keyBack \? \{ keyBy: true, stillS: 0 \} : \{\}\)/g) || []).length, 2, 'the arm\'s or leg\'s and the hand\'s');
  assert.match(fnBody('stepPushBack('), /if \(aimPushWaits\(rec\)\) continue;[^\n]*\n(\s*\/\/[^\n]*\n)*\s*const keyWait = NsPace\.keyPushWait\(rec, dt\);\s*if \(rec\.keyBy\) rec\.stillS = keyWait\.stillS;\s*if \(keyWait\.waits\) continue;/);
  assert.match(fnBody('stepHandBack('), /if \(aimPushWaits\(rec\)\) return;[^\n]*\n\s*const keyWait = NsPace\.keyPushWait\(rec, dt\);[^\n]*\n\s*if \(rec\.keyBy\) rec\.stillS = keyWait\.stillS;\s*if \(keyWait\.waits\) return;/);
  // what lies past the stop is pushed as it is with an aim: a push at rest no longer ends the way back
  assert.match(push, /const restEndsBack = !moverMove && !aimBy && !keyBack && /);
  // a way back is still ended only through restPushEndsBack, which keyBack answers no
  assert.equal((push.match(/NsPace\.restPushEndsBack\(/g) || []).length, 2);
  // the way back of such a record is tested for room each frame, so the pushed limb waits beside the limb that pushed it
  assert.match(fnBody('stepPushBack('), /if \(NsPace\.pushBackRoomChecked\(rec\) && Object\.keys\(b\.joints\)\.length\) b = backRoomStep\(/);
  assert.match(fnBody('stepHandBack('), /if \(NsPace\.PUSH_BACK\.moveClear && !rec\.pass && Object\.keys\(b\.joints\)\.length\) b = backRoomStep\(/);
});

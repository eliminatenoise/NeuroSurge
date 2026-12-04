/** A limb that lies at the stop against a limb that can give way is no longer held there for good while a key moves it
 * into that limb (ns-limb-pace LIMB_BLOCK press, pressStepM). Pure checks on one line, with the push as ns-app makes
 * it: the chosen limb comes toward another limb by a fixed step a frame while the key is held; the push moves the
 * other limb away by the growth of the overlap, only on a frame the chosen limb moved and came nearer by more than the
 * push's least distances; the press moves it on a frame the key's move waited or was cut short. They establish what
 * this display rule computes; nothing here says anything about a real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const app = await import(path.join(repo, 'scene/src/ns-app.mjs'));

const o = P.LIMB_BLOCK, slack = app.LIMB_PUSH.slackM, maxStep = app.LIMB_PUSH.maxStepM, stop = slack + o.deepM;
// (ns-app's push acts on a frame the chosen limb's end moved more than 0.4 mm, the overlap grew more than 0.5 mm and
// the place of contact came nearer by more than approachM)
const LEAST_MOVE_M = 0.0004, LEAST_GROW_M = 0.0005, LEAST_APPROACH_M = app.LIMB_PUSH.approachM;

/** frames of a held key (keyFrames of them; then the key is up): the chosen limb's face at x, the other limb's at y
 * (overlap x - y), the pair blocking since the first touch at pen0. gives: whether the other limb can give way.
 * press: the rule under test (null: none, as before). reach: the share of a push that moves the other limb's face (1:
 * all of it; less where the two touch near the other limb's root, and a push swings its end instead); clears: whether a
 * press is made only where it takes the other limb out of the way (LIMB_BLOCK clearShare). Returns the chosen limb's
 * travel, the other limb's, how far its end was pushed, the deepest overlap seen, and how far each still moved after
 * the key was let go. */
function hold({ frames, keyFrames = frames, stepM, penStart, pen0 = slack, gives, press = P.pressStepM, o: opts = o, reach = 1, clears = true }) {
  let x = penStart, y = 0, end = 0, deepest = penStart, xUp = null, yUp = null, pressed = 0;
  for (let f = 0; f < frames; f++) {
    if (f === keyFrames) { xUp = x; yUp = y; }
    const ask = f < keyFrames ? stepM : 0, penNow = x - y;
    if (!ask) continue;
    const past = s => penNow + ask * s - P.blockAllowM(penNow, pen0, s === 1, opts);
    const share = P.blockedShare(past, opts), move = ask * share;
    x += move;
    deepest = Math.max(deepest, x - y);
    let pushM = 0;
    if (move > LEAST_MOVE_M && move > LEAST_GROW_M && move > LEAST_APPROACH_M && x - y > slack) pushM = Math.min(move, maxStep); // (the push: the growth of the overlap)
    // (the pair blocks while the two touch, more than slackM in: ns-app lets the block go once they do not)
    if (share < 1 && press && penNow > slack) {
      const p = press(past(1), maxStep, opts);
      if (p > 0 && (!clears || P.pushClears(x - y, x - y - p * reach, p, opts))) { pushM = Math.max(pushM, p); pressed++; }
    }
    if (gives) { y += pushM * reach; end += pushM; }
  }
  if (xUp === null) { xUp = x; yUp = y; }
  return { travelM: x - penStart, otherM: y, otherEndM: end, deepest, afterUpM: x - xUp, otherAfterUpM: y - yUp, pressed };
}

test('LIMB_BLOCK press, pressStepM: what is asked past the stop, at most the push\'s step, and nothing where nothing deeper is asked', () => {
  assert.equal(o.press, true);
  assert.equal(P.pressStepM(0.004, maxStep), 0.004, 'what the move asks past the stop');
  assert.equal(P.pressStepM(0.05, maxStep), maxStep, 'at most the push\'s step a frame');
  assert.equal(P.pressStepM(0.05), 0.05, '(no cap given: as asked)');
  for (const past of [0, o.tolM, o.tolM * 0.5, -0.02, NaN, undefined, null, Infinity]) assert.equal(P.pressStepM(past, maxStep), 0, `${past}: nothing is pressed`);
  assert.ok(P.pressStepM(o.tolM * 1.01, maxStep) > 0, 'more than tolM past the stop: pressed');
  for (const off of [{ ...o, press: false }, { ...o, ahead: false }, { ...o, on: false }, null]) assert.equal(P.pressStepM(0.02, maxStep, off), 0, 'switched off: nothing');
});

test('LIMB_BLOCK press: at the stop against a limb that can give way, the held key now moves the limb on', () => {
  // the fault as measured: the chosen limb lies at the stop or past it (11 to 15 mm in, the stop at 11 mm), the other
  // limb can give way; the key asks 3 to 75 mm a frame at the place of contact. Without the press no frame has a move
  // of more than the push's least move, so the push never acts and the limb stays for as long as the key is held
  for (const penStart of [stop, 0.012, 0.013, 0.015]) for (const stepM of [0.003, 0.02, 0.04, 0.075]) {
    const before = hold({ frames: 180, stepM, penStart, gives: true, press: null });
    assert.ok(before.travelM < 0.0015, `(the fault: ${(before.travelM * 1000).toFixed(2)} mm in 180 frames, ${penStart * 1000} mm in, ${stepM * 1000} mm a frame)`);
    assert.equal(before.otherM, 0, '(and the other limb is never pushed)');
    const now = hold({ frames: 180, stepM, penStart, gives: true });
    assert.ok(now.travelM > 0.3, `the limb goes on: ${(now.travelM * 1000).toFixed(0)} mm in 180 frames (${penStart * 1000} mm in, ${stepM * 1000} mm a frame)`);
    assert.ok(now.otherM > 0.3, `and pushes the other limb before it: ${(now.otherM * 1000).toFixed(0)} mm`);
    assert.ok(now.deepest <= Math.max(penStart, stop + o.tolM) + 1e-9, `never deeper than the stop allows or than it lay: ${(now.deepest * 1000).toFixed(2)} mm`);
    assert.ok(now.travelM <= 180 * stepM + 1e-9, 'no faster than the key asks');
    assert.ok(now.otherM <= now.travelM + penStart + maxStep, 'the other limb is pushed no further than the chosen limb comes (one step of the push at most)');
  }
  // a small step a frame goes at the key's own pace: the whole of it is pushed away each frame
  const slow = hold({ frames: 180, stepM: 0.003, penStart: 0.012, gives: true });
  assert.ok(slow.travelM > 0.9 * 180 * 0.003, `3 mm a frame: ${(slow.travelM * 1000).toFixed(0)} of ${180 * 3} mm`);
});

test('LIMB_BLOCK press: against a limb that cannot give way the stop still holds', () => {
  for (const penStart of [0.006, stop, 0.013, 0.03]) for (const stepM of [0.004, 0.02, 0.04, 0.075]) {
    const r = hold({ frames: 600, stepM, penStart, gives: false });
    assert.equal(r.otherM, 0, 'it is not moved');
    assert.ok(r.deepest <= Math.max(penStart, stop + o.tolM) + 1e-6, `${penStart * 1000} mm in, ${stepM * 1000} mm a frame: stops ${(r.deepest * 1000).toFixed(2)} mm in`);
    const none = hold({ frames: 600, stepM, penStart, gives: false, press: null });
    assert.equal(r.travelM, none.travelM, 'the chosen limb moves exactly as without the press');
  }
});

test('LIMB_BLOCK press: nothing moves once the key is let go, and a move along or away presses nothing', () => {
  for (const stepM of [0.003, 0.02, 0.075]) {
    const r = hold({ frames: 240, keyFrames: 60, stepM, penStart: 0.013, gives: true });
    assert.ok(r.travelM > 0.05, `(it moved while the key was held: ${(r.travelM * 1000).toFixed(0)} mm)`);
    assert.equal(r.afterUpM, 0, 'the chosen limb does not move after the key is up');
    assert.equal(r.otherAfterUpM, 0, 'nor the limb it pushed');
  }
  // away from the limb, or along it (nothing deeper asked): the move is taken whole and nothing is pressed
  for (const stepM of [-0.02, 0, o.tolM * 0.9]) {
    const r = hold({ frames: 30, stepM, penStart: 0.013, gives: true });
    assert.equal(r.pressed, 0, `${stepM * 1000} mm a frame: no press`);
  }
  // with room under the stop the move fits whole, the push acts as before and the press stays out of it
  const room = hold({ frames: 1, stepM: 0.004, penStart: 0.005, gives: true });
  assert.equal(room.pressed, 0);
  assert.ok(Math.abs(room.travelM - 0.004) < 1e-12);
});

test('LIMB_BLOCK press, pushClears: a press that would not take a limb that gives way through its joints out of the way is not made', () => {
  assert.equal(o.clearShare, 0.3);
  assert.equal(P.pushClears(0.014, 0.01, 0.01), true, 'the other limb comes out by 4 mm of a 10 mm push');
  assert.equal(P.pushClears(0.014, 0.011, 0.01), true, '(clearShare of the push: yes)');
  assert.equal(P.pushClears(0.014, 0.0115, 0.01), false, 'less than clearShare of the push: no');
  assert.equal(P.pushClears(0.014, 0.014, 0.01), false, 'as deep as before: no');
  for (const bad of [NaN, undefined, null]) assert.equal(P.pushClears(0.014, bad, 0.01), false);
  assert.equal(P.pushClears(0.014, 0.014, 0.01, { ...o, clearShare: undefined }), true, '(no clearShare: every push, as without the rule)');
  // where the two touch near the other limb's root, a push swings that limb's end and hardly moves its face: pressed every
  // frame of the key, the other limb was swept to the end of its range (here: its end 1 m and more) while the chosen limb
  // stayed. Now nothing is pressed there, the chosen limb waits at the stop as before the press, and only a limb whose
  // face goes with the push is pressed on (ns-app tests this on the place the push's joint solve gives the limb)
  for (const reach of [0, 0.1, 0.2]) {
    const swept = hold({ frames: 120, stepM: 0.02, penStart: 0.012, gives: true, reach, clears: false });
    assert.ok(swept.otherEndM > 1 && swept.travelM < 0.3, `(without the rule: the other limb's end swept ${swept.otherEndM.toFixed(2)} m, the chosen limb ${(swept.travelM * 1000).toFixed(0)} mm; ${reach} of a push reaches the face)`);
    const now = hold({ frames: 120, stepM: 0.02, penStart: 0.012, gives: true, reach });
    assert.equal(now.otherEndM, 0, `${reach} of a push reaches the face: nothing is pressed`);
    assert.ok(now.deepest <= 0.012 + 1e-9, 'and the chosen limb waits where it lay');
  }
  const goes = hold({ frames: 120, stepM: 0.02, penStart: 0.012, gives: true, reach: 0.5 });
  assert.ok(goes.travelM > 0.3 && goes.pressed > 0, `half of a push reaches the face: pressed, the chosen limb goes on (${(goes.travelM * 1000).toFixed(0)} mm)`);
});

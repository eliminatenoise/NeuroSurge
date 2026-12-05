/** A limb lifted by the look no longer ends deep inside a limb beside it that can give way (ns-limb-pace LIMB_BLOCK
 * pastStop, pastStopStepM). Pure checks on one line, with the push as ns-app makes it: the look gives the chosen limb's
 * first joint a place and the joint goes there by a share of the way each frame (a larger share on a longer frame);
 * the chosen limb's face comes into the other limb as the joint rises, then, past the other limb's end, comes out of it
 * again; the push moves the other limb away by the growth of the overlap, at most maxStepM a frame, on a frame the
 * chosen limb moved and came nearer, and with pastStop also by what lies past the stop on a frame the chosen limb moved.
 * They establish what this display rule computes; nothing here says anything about a real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const app = await import(path.join(repo, 'scene/src/ns-app.mjs'));

const o = P.LIMB_BLOCK, slack = app.LIMB_PUSH.slackM, maxStep = app.LIMB_PUSH.maxStepM, stop = slack + o.deepM;
const off = { ...o, pastStop: false };
// (ns-app's push acts on a frame the chosen limb's end moved more than 0.4 mm; the growth push on a frame the overlap
// grew more than 0.5 mm and the place of contact came nearer by more than approachM)
const LEAST_MOVE_M = 0.0004, LEAST_GROW_M = 0.0005, LEAST_APPROACH_M = app.LIMB_PUSH.approachM;

/** frames of a lift by the look: the joint goes from 0 to aimDeg, a share `spring` of what is left each frame (the place
 * is set once). The chosen limb's face, were the
 * other limb not pushed, lies inM(deg) into it: mPerDeg a degree from penStart up to peakDeg, then outPerDeg a degree
 * less (the face passes the other limb's end). gives: the other limb gives way to each push (else it is not moved).
 * opts: LIMB_BLOCK. Returns the joint at the end, the overlap at the end, the deepest overlap and how far the other
 * limb was pushed. */
function lift({ frames, aimDeg = 100, spring = 0.35, mPerDeg = 0.002, penStart = -0.01, peakDeg = 55, outPerDeg = 0.0005, endMPerDeg = 0.007, gives = true, opts = o }) {
  const inM = d => penStart + Math.min(d, peakDeg) * mPerDeg - Math.max(0, d - peakDeg) * outPerDeg;
  let deg = 0, y = 0, was = 0, first = null, deepest = -Infinity;
  for (let f = 0; f < frames; f++) {
    const before = deg;
    deg += (aimDeg - deg) * spring;
    const moved = Math.abs(deg - before) * endMPerDeg > LEAST_MOVE_M;
    const penBefore = inM(before) - y, pen = inM(deg) - y;
    deepest = Math.max(deepest, pen);
    if (!(pen > slack)) { was = 0; first = null; continue; }
    if (first === null) first = penBefore > slack ? Math.min(pen, penBefore) : slack; // (where they were apart a frame ago: slackM)
    if (!moved) { was = Math.max(pen, 0); continue; }
    const grow = pen - was, approach = inM(deg) - inM(before);
    const came = grow > LEAST_GROW_M && approach > LEAST_APPROACH_M;
    const past = P.pastStopStepM(pen, first, maxStep, opts);
    if (!came && !(past > 0)) { was = pen; continue; }
    const step = Math.max(came ? Math.min(grow, approach, maxStep) : 0, past);
    if (gives) { y += step; was = Math.max(0, pen - step); } else was = pen;
  }
  return { deg, pen: inM(deg) - y, deepest, pushedM: y };
}

test('LIMB_BLOCK pastStop, pastStopStepM: what lies past the stop, at most the push\'s step, nothing at or under the stop', () => {
  assert.equal(o.pastStop, true);
  assert.ok(Math.abs(P.pastStopStepM(stop + 0.005, slack, maxStep) - 0.005) < 1e-12, 'what lies past the stop');
  assert.equal(P.pastStopStepM(stop + 0.05, slack, maxStep), maxStep, 'at most the push\'s step a frame');
  assert.ok(Math.abs(P.pastStopStepM(0.03 + o.deepM + 0.004, 0.03, maxStep) - 0.004) < 1e-12, 'the stop is deepM past where they first touched');
  for (const pen of [stop, stop + o.tolM * 0.99, stop - 0.004, 0, -0.02, NaN, undefined, null]) assert.equal(P.pastStopStepM(pen, slack, maxStep), 0, `${pen}: nothing`);
  assert.equal(P.pastStopStepM(stop + 0.01, NaN, maxStep), 0, '(no first touch known: nothing)');
  assert.ok(P.pastStopStepM(stop + o.tolM * 1.01, slack, maxStep) > 0);
  for (const no of [off, { ...o, ahead: false }, { ...o, on: false }, null]) assert.equal(P.pastStopStepM(stop + 0.02, slack, maxStep, no), 0, 'switched off: nothing');
});

test('LIMB_BLOCK pastStop: a lift on long frames no longer leaves the limb deep in a limb that gives way', () => {
  // long frames: the joint goes 35 to 60 % of the way a frame, 2 mm into the other limb a degree, so a frame's growth is
  // 30 mm and more against the push's 12; past the other limb's end the overlap shrinks and the growth push stops
  // (the push follows while the joint still moves: within the stop and 2 mm, the last frame's settling, where the joint
  // moves for 10 frames or more; on fewer and longer frames it ends nearer the stop than it did, not at it)
  for (const [spring, mPerDeg, nearStop] of [[0.35, 0.0015, true], [0.35, 0.002, true], [0.35, 0.003, true], [0.5, 0.0015, true], [0.5, 0.002, true], [0.5, 0.003, true], [0.6, 0.0015, true], [0.6, 0.002, true], [0.6, 0.003, false]]) {
    const before = lift({ frames: 40, spring, mPerDeg, opts: off });
    assert.ok(before.pen > stop + 0.01, `(the fault: ${(before.pen * 1000).toFixed(0)} mm in at the end; ${spring} of the way a frame, ${mPerDeg * 1000} mm a degree)`);
    const now = lift({ frames: 40, spring, mPerDeg });
    const what = `now ${(now.pen * 1000).toFixed(1)} mm in at the end, ${(before.pen * 1000).toFixed(1)} before (the stop ${stop * 1000} mm; ${spring} of the way a frame, ${mPerDeg * 1000} mm a degree)`;
    if (nearStop) assert.ok(now.pen <= stop + 0.002 + 1e-9, what);
    assert.ok(now.pen < stop + 0.4 * (before.pen - stop), what);
    assert.ok(Math.abs(now.deg - before.deg) < 1e-9 && now.deg > 99.9, 'the lift goes as far as the look asks, as before');
    assert.ok(now.deepest <= before.deepest + 1e-9, 'never deeper on the way than before');
  }
});

test('LIMB_BLOCK pastStop: against a limb that cannot give way nothing changes, and on short frames nothing changes', () => {
  for (const spring of [0.35, 0.6]) {
    const now = lift({ frames: 40, spring, gives: false }), before = lift({ frames: 40, spring, gives: false, opts: off });
    assert.equal(now.pushedM, 0, 'it is not moved');
    assert.equal(now.pen, before.pen);
  }
  // short frames (a few mm of growth a frame): the growth push keeps up, nothing lies past the stop
  for (const spring of [0.02, 0.05]) {
    const now = lift({ frames: 600, spring }), before = lift({ frames: 600, spring, opts: off });
    assert.ok(Math.abs(now.pushedM - before.pushedM) < 1e-12 && Math.abs(now.pen - before.pen) < 1e-12, `${spring} of the way a frame: as before (${(now.pen * 1000).toFixed(1)} mm)`);
    assert.ok(now.deepest <= stop + o.tolM, `(and never past the stop: ${(now.deepest * 1000).toFixed(1)} mm)`);
  }
});

test('LIMB_BLOCK pastStop: once the joint is at its place nothing more is pushed', () => {
  const short = lift({ frames: 40, spring: 0.6 }), long = lift({ frames: 400, spring: 0.6 });
  assert.equal(long.pushedM, short.pushedM, 'the other limb is where it was when the joint came to its place');
  assert.equal(long.pen, short.pen);
});

/** frames of a lift by the up arrow key (5 December 2026): each press turns the look 3 degrees, and the joint aim gives
 * the chosen limb's first joint stepDeg more at once, in one frame; the joint then stands still for gapFrames frames of
 * dt s until the next press, and after the last press for tailS (the player has stopped). The push as in lift(), and
 * with pastStopAfter also on a frame the joint stands still, once it has stood still pastStopRestS and until it has stood
 * still pastStopAfterS (as ns-app does while the look aims the limb). Returns the overlap at the end and just before
 * each next press, how far the other limb was pushed, the most it was pushed on still frames between two presses, and the
 * time from the last move to the last push. */
function keyLift({ presses = 6, stepDeg = 18.3, gapFrames = 12, tailS = 1, dt = 1 / 60, mPerDeg = 0.002, penStart = -0.01, peakDeg = 55, outPerDeg = 0.0005, endMPerDeg = 0.007, gives = true, opts = o }) {
  const inM = d => penStart + Math.min(d, peakDeg) * mPerDeg - Math.max(0, d - peakDeg) * outPerDeg;
  let deg = 0, y = 0, was = 0, first = null, still = Infinity, f = 0, lastMove = -1, lastPush = -1, stillPushed = 0;
  const between = [];
  for (let k = 0; k < presses; k++) {
    for (let g = 0; g < (k < presses - 1 ? gapFrames : Math.ceil(tailS / dt)); g++, f++) {
      const before = deg;
      if (g === 0) deg += stepDeg;
      const moved = Math.abs(deg - before) * endMPerDeg > LEAST_MOVE_M;
      if (moved) lastMove = f;
      still = P.pastStopStillS(still, moved, dt);
      const lingers = !moved && P.pastStopAfter(still, opts);
      const penBefore = inM(before) - y, pen = inM(deg) - y;
      if (!(pen > slack)) { was = 0; first = null; continue; }
      if (first === null) first = penBefore > slack ? Math.min(pen, penBefore) : slack;
      if (!moved && !lingers) { was = Math.max(pen, 0); continue; }
      const grow = pen - was, approach = inM(deg) - inM(before);
      const came = moved && grow > LEAST_GROW_M && approach > LEAST_APPROACH_M;
      const past = P.pastStopStepM(pen, first, maxStep, opts);
      if (!came && !(past > 0)) { was = pen; continue; }
      const step = Math.max(came ? Math.min(grow, approach, maxStep) : 0, past);
      if (gives) { y += step; was = Math.max(0, pen - step); lastPush = f; if (!moved && k < presses - 1) stillPushed += step; } else was = pen;
    }
    if (k < presses - 1) between.push(inM(deg) - y);
  }
  return { deg, pen: inM(deg) - y, between, pushedM: y, stillPushedM: stillPushed, afterS: (lastPush - lastMove) * dt };
}

test('LIMB_BLOCK pastStopRestS, pastStopAfterS: how long the limb has stood still, and the frames the push acts on then', () => {
  assert.equal(o.pastStopRestS, 0.1);
  assert.equal(o.pastStopAfterS, 0.6);
  assert.equal(P.pastStopStillS(0.3, true, 1 / 60), 0, 'a move: still for no time');
  assert.ok(Math.abs(P.pastStopStillS(0.3, false, 0.05) - 0.35) < 1e-12, 'a still frame: longer by the frame');
  assert.equal(P.pastStopStillS(Infinity, false, 0.05), Infinity, 'no move yet: still for ever');
  for (const was of [NaN, undefined, -1]) assert.equal(P.pastStopStillS(was, false, 0.02), Infinity, `${was}: as no move yet`);
  assert.equal(P.pastStopStillS(0.2, false, NaN), 0.2, '(no time passed: as it was)');
  for (const [still, acts] of [[0, false], [0.05, false], [0.1, true], [0.3, true], [0.6, true], [0.61, false], [Infinity, false], [NaN, false]]) assert.equal(P.pastStopAfter(still), acts, `still ${still} s`);
  for (const no of [{ ...o, pastStopAfterS: 0 }, { ...o, pastStopAfterS: undefined }, off, { ...o, ahead: false }, { ...o, on: false }, null]) assert.equal(P.pastStopAfter(0.3, no), false, 'switched off: never');
});

test('LIMB_BLOCK pastStopAfterS: a lift in steps of one frame no longer leaves the limb past the stop in a limb that gives way', () => {
  const none = { ...o, pastStopAfterS: 0 };
  // (three presses end with the thigh still coming into the other limb, six with it past the other limb's end; a press a
  // fifth of a second after the one before)
  for (const [dt, gapFrames] of [[1 / 60, 12], [1 / 30, 6], [0.05, 4]]) for (const presses of [3, 6]) {
    for (const mPerDeg of [0.0015, 0.002, 0.003]) {
      const before = keyLift({ presses, dt, gapFrames, mPerDeg, opts: none }), now = keyLift({ presses, dt, gapFrames, mPerDeg });
      const what = `now ${(now.pen * 1000).toFixed(1)} mm in at the end, ${(before.pen * 1000).toFixed(1)} before (the stop ${(stop * 1000).toFixed(0)} mm; ${presses} presses, frames of ${Math.round(dt * 1000)} ms, ${mPerDeg * 1000} mm a degree)`;
      assert.ok(Math.max(...before.between, before.pen) > stop + 0.01, `(the fault: ${(Math.max(...before.between, before.pen) * 1000).toFixed(0)} mm in at most; ${what})`);
      assert.ok(now.pen <= stop + o.tolM + 1e-9, what);
      now.between.forEach((pen, k) => assert.ok(pen <= before.between[k] + 1e-9, `before press ${k + 2}: no deeper than before (${(pen * 1000).toFixed(1)} mm, ${(before.between[k] * 1000).toFixed(1)} before; ${what})`));
      assert.ok(Math.abs(now.deg - before.deg) < 1e-9, 'the lift goes as far as the look asks, as before');
      // (a push after the last move comes after the wait and within the time; with six presses the thigh ends past the
      // other limb's end, and nothing is pushed after the last move)
      if (now.afterS > 0) assert.ok(now.afterS >= o.pastStopRestS - 1e-9 && now.afterS <= o.pastStopAfterS + 1e-9, `the last push ${now.afterS.toFixed(2)} s after the last move, after the wait and within the time`);
      if (presses === 3) assert.ok(now.afterS > 0, '(three presses: the last push comes after the last move)');
    }
  }
});

test('LIMB_BLOCK pastStopRestS: a lift that goes on, a step every frame or two, is pushed only as before', () => {
  // (a drag of the view: a step every one or two frames; the still frames between are shorter than the wait)
  for (const [dt, gapFrames] of [[1 / 60, 2], [1 / 30, 2], [1 / 30, 3], [0.05, 2]]) {
    const before = keyLift({ presses: 10, stepDeg: 10.6, dt, gapFrames, opts: { ...o, pastStopAfterS: 0 } }), now = keyLift({ presses: 10, stepDeg: 10.6, dt, gapFrames });
    assert.equal(now.stillPushedM, 0, `nothing is pushed on the still frames between steps (frames of ${Math.round(dt * 1000)} ms, a step every ${gapFrames})`);
    assert.ok(now.pen <= before.pen + 1e-9, 'and once it has stopped, no deeper than before');
  }
});

test('LIMB_BLOCK pastStopAfterS: against a limb that cannot give way nothing changes, and once the time is over nothing more is pushed', () => {
  const now = keyLift({ gives: false }), before = keyLift({ gives: false, opts: { ...o, pastStopAfterS: 0 } });
  assert.equal(now.pushedM, 0, 'it is not moved');
  assert.equal(now.pen, before.pen);
  // 2 s still after the last press against a little more than the time: the other limb ends where it did
  const S = o.pastStopAfterS, dt = 1 / 60;
  const just = keyLift({ dt, tailS: S + 2 * dt }), long = keyLift({ dt, tailS: 2 });
  assert.equal(long.pushedM, just.pushedM, 'nothing is pushed once the time is over');
  assert.equal(long.pen, just.pen);
});

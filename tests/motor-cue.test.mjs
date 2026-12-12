// 8 December 2026 (MOTOR_CUE): which motor area the tutorial's ring stands on in its first two steps, and the sign at
// the picture's edge. Pure part only: the choice among the areas as drawn. Where a press presses an area is asked of
// the game's own pick in the app (tests/browser-tutorial.mjs).
import assert from 'node:assert/strict';
import test from 'node:test';
import { MOTOR_CUE, createMotorCue } from '../scene/src/ns-cue-place.mjs';

const W = 1600, H = 900;
const spot = (key, x, y, more = {}) => ({ key, id: key.split('|')[0], x, y, front: true, ...more });
const all = () => true;

test('an area outside the picture is never rung, though it is the nearest: one inside the picture is', () => {
  const cue = createMotorCue();
  const got = cue.step({ spots: [spot('toes|right', 745, -80), spot('neck|right', 700, 80)], width: W, height: H, near: { x: 745, y: 0 }, takes: all });
  assert.deepEqual({ ...got.ring }, { key: 'neck|right', x: 700, y: 80 });
  assert.equal(got.edge, null);
  assert.equal(cue.state().key, 'neck|right');
});

test('an area is rung only where a press presses it, at its middle and to each side', () => {
  const asked = [];
  // the nearest area lies under a card; the next has the player's own arm over its right half
  const takes = (x, y, s) => { asked.push([s.key, x, y]); return s.key === 'knee|left' ? false : s.key === 'hip|left' ? x <= 300 : true; };
  const cue = createMotorCue();
  const got = cue.step({ spots: [spot('knee|left', 180, 52), spot('hip|left', 300, 150), spot('hand|left', 260, 320)], width: 390, height: 844, near: { x: 190, y: 60 }, takes });
  assert.equal(got.ring.key, 'hand|left');
  assert.deepEqual(asked[0], ['knee|left', 180, 52]);
  const p = MOTOR_CUE.probePx;
  assert.ok(asked.some(a => a[0] === 'hand|left' && a[1] === 260 - p) && asked.some(a => a[0] === 'hand|left' && a[2] === 320 + p));
});

test('the nearest pressable area to the pointer is rung; without a pointer, the nearest to the middle', () => {
  const spots = [spot('a|left', 200, 200), spot('b|left', 800, 400), spot('c|left', 1400, 700)];
  assert.equal(createMotorCue().step({ spots, width: W, height: H, near: { x: 1300, y: 650 }, takes: all }).ring.key, 'c|left');
  assert.equal(createMotorCue().step({ spots, width: W, height: H, near: null, takes: all }).ring.key, 'b|left');
});

test('the rung area keeps the ring while it is pressable and no other is clearly nearer', () => {
  const cue = createMotorCue();
  const a = spot('a|left', 700, 400), b = spot('b|left', 900, 400);
  assert.equal(cue.step({ spots: [a, b], width: W, height: H, near: { x: 760, y: 400 }, takes: all }).ring.key, 'a|left');
  // the pointer is now a little nearer to b: the ring stays
  assert.equal(cue.step({ spots: [a, b], width: W, height: H, near: { x: 820, y: 400 }, takes: all }).ring.key, 'a|left');
  // the pointer is on b, 200 px from a: b is clearly nearer
  assert.equal(cue.step({ spots: [a, b], width: W, height: H, near: { x: 900, y: 405 }, takes: all }).ring.key, 'b|left');
  // b is covered: the ring goes to an area that is pressable
  assert.equal(cue.step({ spots: [a, b], width: W, height: H, near: { x: 900, y: 405 }, takes: (x, y, s) => s.key !== 'b|left' }).ring.key, 'a|left');
});

test('the area that was pressed is preferred for "press it again" while it is pressable', () => {
  const cue = createMotorCue();
  const spots = [spot('toes|right', 300, 300), spot('hand|right', 900, 500), spot('hand|left', 1200, 500)];
  assert.equal(cue.step({ spots, width: W, height: H, near: { x: 310, y: 300 }, prefer: 'hand', takes: all }).ring.key, 'hand|right');
  assert.equal(cue.step({ spots, width: W, height: H, near: { x: 310, y: 300 }, prefer: 'hand', takes: (x, y, s) => s.id !== 'hand' }).ring.key, 'toes|right');
});

// 9 December 2026: in step 2 the app also gives the place where the area was pressed, as a spot of its own; the area's
// own middle can lie under its name or the list of its movements.
test('every place of the pressed area is tried, nearest first: one under the page gives way to the place it was pressed at', () => {
  const cue = createMotorCue();
  const middle = spot('shoulder|left', 700, 300), pressed = spot('shoulder|press', 760, 330, { id: 'shoulder' }), neck = spot('neck|left', 800, 450);
  const underName = (x, y) => Math.hypot(x - 700, y - 300) < 15; // the middle lies under the area's name
  const takes = (x, y, s) => !underName(x, y);
  const got = cue.step({ spots: [middle, pressed, neck], width: W, height: H, prefer: 'shoulder', takes });
  assert.equal(got.ring.key, 'shoulder|press', 'the place it was pressed at, not the neck nearer the middle');
  assert.equal(cue.step({ spots: [middle, pressed, neck], width: W, height: H, prefer: 'shoulder', takes }).ring.key, 'shoulder|press', 'and kept');
  // where both of its places can be pressed, the nearer one to the middle of the picture
  assert.equal(createMotorCue().step({ spots: [middle, pressed, neck], width: W, height: H, prefer: 'shoulder', takes: all }).ring.key, 'shoulder|press');
  assert.equal(createMotorCue().step({ spots: [middle, pressed, neck], width: W, height: H, near: { x: 690, y: 290 }, prefer: 'shoulder', takes: all }).ring.key, 'shoulder|left');
  // the place it was pressed at lies near the area's edge: 5 px to one side is the neighbour, yet a press at that very
  // place presses it (exact), so it is rung
  const edgeOnly = (x, y, sp) => !underName(x, y) && (sp.id !== 'shoulder' || Math.hypot(x - 760, y - 330) < 1 || x < 750);
  const exactPressed = spot('shoulder|press', 760, 330, { id: 'shoulder', exact: true });
  assert.equal(createMotorCue().step({ spots: [middle, pressed, neck], width: W, height: H, prefer: 'shoulder', takes: edgeOnly }).ring.key, 'neck|left', 'not exact: its sides must press it too');
  assert.equal(createMotorCue().step({ spots: [middle, exactPressed, neck], width: W, height: H, prefer: 'shoulder', takes: edgeOnly }).ring.key, 'shoulder|press', 'exact: the place itself is enough');
  // (12 December 2026) the pressed area's place nearest the middle of the picture lies under its name, and the place it
  // was pressed at, further out, can be pressed: that place is rung. A search that stopped at the area's nearest place
  // gave the ring to another area (here the neck's), though the card asks for the same area again.
  const nearMiddle = spot('shoulder|left', 790, 440), farPressed = spot('shoulder|press', 900, 300, { id: 'shoulder' }), neckOut = spot('neck|left', 760, 520);
  const nameOnNear = (x, y) => Math.hypot(x - 790, y - 440) < 15;
  assert.equal(createMotorCue().step({ spots: [nearMiddle, farPressed, neckOut], width: W, height: H, prefer: 'shoulder', takes: (x, y) => !nameOnNear(x, y) }).ring.key, 'shoulder|press', 'the second place of the pressed area, not another area');
});

test('with no area in the picture a sign stands at the edge on the side of the nearest area and points to it', () => {
  const cue = createMotorCue();
  const up = cue.step({ spots: [spot('toes|right', 745, -160), spot('hand|right', 2400, 300)], width: W, height: H, near: { x: 800, y: 450 }, takes: all });
  assert.equal(up.ring, null);
  assert.deepEqual({ ...up.edge, angle: Math.round(up.edge.angle * 100) / 100 }, { key: 'toes|right', x: 745, y: MOTOR_CUE.edgeInsetPx, angle: -1.57 });
  const right = cue.step({ spots: [spot('hand|right', 2400, 300)], width: W, height: H, takes: all });
  assert.deepEqual({ ...right.edge }, { key: 'hand|right', x: W - MOTOR_CUE.edgeInsetPx, y: 300, angle: 0 });
  // an area behind the camera is drawn mirrored through the middle of the picture: the sign points the true way
  const behind = cue.step({ spots: [spot('hand|right', 1900, 450, { front: false })], width: W, height: H, takes: all });
  assert.equal(behind.edge.x, MOTOR_CUE.edgeInsetPx);
  assert.equal(Math.abs(Math.round(behind.edge.angle * 100) / 100), 3.14);
  assert.equal(cue.state().key, null);
});

test('areas in the picture that no press reaches give no ring; a few are tried in a frame, the rest in the following frames', () => {
  const cue = createMotorCue();
  const spots = Array.from({ length: 20 }, (_, i) => spot(`r${i}|left`, 100 + i * 60, 400));
  let asked = 0;
  const none = () => { asked++; return false; };
  assert.equal(cue.step({ spots, width: W, height: H, near: { x: 100, y: 400 }, takes: none }), null);
  assert.equal(asked, MOTOR_CUE.triesPerFrame);
  // only the farthest is pressable: found within a few frames
  let got = null, frames = 0;
  while (!got && frames < 10) { got = cue.step({ spots, width: W, height: H, near: { x: 100, y: 400 }, takes: (x, y, s) => s.key === 'r19|left' }); frames++; }
  assert.equal(got.ring.key, 'r19|left');
  assert.ok(frames <= 4);
});

test('when a full round finds no area in the picture pressable, the sign points from the middle to the nearest of them', () => {
  // a phone held upright with a leg chosen: the brain stands at the top of the picture, behind the card and the names
  const cue = createMotorCue();
  const w = 390, h = 844, spots = [spot('face|left', 270, 70), spot('neck|left', 120, 40)];
  const none = () => false;
  assert.equal(cue.step({ spots, width: w, height: h, takes: none, quiet: true }), null, 'tries while a press is held are not counted');
  assert.equal(cue.step({ spots, width: w, height: h, takes: none, quiet: true }), null);
  const got = cue.step({ spots, width: w, height: h, takes: none });
  assert.equal(got.ring, null);
  assert.equal(got.edge.key, 'face|left', 'the area nearest the middle of the picture');
  // on the line from the middle (195, 422) to the area (270, 70), signGapPx before the area
  const len = Math.hypot(75, 352), t = 1 - MOTOR_CUE.signGapPx / len;
  assert.equal(Math.round(got.edge.x), Math.round(195 + 75 * t));
  assert.equal(Math.round(got.edge.y), Math.round(422 - 352 * t));
  assert.equal(Math.round(got.edge.angle * 100) / 100, Math.round(Math.atan2(-352, 75) * 100) / 100);
  // an area close under the top edge: the sign is no further out than the edge's inset
  const high = createMotorCue().step({ spots: [spot('face|left', 195, 25)], width: w, height: h, takes: none });
  assert.equal(Math.round(high.edge.y), 65);
  const edgy = createMotorCue({ ...MOTOR_CUE, signGapPx: 2 }).step({ spots: [spot('face|left', 195, 25)], width: w, height: h, takes: none });
  assert.equal(Math.round(edgy.edge.y), MOTOR_CUE.edgeInsetPx);
  // an area becomes pressable: the ring again, and the round starts anew afterwards
  assert.equal(cue.step({ spots, width: w, height: h, takes: (x, y, s) => s.key === 'neck|left' }).ring.key, 'neck|left');
  assert.equal(cue.step({ spots: [spot('face|left', 270, 70)], width: w, height: h, takes: none, quiet: true }), null);
});

test('the sign moves in along its line to the first place where nothing of the page lies over it', () => {
  const cue = createMotorCue();
  const w = 390, h = 844;
  // the tutorial's card covers the top of the picture down to y = 124
  const free = (x, y) => y > 124;
  const asked = [];
  const got = cue.step({ spots: [spot('toes|left', 195, -200)], width: w, height: h, takes: all, free: (x, y) => { asked.push(Math.round(y)); return free(x, y); } });
  assert.equal(got.edge.x, 195);
  assert.deepEqual(asked, [30, 54, 78, 102, 126], 'from the edge inwards, signStepPx at a time');
  assert.equal(Math.round(got.edge.y), 126);
  assert.equal(got.edge.angle.toFixed(2), '-1.57', 'it still points up');
  // nowhere free: the place at the edge
  const kept = createMotorCue().step({ spots: [spot('toes|left', 195, -200)], width: w, height: h, takes: all, free: () => false });
  assert.equal(Math.round(kept.edge.y), 30);
  // at most signTries places are asked
  let n = 0;
  createMotorCue().step({ spots: [spot('toes|left', 195, -200)], width: w, height: h, takes: all, free: () => { n++; return false; } });
  assert.equal(n, MOTOR_CUE.signTries);
  // a free() that throws: the place at the edge
  const safe = createMotorCue().step({ spots: [spot('toes|left', 195, -200)], width: w, height: h, takes: all, free: () => { throw new Error('x'); } });
  assert.equal(Math.round(safe.edge.y), 30);
});

test('the sign takes the first place clear of everything, else the first clear of the page\'s cards (12 December 2026)', () => {
  // (free answers 2: clear of everything; 1: clear of the cards and buttons, but on words that let a press through, such
  // as an area label or another mark of the tutorial; 0 or false: under a card)
  const w = 390, h = 844, at = [];
  // under the card down to y = 124, then on a label down to y = 170, then clear
  const level = y => (y <= 124 ? 0 : y <= 170 ? 1 : 2);
  const got = createMotorCue().step({ spots: [spot('toes|left', 195, -200)], width: w, height: h, takes: all, free: (x, y) => { at.push(Math.round(y)); return level(y); } });
  assert.deepEqual(at, [30, 54, 78, 102, 126, 150, 174], 'it goes on past the first place on words');
  assert.equal(Math.round(got.edge.y), 174, 'the first place clear of everything');
  // no place clear of everything within signTries: the first place clear of the cards, as before the labels counted
  const onWords = createMotorCue().step({ spots: [spot('toes|left', 195, -200)], width: w, height: h, takes: all, free: (x, y) => (y <= 124 ? 0 : 1) });
  assert.equal(Math.round(onWords.edge.y), 126);
  // true is clear of everything, as before
  const plain = createMotorCue().step({ spots: [spot('toes|left', 195, -200)], width: w, height: h, takes: all, free: (x, y) => y > 124 });
  assert.equal(Math.round(plain.edge.y), 126);
});

test('no spots, no size or no pick: nothing is shown', () => {
  const cue = createMotorCue();
  assert.equal(cue.step({ spots: [], width: W, height: H, takes: all }), null);
  assert.equal(cue.step({ spots: [spot('a|left', 10, 10)], width: 0, height: 0, takes: all }), null);
  assert.equal(cue.step({ spots: [spot('a|left', 100, 100)], width: W, height: H }), null);
});

// (areas as drawn: a press presses the area up to `half` px from its middle)
const sized = half => (x, y, s) => Math.abs(x - s.x) <= half[s.key] && Math.abs(y - s.y) <= half[s.key];

test('an area with room for the whole ring is rung before a narrower one that is nearer', () => {
  // the throat's area is 16 px wide as drawn and nearest the pointer; the hand's is 40 px wide
  const spots = [spot('throat|right', 727, 418), spot('hand|right', 640, 300)];
  const cue = createMotorCue();
  const got = cue.step({ spots, width: W, height: H, near: { x: 735, y: 416 }, takes: sized({ 'throat|right': 8, 'hand|right': 20 }) });
  assert.equal(got.ring.key, 'hand|right');
  assert.ok(MOTOR_CUE.roomPx > MOTOR_CUE.probePx && MOTOR_CUE.roomPx <= 15, 'room is asked up to near the ring\'s own 15 px');
});

test('with only narrower areas in the picture, the nearest of them is rung after a full round', () => {
  const half = {}, spots = [];
  for (let i = 0; i < 9; i++) { const key = `n${i}|left`; half[key] = 8; spots.push(spot(key, 300 + i * 100, 400)); }
  const cue = createMotorCue();
  const frame = () => cue.step({ spots, width: W, height: H, near: { x: 610, y: 400 }, takes: sized(half) });
  assert.equal(frame(), null, 'the first frame tries some of them and finds none with room');
  const got = frame();
  assert.equal(got.ring.key, 'n3|left', 'the nearest to the pointer');
  assert.equal(got.edge, null);
  assert.equal(frame().ring.key, 'n3|left', 'and it keeps the ring');
});

test('a narrower area gives the ring to the first area found with room', () => {
  const half = { 'a|left': 8, 'b|left': 8, 'c|left': 8 };
  const spots = [spot('a|left', 600, 400), spot('b|left', 800, 400), spot('c|left', 1000, 400)];
  const cue = createMotorCue();
  const frame = () => cue.step({ spots, width: W, height: H, near: { x: 610, y: 400 }, takes: sized(half) });
  assert.equal(frame().ring.key, 'a|left', 'three areas are one round: the nearest narrower one');
  half['c|left'] = 20;   // the brain was turned: this area is now drawn wide
  let got = null;
  for (let i = 0; i < 3 && !(got && got.ring.key === 'c|left'); i++) got = frame();
  assert.equal(got.ring.key, 'c|left');
  half['b|left'] = 11;
  assert.equal(frame().ring.key, 'c|left', 'a narrower area that is nearer does not take it back');
});

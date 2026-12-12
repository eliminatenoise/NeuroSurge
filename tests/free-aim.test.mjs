// 24 November 2026 (FREE_AIM, DESIGN-DECISIONS section 206): with the pointer free the pointer is the aim; the last
// thing the player moved wins (ns-app aimStep), and the tip keeps an area's or a muscle's own words under the pointer.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FREE_AIM, aimStep, HINT_ROW, hintLift } from '../scene/src/ns-app.mjs';
import { quietTipModel, tipSides, TIP_SLIDE_GAP, TIP_SLIDE_MAX } from '../scene/src/ns-quiet.mjs';

const W = 1600, H = 900;
const at = (x, y, timeMs) => ({ x, y, timeMs });
/** Runs frames through aimStep, 16 ms apart; each frame gives only what changes (rest: n = n more frames of nothing). */
function run(frames) {
  let seen = null, cur = { pointer: null, lookMs: null, yaw: 0, pitch: -0.445, free: true, width: W, height: H, busy: false, down: false, gazeArea: null, clicked: false }, t = 0;
  const out = [];
  for (const f of frames) {
    const { rest = 0, ...change } = f;
    cur = { ...cur, clicked: false, ...change };
    for (let k = 0; k <= rest; k++) { t += 16; const r = aimStep(seen, { ...cur, nowMs: t }); seen = r.seen; if (k === rest) out.push(r); cur = { ...cur, clicked: false }; }
  }
  return out;
}

test('the rule is on, and off it leaves the crosshair as the only aim', () => {
  assert.equal(FREE_AIM.on, true);
  assert.ok(FREE_AIM.restMs >= 60 && FREE_AIM.restMs <= 200, 'the rest is short: it is the time a hand takes to stop');
  const [a] = run([{ pointer: at(550, 120, 10), on: false }]);
  assert.equal(a.pointer, false);
  assert.deepEqual([a.x, a.y], [W / 2, H / 2]);
});

test('before the pointer is known the crosshair at the middle of the picture is the aim', () => {
  const [a] = run([{}]);
  assert.equal(a.pointer, false);
  assert.deepEqual([a.x, a.y], [800, 450]);
  assert.equal(a.silent, false);
  assert.equal(a.arrivedFrom, undefined);
  assert.equal(a.ms, null);
});

test('a free pointer that moves over the picture takes the aim at its own place; what it rests on is met as an arrival', () => {
  const [, a, b, c] = run([{}, { pointer: at(550, 120, 100) }, { rest: 4, gazeArea: 'rh_middle' }, { rest: 3 }]);
  assert.equal(a.pointer, true);
  assert.deepEqual([a.x, a.y], [550, 120]);
  assert.equal(a.silent, true, 'on its way the pointer names what it crosses and switches nothing on');
  assert.equal(a.ms, 100, 'the pointer\'s move as the aim is a look of the player\'s own');
  assert.equal(b.pointer, true, 'a resting pointer keeps the aim');
  assert.equal(b.silent, true, 'not yet rested for restMs (80 ms)');
  assert.equal(c.silent, false, 'rested');
  // the frame it has rested: an arrival from the area the activity had before the move (none)
  const frames = run([{}, { pointer: at(550, 120, 100) }, { gazeArea: 'rh_middle' }, {}, {}, {}, {}, {}, {}, {}]);
  const arrivals = frames.filter(f => f.arrivedFrom !== undefined);
  assert.equal(arrivals.length, 1, 'one frame tells the activity');
  assert.equal(arrivals[0].arrivedFrom, null, 'it came from no area: the area it rests on switches on');
  assert.equal(arrivals[0].silent, false);
  assert.equal(frames.at(-1).arrivedFrom, undefined, 'a pointer that stays rested tells nothing more');
});

test('a sweep across the strip switches nothing on; the area it stops on does', () => {
  const sweep = [{}];
  for (let i = 0; i <= 17; i++) sweep.push({ pointer: at(420 + i * 20, 150, 100 + i * 16), gazeArea: `area_${i}` });
  const moving = run(sweep).slice(1);
  assert.ok(moving.every(f => f.pointer && f.silent && f.arrivedFrom === undefined), 'every frame of the sweep is silent');
  const stopped = run([...sweep, { rest: 7 }]).at(-1);
  // (the last frames: rested; the arrival was told on the first rested frame)
  assert.equal(stopped.silent, false);
  const all = []; { let seen = null, t = 0, cur = { pointer: null, lookMs: null, yaw: 0, pitch: 0, free: true, width: W, height: H };
    { t += 16; const r = aimStep(seen, { ...cur, nowMs: t }); seen = r.seen; }
    for (let i = 0; i <= 17; i++) { t += 16; const r = aimStep(seen, { ...cur, pointer: at(420 + i * 20, 150, t), gazeArea: i ? `area_${i - 1}` : null, nowMs: t }); seen = r.seen; all.push(r); }
    const last = at(760, 150, t);
    for (let k = 0; k < 10; k++) { t += 16; const r = aimStep(seen, { ...cur, pointer: last, gazeArea: 'area_17', nowMs: t }); seen = r.seen; all.push(r); } }
  const told = all.filter(f => f.arrivedFrom !== undefined);
  assert.equal(told.length, 1);
  assert.equal(told[0].arrivedFrom, null, 'it crossed other areas on the way: where it stops is a new arrival');
});

test('small moves within the area the pointer rests on start nothing; leaving it and coming back starts it again', () => {
  // rested on A; a 10 px move within A, rested again: arrivedFrom A (the activity starts nothing for the same area)
  const within = run([{}, { pointer: at(550, 120, 100) }, { gazeArea: 'A', rest: 9 }, { pointer: at(560, 122, 400) }, { rest: 9 }]);
  const frames = (() => { let seen = null, t = 0; const cur = { lookMs: null, yaw: 0, pitch: 0, free: true, width: W, height: H }; const out = [];
    const step = (pointer, gazeArea) => { t += 16; const r = aimStep(seen, { ...cur, pointer, gazeArea, nowMs: t }); seen = r.seen; out.push(r); };
    const p1 = at(550, 120, 100), p2 = at(560, 122, 400);
    step(null, null); step(p1, null); for (let k = 0; k < 9; k++) step(p1, 'A'); step(p2, 'A'); for (let k = 0; k < 9; k++) step(p2, 'A');
    return out; })();
  const told = frames.filter(f => f.arrivedFrom !== undefined);
  assert.deepEqual(told.map(f => f.arrivedFrom), [null, 'A'], 'the second rest came from A and never left it');
  assert.equal(within.at(-1).silent, false);
  // off A onto nothing and back onto A: a new arrival
  const back = (() => { let seen = null, t = 0; const cur = { lookMs: null, yaw: 0, pitch: 0, free: true, width: W, height: H }; const out = [];
    const step = (pointer, gazeArea) => { t += 16; const r = aimStep(seen, { ...cur, pointer, gazeArea, nowMs: t }); seen = r.seen; out.push(r); };
    const p1 = at(550, 120, 100), away = at(900, 700, 300), p3 = at(552, 121, 500);
    step(null, null); step(p1, null); for (let k = 0; k < 9; k++) step(p1, 'A'); step(away, 'A'); step(away, null); step(p3, null); for (let k = 0; k < 9; k++) step(p3, 'A');
    return out; })();
  assert.deepEqual(back.filter(f => f.arrivedFrom !== undefined).map(f => f.arrivedFrom), [null, null]);
});

test('a click needs no rest, and no arrival follows it', () => {
  const frames = (() => { let seen = null, t = 0; const cur = { lookMs: null, yaw: 0, pitch: 0, free: true, width: W, height: H }; const out = [];
    const step = (pointer, gazeArea, more = {}) => { t += 16; const r = aimStep(seen, { ...cur, pointer, gazeArea, nowMs: t, ...more }); seen = r.seen; out.push(r); };
    const p = at(550, 120, 100);
    step(null, null); step(p, null); step(p, 'A', { down: true }); step(p, 'A', { clicked: true }); for (let k = 0; k < 9; k++) step(p, 'A');
    return out; })();
  assert.equal(frames[3].silent, false, 'the frame of the click is not silent: the click presses what is under the pointer');
  assert.ok(frames.every(f => f.arrivedFrom === undefined), 'the click took the area: the rest that follows tells nothing');
});

test('a captured pointer, a pointer outside the picture and a paused game leave the aim at the crosshair', () => {
  assert.equal(run([{}, { pointer: at(550, 120, 100), free: false }])[1].pointer, false);
  assert.equal(run([{}, { pointer: at(-4, 120, 100) }])[1].pointer, false);
  assert.equal(run([{}, { pointer: at(550, 901, 100) }])[1].pointer, false);
  assert.equal(run([{}, { pointer: at(NaN, 120, 100) }])[1].pointer, false);
});

test('a look the player turns (a drag on empty space) puts the aim at the crosshair until the pointer next moves', () => {
  const r = run([{}, { pointer: at(1300, 300, 100), rest: 9 },
    // the drag: the pointer and the look change in the same frames
    { pointer: at(1280, 308, 116), lookMs: 116, yaw: 0.08, pitch: -0.48, down: true },
    { pointer: at(1260, 316, 132), lookMs: 132, yaw: 0.16, pitch: -0.51, down: true },
    { down: false },                 // released; nothing moves
    { pointer: at(1262, 316, 400) }, // the pointer moves again
  ]);
  assert.equal(r[1].pointer, true);
  assert.equal(r[2].pointer, false, 'the look moved last');
  // (25 November 2026, section 213: it was not silent, "a look the player turned is a look", and a drag across the strip
  // switched on what the mark crossed)
  assert.equal(r[2].silent, true, 'while the button is down the mark starts nothing');
  assert.equal(r[3].silent, true);
  assert.equal(r[4].silent, false, 'the button is up');
  assert.equal(r[3].pointer, false);
  assert.equal(r[4].pointer, false, 'the released pointer has not moved since the look did');
  assert.deepEqual([r[4].x, r[4].y], [800, 450]);
  assert.equal(r[5].pointer, true);
  assert.equal(r[5].ms, 400);
  assert.ok(r[4].ms === 132, 'while the crosshair aims the time is the look\'s own');
});

test('an arrow key\'s step (the game sets the look) puts the aim at the crosshair from the next frame', () => {
  const r = run([{}, { pointer: at(550, 120, 100), rest: 9 }, { yaw: 0.35, pitch: -0.37 }, {}, { pointer: at(551, 120, 900) }]);
  assert.equal(r[2].pointer, false);
  assert.equal(r[2].silent, false, 'the key\'s look is the player\'s: the area it lands on is met, not recorded silently');
  assert.equal(r[3].pointer, false);
  assert.equal(r[2].ms, 100, 'the player\'s aim time does not move back when the crosshair takes over');
  assert.equal(r[3].ms, 100);
  assert.equal(r[4].pointer, true);
  assert.equal(r[4].ms, 900);
});

test('while a button is down the aiming pointer records silently; the release is not silent', () => {
  const r = run([{}, { pointer: at(550, 120, 100), rest: 9 }, { down: true }, { pointer: at(552, 121, 150) }, { down: false }]);
  assert.equal(r[2].pointer, true);
  assert.equal(r[2].silent, true);
  assert.equal(r[3].pointer, true, 'a drag that turns the brain moves the pointer, not the look: the pointer stays the aim');
  assert.equal(r[3].silent, true);
  assert.equal(r[4].pointer, true);
  assert.equal(r[4].silent, false, 'the click at the release presses what is under the pointer');
});

test('Space, a hold or a carry gives the aim to the crosshair at once, silently; so does the pointer leaving', () => {
  const sp = run([{}, { pointer: at(550, 120, 100), rest: 9 }, { busy: true }, {}, { busy: false }]);
  assert.equal(sp[2].pointer, false);
  assert.equal(sp[2].silent, true, 'nothing at the crosshair switches on because Space was pressed');
  assert.equal(sp[3].silent, false, 'only the frame of the change is silent');
  assert.equal(sp[4].pointer, true, 'after the hold the resting pointer is the aim again');
  const out = run([{}, { pointer: at(550, 120, 100), rest: 9 }, { pointer: null }, {}]);
  assert.equal(out[2].pointer, false);
  assert.equal(out[2].silent, true);
  assert.equal(out[3].silent, false);
});

test('the tip: a named part can carry the Space line as its second line', () => {
  const muscle = quietTipModel({ pick: { name: 'biceps brachii', kind: 'muscle' }, color: '#19a0c8' });
  assert.equal(muscle.title, 'Biceps brachii');
  assert.equal(muscle.hint, undefined);
  const area = quietTipModel({ area: { id: 'rh_elbow', plainLabel: 'Left elbow', actions: [] }, moves: [], hint: 'Bend left elbow' });
  assert.equal(area.kind, 'area');
  assert.equal(area.hint, 'Bend left elbow');
});

// 24 November 2026 (DESIGN-DECISIONS section 208): a press with the free pointer is the pointer's own act
test('a new press with the free pointer takes the aim back from the crosshair without the mouse moving', () => {
  const frames = (() => { let seen = null, t = 0; const cur = { lookMs: null, free: true, width: W, height: H }; const out = [];
    const step = more => { t += 16; const r = aimStep(seen, { ...cur, nowMs: t, ...more }); seen = r.seen; out.push(r); };
    const p = at(550, 120, 100), look0 = { yaw: 0, pitch: -0.445 }, look1 = { yaw: 0.35, pitch: -0.37 };
    step({ pointer: null, ...look0, pressSeq: null });            // 0
    step({ pointer: p, ...look0, pressSeq: null });               // 1 the pointer aims
    for (let k = 0; k < 8; k++) step({ pointer: p, ...look0, pressSeq: null, gazeArea: 'A' });
    step({ pointer: p, ...look1, pressSeq: null, gazeArea: 'A' }); // 10 an arrow key placed the look
    step({ pointer: p, ...look1, pressSeq: null, gazeArea: 'B' }); // 11
    step({ pointer: p, ...look1, pressSeq: 1, down: true, gazeArea: 'B' }); // 12 the press, the mouse still
    step({ pointer: p, ...look1, pressSeq: 1, down: false, clicked: true, gazeArea: 'A' }); // 13 the release: its click
    step({ pointer: p, ...look1, pressSeq: 1, gazeArea: 'A' });   // 14
    return out; })();
  assert.equal(frames[10].pointer, false, 'the key put the aim at the crosshair');
  assert.equal(frames[11].pointer, false);
  assert.equal(frames[12].pointer, true, 'the press is at the pointer: the pointer is the aim');
  assert.equal(frames[12].silent, true, 'silently while the button is down');
  assert.equal(frames[13].pointer, true);
  assert.equal(frames[13].silent, false, 'the click at the release presses what is under the pointer');
  assert.equal(frames[13].arrivedFrom, undefined, 'and no arrival follows the click');
  assert.equal(frames[14].arrivedFrom, undefined);
  // a press that starts a drag of the view: the look moves after it, so the crosshair aims during the drag
  const drag = (() => { let seen = null, t = 0; const out = []; const step = more => { t += 16; const r = aimStep(seen, { free: true, width: W, height: H, lookMs: null, yaw: 0, pitch: 0, nowMs: t, ...more }); seen = r.seen; out.push(r); };
    const p = at(1300, 300, 100);
    step({ pointer: null, pressSeq: null }); step({ pointer: p, pressSeq: null });
    step({ pointer: p, pressSeq: 1, down: true });
    step({ pointer: at(1280, 308, 132), pressSeq: 1, down: true, lookMs: 132, yaw: 0.08, pitch: -0.03 });
    return out; })();
  assert.equal(drag[2].pointer, true);
  assert.equal(drag[3].pointer, false, 'the look moved last');
  // with the pointer captured there is no free press (pressSeq null): nothing changes
  const cap = aimStep(null, { pointer: null, free: false, width: W, height: H, pressSeq: null });
  assert.equal(cap.pointer, false);
});

// 24 November 2026 (HINT_ROW, DESIGN-DECISIONS section 207): the limb buttons' bar stands clear of the hint under the picture
test('the limb bar is raised by exactly what the hint reaches into its space, plus the gap', () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom });
  assert.equal(HINT_ROW.on, true);
  // the measured boxes on main: 1280x720 (5 px into the bar), 800x600 (two lines over the buttons), 1600x900
  assert.equal(hintLift(box(434, 681, 846, 706), box(437, 644, 843, 686)), 686 + HINT_ROW.gapPx - 681);
  assert.equal(hintLift(box(200, 546, 600, 586), box(197, 524, 603, 566)), 566 + HINT_ROW.gapPx - 546);
  assert.equal(hintLift(box(594, 861, 1006, 886), box(597, 824, 1003, 866)), 866 + HINT_ROW.gapPx - 861);
  // a hint already well under the bar, beside it, or above it raises nothing
  assert.equal(hintLift(box(434, 700, 846, 725), box(437, 644, 843, 686)), 0);
  assert.equal(hintLift(box(900, 681, 1200, 706), box(437, 644, 843, 686)), 0);
  assert.equal(hintLift(box(434, 600, 846, 625), box(437, 644, 843, 686)), 0);
  // no hint, no bar, the rule off
  assert.equal(hintLift(null, box(437, 644, 843, 686)), 0);
  assert.equal(hintLift(box(0, 0, 0, 0), box(437, 644, 843, 686)), 0);
  assert.equal(hintLift(box(434, 681, 846, 706), box(437, 644, 843, 686), { on: false, gapPx: 6 }), 0);
});

// 24 November 2026 (DESIGN-DECISIONS section 207): the tip beside the pointer keeps off the tutorial's card
test('the tip keeps off the tutorial card: another side where one is clear, else a short slide past it', () => {
  const card = { x0: 16, y0: 14, x1: 308, y1: 94 }, P = { width: 800, height: 600, tipW: 158, tipH: 68, card };
  // measured at 800x600: the pointer at (260, 70) on the ring finger's area, the tip opening to its left, 6 px under the card
  const slid = tipSides({ ...P, x: 260, y: 70, side: 'left' });
  assert.deepEqual(slid, { right: true, low: false, dy: 94 + TIP_SLIDE_GAP - (70 + 18) });
  // the slid box is clear of the card and inside the picture
  assert.ok(70 + 18 + slid.dy >= card.y1 + TIP_SLIDE_GAP);
  // a tip that clears the card anyway is left alone, with no dy
  assert.deepEqual(tipSides({ ...P, x: 500, y: 200 }), { right: false, low: false });
  assert.deepEqual(tipSides({ ...P, x: 260, y: 90, side: 'left' }), { right: true, low: false });
  // right of the card with room: the other side is taken before any slide
  assert.deepEqual(tipSides({ ...P, x: 300, y: 40, side: 'left' }), { right: false, low: false });
  // a card so tall that a slide past it would carry the tip far from its point: no slide past it. (Hunt of update 78,
  // finding 9: this said "the usual place". Where no place within TIP_SLIDE_MAX is clear, the tip now takes the place
  // within that reach that covers least, slid off the window's edge as well: here the place above the pointer, 28 px
  // down to 2 px from the top edge, which lies under 4816 px2 of the card where the usual place lay under 5848.)
  const tall = { x0: 16, y0: 14, x1: 308, y1: 400 };
  assert.deepEqual(tipSides({ ...P, card: tall, x: 200, y: 60 }), { right: false, low: true, dy: 28 });
  assert.ok(400 + TIP_SLIDE_GAP - (60 + 18) > TIP_SLIDE_MAX);
  // the hand's box alone never slides the tip (it can be large): as before, the usual side when no side is clear
  const hand = { x0: 0, y0: 0, x1: 800, y1: 600 };
  assert.deepEqual(tipSides({ ...P, card: null, avoid: hand, x: 260, y: 70, side: 'left' }), { right: true, low: false });
  // both in the way: clear of the card first (the card is drawn over the tip; the hand is under it). (A review: and off
  // the hand where a slide finds such a place: this was the slide under the card, { right: true, low: false, dy: 12 },
  // which lies on the hand; now the place above right of the pointer, slid past the card's right edge, clear of both.)
  const both = tipSides({ ...P, avoid: { x0: 60, y0: 96, x1: 400, y1: 300 }, x: 260, y: 70, side: 'left' });
  assert.deepEqual(both, { right: false, low: true, dx: 32, dy: 22 });
  assert.equal(260 + 22 + both.dx, card.x1 + TIP_SLIDE_GAP, 'just past the card');
  assert.ok(70 - 18 - 68 + both.dy + 68 <= 96, 'above the hand');
  // with no place off the hand, the slide under the card, as before
  assert.deepEqual(tipSides({ ...P, avoid: { x0: 0, y0: 0, x1: 800, y1: 600 }, x: 260, y: 70, side: 'left' }), { right: true, low: false, dy: 12 });
  // without the tip's size nothing can be judged
  assert.deepEqual(tipSides({ ...P, tipW: 0, tipH: 0, x: 260, y: 70, side: 'left' }), { right: true, low: false });
});

// 25 November 2026 (DESIGN-DECISIONS section 209; a hunt of update 73)
test('the tip opens the other way when it would run past the right or bottom edge, and keeps off several cards', () => {
  // finding 9, measured at 800x600: the pointer at x 544 to 576 with a 230 px tip ran up to 22 px past the right edge
  assert.deepEqual(tipSides({ x: 560, y: 136, width: 800, height: 600, tipW: 230, tipH: 44 }), { right: true, low: false });
  assert.deepEqual(tipSides({ x: 540, y: 136, width: 800, height: 600, tipW: 230, tipH: 44 }), { right: false, low: false }, 'it fits: as before');
  assert.deepEqual(tipSides({ x: 300, y: 395, width: 800, height: 600, tipW: 150, tipH: 200 }), { right: false, low: true }, 'a tall tip near the bottom opens upward');
  assert.deepEqual(tipSides({ x: 100, y: 136, width: 800, height: 600, tipW: 900, tipH: 44 }), { right: false, low: false }, 'a tip wider than the room on either side stays as it was');
  // finding 5: the information card in the corner and the tutorial card are both kept off
  const prompt = { x0: 16, y0: 14, x1: 308, y1: 94 }, info = { x0: 638, y0: 373, x1: 788, y1: 584 };
  const P = { width: 800, height: 600, tipW: 158, tipH: 68, card: [prompt, info] };
  const nearInfo = tipSides({ ...P, x: 500, y: 400 });
  const boxOf = (x, y, r) => ({ x0: r.right ? x - 22 - 158 : x + 22, y0: (r.low ? y - 18 - 68 : y + 18) + (r.dy || 0), x1: r.right ? x - 22 : x + 22 + 158, y1: (r.low ? y - 18 : y + 18 + 68) + (r.dy || 0) });
  const hit = (b, a) => b.x0 < a.x1 && b.x1 > a.x0 && b.y0 < a.y1 && b.y1 > a.y0;
  assert.equal(hit(boxOf(500, 400, nearInfo), info), false, `clear of the information card: ${JSON.stringify(nearInfo)}`);
  assert.deepEqual(tipSides({ ...P, x: 260, y: 70, side: 'left' }), { right: true, low: false, dy: 12 }, 'the tutorial card still slides the tip');
  assert.deepEqual(tipSides({ ...P, card: [null, undefined], x: 500, y: 400 }), { right: false, low: false }, 'no boxes: as before');
});

test('the aim says while the pointer travels (the Space line alone waits for a rest)', () => {
  let seen = null, t = 0; const out = [];
  const step = more => { t += 16; const r = aimStep(seen, { free: true, width: W, height: H, lookMs: null, yaw: 0, pitch: 0, nowMs: t, ...more }); seen = r.seen; out.push(r); };
  step({ pointer: null });
  for (let i = 0; i < 5; i++) step({ pointer: at(400 + i * 20, 150, 100 + i * 16) });
  const p = at(480, 150, 200);
  for (let i = 0; i < 10; i++) step({ pointer: p });
  assert.ok(out.slice(1, 6).every(f => f.pointer && f.travelling === true));
  assert.equal(out.at(-1).travelling, false, 'rested');
  assert.equal(out[0].travelling, false, 'the crosshair never travels');
});

// 25 November 2026 (section 211): the pointer parked on a card or outside the window after it was the aim
test('away: the pointer moved last and is off the picture; an arrow key or a look ends it', () => {
  const [start, on, parked, stays, key, back] = run([
    {},
    { pointer: at(550, 120, 100), rest: 8 },
    { pointer: null },             // onto a card: the picture's element is left
    { rest: 30 },
    { lookMs: 900, yaw: 0.2 },     // an arrow key steps the look
    { pointer: at(600, 300, 1500) }
  ]);
  assert.equal(start.away, false, 'before the pointer ever moved the mark in the middle is the aim');
  assert.equal(on.away, false);
  assert.equal(parked.pointer, false);
  assert.equal(parked.away, true);
  assert.equal(parked.silent, true, 'the mark takes the aim back silently');
  assert.equal(stays.away, true, 'for as long as nothing else is moved');
  assert.deepEqual([stays.x, stays.y], [W / 2, H / 2]);
  assert.equal(key.away, false, 'the look moved last: the mark is the aim');
  assert.equal(back.away, false);
  assert.equal(back.pointer, true);
});

test('away: not while captured, not while Space or a drag has the pointer, not with the rule off', () => {
  const [, , captured] = run([{}, { pointer: at(550, 120, 100), rest: 8 }, { pointer: null, free: false }]);
  assert.equal(captured.away, false);
  const [, , busy] = run([{}, { pointer: at(550, 120, 100), rest: 8 }, { busy: true }]);
  assert.equal(busy.away, false);
  const [, , off] = run([{}, { pointer: at(550, 120, 100), rest: 8, on: false }, { pointer: null, on: false }]);
  assert.equal(off.away, false);
  // outside the window's picture counts like a card
  const [, , out] = run([{}, { pointer: at(550, 120, 100), rest: 8 }, { pointer: at(-5, 300, 400) }]);
  assert.equal(out.pointer, false);
  assert.equal(out.away, true);
});

test('a tip that opens to the left of its point must fit there: else it opens to the right (section 211)', () => {
  // an area of the brain's right half asks for the left side from 0.3 of the width on; at x 244 of 800 a 223 px tip does not fit
  const a = tipSides({ x: 244, y: 124, width: 800, height: 600, side: 'left', tipW: 223, tipH: 68 });
  assert.equal(a.right, false);
  // where it fits on the left it stays there
  const b = tipSides({ x: 300, y: 124, width: 800, height: 600, side: 'left', tipW: 223, tipH: 68 });
  assert.equal(b.right, true);
  // fits on neither side: the usual side, as before
  const c = tipSides({ x: 244, y: 124, width: 400, height: 600, side: 'left', tipW: 223, tipH: 68 });
  assert.equal(c.right, true);
  // near the bottom a tip opens upward unless it would run past the top and fits below
  const d = tipSides({ x: 100, y: 60, width: 800, height: 80, tipW: 100, tipH: 50 });
  assert.equal(d.low, true, 'fits neither above nor below: the usual one');
  const e = tipSides({ x: 100, y: 75, width: 800, height: 100, tipW: 100, tipH: 60 });
  assert.equal(e.low, true, 'no room below either');
  // without a size nothing changes
  const f = tipSides({ x: 244, y: 124, width: 800, height: 600, side: 'left' });
  assert.equal(f.right, true);
});

test('with no place clear of every box the tip takes the place that covers least; a card weighs more than words (section 211)', () => {
  // the usual place lies under a card (weight 4); the only other place inside the picture lies on a few words (weight 1)
  const cardBox = { x0: 16, y0: 14, x1: 240, y1: 106, weight: 4 }, words = { x0: 232, y0: 111, x1: 364, y1: 129 };
  const r = tipSides({ x: 330, y: 48, width: 800, height: 600, side: 'left', tipW: 223, tipH: 44, card: [cardBox, words] });
  // left of the point: x 85..308, y 66..110 (under the card); right of it: x 352..575, y 66..110 (clear of both)
  assert.equal(r.right, false);
  // nothing clear: both sides blocked by cards of equal weight -> the smaller overlap wins
  const big = { x0: 0, y0: 0, x1: 320, y1: 200, weight: 4 }, small = { x0: 340, y0: 60, x1: 380, y1: 120, weight: 4 };
  const q = tipSides({ x: 330, y: 48, width: 800, height: 140, side: 'left', tipW: 223, tipH: 44, card: [big, small] });
  assert.equal(q.right, false, 'the right side covers 28 x 44 px of the small card, the left side 223 x 44 px of the big one');
  // a tie keeps the usual place
  const t = tipSides({ x: 400, y: 48, width: 800, height: 120, tipW: 100, tipH: 44, card: [{ x0: 0, y0: 0, x1: 800, y1: 120 }] });
  assert.deepEqual(t, { right: false, low: false });
});

test('a drag of the view with the free pointer: the middle mark has the aim and starts nothing until the button is up (section 213)', () => {
  const frames = [{}, { pointer: at(1500, 300, 100), rest: 8 }, { down: true, pressSeq: 1 }];
  // the drag: the pointer and the look both move, the button stays down; the mark crosses two areas
  for (let i = 1; i <= 8; i++) frames.push({ pointer: at(1500 - i * 12, 300, 300 + i * 16), lookMs: 300 + i * 16, yaw: i * 0.02, gazeArea: i < 5 ? 'lh_neck' : 'lh_brow' });
  frames.push({ down: false }, { rest: 12 });
  const out = run(frames);
  const drag = out.slice(3, 11), up = out[11], later = out[12];
  for (const f of drag) {
    assert.equal(f.pointer, false, 'the look moved last: the mark in the middle is the aim');
    assert.equal(f.silent, true, 'and it switches nothing on while the button is down');
    assert.equal(f.arrivedFrom, undefined);
    assert.equal(f.away, false);
  }
  assert.equal(up.pointer, false);
  assert.equal(up.arrivedFrom, undefined, 'letting go is no arrival: the area the mark stopped on stays off');
  assert.equal(later.silent, false);
  assert.equal(later.arrivedFrom, undefined);
  // captured, or the rule off: as before
  const cap = run([{}, { free: false, down: true, lookMs: 50, yaw: 0.1 }]);
  assert.equal(cap[1].silent, false);
  const off = run([{}, { on: false, down: true, lookMs: 50, yaw: 0.1 }]);
  assert.equal(off[1].silent, false);
});

// 25 November 2026 (section 215): the hint's place in a window taller than wide
test('in a tall window the hint stands a gap above the highest card of the lower part, or keeps its own place when there is none', async () => {
  const { PORTRAIT_HINT, portraitHintPlace } = await import('../scene/src/ns-app.mjs');
  assert.equal(PORTRAIT_HINT.on, true);
  assert.deepEqual(portraitHintPlace(584, 700, 900), { left: 12, bottom: 900 - 584 + PORTRAIT_HINT.gapPx, maxWidth: 676, align: 'left' });
  assert.equal(portraitHintPlace(Infinity, 700, 900), null, 'no card in the lower part: the style sheet\'s place');
  assert.equal(portraitHintPlace(NaN, 700, 900), null);
  assert.equal(portraitHintPlace(950, 700, 900), null, 'a card below the window is no card');
  assert.equal(portraitHintPlace(584, 0, 900), null);
  assert.ok(portraitHintPlace(551.4, 720, 800).bottom === Math.round(800 - 551.4 + PORTRAIT_HINT.gapPx));
});

// 8 December 2026 (a play-test on phones): the hint keeps clear of the touch set's buttons
test('in a tall window with the touch set the hint keeps clear of the buttons: lifted over them, or beside them where that would cover the middle mark', async () => {
  const { portraitHintFit, portraitHintPlace, PORTRAIT_HINT } = await import('../scene/src/ns-app.mjs');
  const groups = (W, H) => [{ x0: 6, x1: 100, y0: H - 222 }, { x0: W - 129.6, x1: W - 6, y0: H - 270 }]; // (the two groups as laid out)
  const lifted = y => ({ top: y - PORTRAIT_HINT.touchGapPx + PORTRAIT_HINT.gapPx, left: NaN, maxWidth: NaN });
  // 360x640: the band begins at 640 - 12 - 0.36 * 640 = 397.6 and View and Pause at 370
  assert.deepEqual(portraitHintFit(Infinity, 397.6, 360, 640, groups(360, 640)), lifted(370), 'no card: over the buttons, not at the band');
  assert.equal(portraitHintPlace(lifted(370).top, 360, 640).bottom, 640 - 370 + PORTRAIT_HINT.touchGapPx, 'the hint ends 2 px above the buttons');
  assert.deepEqual(portraitHintFit(378, 397.6, 360, 640, groups(360, 640)), lifted(370), 'a card whose top is under the buttons\' top: the same place');
  assert.deepEqual(portraitHintFit(300, 397.6, 360, 640, groups(360, 640)), { top: 300, left: NaN, maxWidth: NaN }, 'a card that begins well above the buttons: the card, as before');
  assert.deepEqual(portraitHintFit(Infinity, 428.9, 375, 667, groups(375, 667)), lifted(397));
  // 320x568: lifted, the hint (y 256-296) would cover the middle mark (y 273-295): beside View and Pause instead
  assert.deepEqual(portraitHintFit(Infinity, 351.5, 320, 568, groups(320, 568)), { top: 350, left: 12, maxWidth: 172 }, 'above Out and In (y 346), left of View (x 190)');
  assert.deepEqual(portraitHintFit(306, 351.5, 320, 568, groups(320, 568)), { top: 306, left: 12, maxWidth: 172 }, 'with a card: above the card, left of View');
  assert.deepEqual(portraitHintFit(Infinity, 351.5, 320, 568, [{ x0: 6, x1: 100, y0: 346 }, { x0: 150, x1: 314, y0: 298 }]), lifted(298), 'no strip wide enough for words: lifted');
  // 390x844: the band begins at 528.2 and the buttons at 574: nothing changes
  assert.deepEqual(portraitHintFit(Infinity, 528.16, 390, 844, groups(390, 844)), { top: Infinity, left: NaN, maxWidth: NaN }, 'the usual place is clear of the buttons: the style sheet\'s place');
  assert.deepEqual(portraitHintFit(528, 528.16, 390, 844, groups(390, 844)), { top: 528, left: NaN, maxWidth: NaN });
  // no touch set: as before
  assert.deepEqual(portraitHintFit(Infinity, 397.6, 360, 640, []), { top: Infinity, left: NaN, maxWidth: NaN });
  assert.deepEqual(portraitHintFit(584, 397.6, 360, 640, null), { top: 584, left: NaN, maxWidth: NaN });
  assert.deepEqual(portraitHintFit(Infinity, NaN, 360, 640, groups(360, 640)), lifted(370), 'no band known: over the buttons');
});

// 8 December 2026 (the same play-test): the docked colour key in the hint's place
test('where the docked colour key stands in the hint\'s place, the hint goes between the two groups of touch buttons', async () => {
  const { portraitHintBetween, PORTRAIT_HINT } = await import('../scene/src/ns-app.mjs');
  const groups = (W, H) => [{ x0: 6, x1: 100, y0: H - 222, y1: H - 130 }, { x0: W - 129.6, x1: W - 6, y0: H - 270, y1: H - 130 }]; // (the two groups as laid out)
  // 390x844 at the full level: the key y 312-520, the hint's usual place ends at 524
  assert.deepEqual(portraitHintBetween({ y0: 312, y1: 520 }, 524, 844, groups(390, 844)), { left: 106, bottom: 130, maxWidth: 148 }, 'between In and Grip, on the lower rows');
  assert.equal(portraitHintBetween(null, 524, 844, groups(390, 844)), null, 'no docked key above the line: as before');
  assert.equal(portraitHintBetween({ y0: 312, y1: 480 }, 524, 844, groups(390, 844)), null, 'a key that ends above the hint\'s words: as before');
  assert.equal(portraitHintBetween({ y0: 312, y1: 520 }, 524, 844, []), null, 'no touch set: as before');
  assert.equal(portraitHintBetween({ y0: 312, y1: 520 }, 524, 844, [groups(390, 844)[1]]), null, 'one group only: no strip between');
  // 360x640: the strip between the groups is 118 px wide, too narrow for the words on the rows' height
  assert.equal(portraitHintBetween({ y0: 200, y1: 390 }, 392, 640, groups(360, 640)), null, 'a strip under betweenLeastPx: as before');
  assert.ok(PORTRAIT_HINT.betweenLeastPx > 118 && PORTRAIT_HINT.betweenLeastPx <= 133, 'wide enough from 375 px on');
  assert.deepEqual(portraitHintBetween({ y0: 220, y1: 405 }, 409, 667, groups(375, 667)), { left: 106, bottom: 130, maxWidth: 133 });
});

// 2 December 2026 (ns-move-mark): a ring round a part whose movement is too small to see. At the start view a turned
// sole moved the foot 2.4 px at 1600x900, the left fingers brought together 2.1 px at 1280x720, and on a phone the soles
// 1 to 3 px: less than two pixels of the software drawing. These are the rules of the ring; tests/browser-move-mark.mjs
// checks it in the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIP_KEEP_OFF, tipKeepOffBoxes } from '../scene/src/ns-quiet.mjs';
import { MOVE_MARK, newMoveMark, restartMoveMark, stepMoveMark, markOpen, markLevel, markRadiusPx, markMovers, ringPlace, faceShiftPx } from '../scene/src/ns-move-mark.mjs';
import { CLICK_HALF_S } from '../scene/src/ns-actions.mjs';

test('a ring taken before a click\'s movement reached its end is taken again from the farther travel (retakeS)', () => {
  // (a check of the join: since main's latest change a click's movement reaches its end at ns-actions CLICK_HALF_S;
  // at a few frames a second the ring was taken before that, round the bones moving then, and lay 20 px off the part)
  assert.ok(MOVE_MARK.retakeS >= CLICK_HALF_S + 0.1, `until ${MOVE_MARK.retakeS} s, past the end at ${CLICK_HALF_S} s and a frame or two`);
  assert.ok(MOVE_MARK.retakeS < MOVE_MARK.showS && MOVE_MARK.decideS < CLICK_HALF_S);
  const early = { bestId: 'heel', bestPx: 4.2, movers: [{ id: 'heel', px: 4.2 }, { id: 'ankle', px: 2.3 }] };
  let m = run(newMoveMark(0), [[0.05, { own: early }], [MOVE_MARK.decideS + 0.01, { own: early }]]);
  assert.deepEqual(m.rings.own, { ids: ['heel', 'ankle'], weights: [4.2, 2.3] }, 'taken at decideS, from the travel so far');
  assert.equal(markOpen(m, MOVE_MARK.decideS + 0.01), true, 'the bones are still read');
  m = stepMoveMark(m, 0.19, { own: { bestId: 'toe', bestPx: 6.3, movers: [{ id: 'toe', px: 6.3 }, { id: 'heel', px: 4.3 }, { id: 'sole', px: 3.6 }], trackedPx: 4.3 } });
  assert.deepEqual(m.rings.own, { ids: ['toe', 'heel', 'sole'], weights: [6.3, 4.3, 3.6] }, 'taken again at the farther travel');
  m = stepMoveMark(m, 0.25, { own: { bestId: 'toe', bestPx: 3, movers: [{ id: 'toe', px: 3 }], trackedPx: 3 } });
  assert.deepEqual(m.rings.own, { ids: ['toe', 'heel', 'sole'], weights: [6.3, 4.3, 3.6] }, 'a smaller travel on the way back changes nothing');
  assert.equal(markOpen(m, MOVE_MARK.retakeS + 0.01), false);
  m = stepMoveMark(m, MOVE_MARK.retakeS + 0.01, { own: { bestId: 'knee', bestPx: 9, movers: [{ id: 'knee', px: 9 }], trackedPx: 3 } });
  assert.deepEqual(m.rings.own.ids, ['toe', 'heel', 'sole'], 'after retakeS the ring stays as taken');
  // a body that had no ring at decideS (it had moved too little) gets one from a farther travel in time
  let q = run(newMoveMark(0), [[0.05, { mirror: { bestId: 'f', bestPx: 0.3 } }], [MOVE_MARK.decideS + 0.01, { mirror: { bestId: 'f', bestPx: 0.4 } }]]);
  assert.equal(q.rings.mirror, null);
  q = stepMoveMark(q, 0.18, { mirror: { bestId: 'f', bestPx: 2, movers: [{ id: 'f', px: 2 }] } });
  assert.deepEqual(q.rings.mirror, { ids: ['f'], weights: [2] });
});

const run = (mark, frames) => { let m = mark; for (const [t, seen] of frames) m = stepMoveMark(m, t, seen); return m; };

test('a body whose part moved less than smallPx gets a ring round the bones that moved; a far mover gets none', () => {
  const m0 = newMoveMark(10, { regionId: 'lh_ankle', actionId: 'lh_ankle_evert', color: '#ffcc00' });
  // the first frames: the sole turns 2.4 px on your body and the toe bone a little less; the mirror body's knee 21 px
  const m1 = run(m0, [
    [10.03, { own: { bestId: 'toe', bestPx: 1.1 }, mirror: { bestId: 'knee', bestPx: 9 } }],
    [10.07, { own: { bestId: 'heel', bestPx: 2.4, movers: [{ id: 'heel', px: 2.4 }, { id: 'foot', px: 2.3 }] }, mirror: { bestId: 'knee', bestPx: 21 } }]
  ]);
  assert.equal(m1.decided, false, 'nothing is decided before decideS');
  assert.equal(m1.level, 0);
  const m2 = stepMoveMark(m1, 10 + MOVE_MARK.decideS + 0.01, { own: { bestId: 'foot', bestPx: 2.3 }, mirror: { bestId: 'knee', bestPx: 20 } });
  assert.equal(m2.decided, true);
  assert.deepEqual(m2.rings.own, { ids: ['heel', 'foot'], weights: [2.4, 2.3] }, 'the bones that moved, on the frame they had moved furthest');
  assert.equal(m2.rings.mirror, null, 'a body whose part moves 21 px shows the movement by itself');
  assert.equal(m2.level, 1);
  assert.equal(m0.decided, false, 'the given mark is not changed');
});

test('nothing to point at (the part out of the picture, or a part that goes nowhere) gives no ring', () => {
  const m = run(newMoveMark(0), [[0.05, { own: { bestId: 'a', bestPx: 0.3 }, mirror: null }], [MOVE_MARK.decideS, { own: { bestId: 'a', bestPx: 0.4 }, mirror: null }]]);
  assert.equal(m.decided, true);
  assert.equal(m.rings.own, null);
  assert.equal(m.rings.mirror, null);
});

test('a face shape is read from the skin: one that is on counts as moved, however little it shows', () => {
  // 3 December 2026: raised eyebrows, a wrinkled nose and the lips move no bone, so the bones gave nothing to point at
  // and those movements had no ring. Each shape's most-moved vertex is now read as a bone is.
  assert.equal(faceShiftPx(3.7, 1), 3.7, 'an eyebrow raised 3.7 px at 1600x900: as measured');
  assert.equal(faceShiftPx(0.26, 1), MOVE_MARK.minPx, 'lips pursed 0.26 px on a 390x844 phone: on, so it counts');
  assert.equal(faceShiftPx(0.26, -1), MOVE_MARK.minPx, 'a shape let go from where it stood at the press counts as well');
  assert.equal(faceShiftPx(0.05, MOVE_MARK.faceOn - 0.01), 0.05, 'a shape that has hardly started does not');
  assert.equal(faceShiftPx(0, 0), 0, 'a shape the movement does not use: nothing');
  assert.equal(faceShiftPx(NaN, 1), MOVE_MARK.minPx);
  assert.equal(faceShiftPx(-2, 0), 0);
  assert.equal(faceShiftPx(1, NaN), 1);
  // so the lips on the phone get their ring, and a shape that is not on gives none
  const on = run(newMoveMark(0), [[0.05, { mirror: { bestId: 'face:purse', bestPx: faceShiftPx(0.1, 0.4), movers: [{ id: 'face:purse', px: faceShiftPx(0.1, 0.4) }] } }], [MOVE_MARK.decideS, { mirror: { bestId: 'face:purse', bestPx: faceShiftPx(0.26, 1) } }]]);
  assert.deepEqual(on.rings.mirror, { ids: ['face:purse'], weights: [MOVE_MARK.minPx] });
  const off = run(newMoveMark(0), [[0.05, { mirror: { bestId: 'face:purse', bestPx: faceShiftPx(0, 0) } }], [MOVE_MARK.decideS, { mirror: { bestId: 'face:purse', bestPx: faceShiftPx(0, 0) } }]]);
  assert.equal(off.rings.mirror, null);
  // in the scene: the vertices of a drawn head stand in as bones, and their travel is read within the head, so a turn
  // of the neck (which carries the whole face) is read from the bones alone
  const scene = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
  assert.match(scene, /for \(const \[key, t\] of tops\) list\.push\(\{ id: `face:\$\{key\}`, m, key, w0: faceStrength\(key\),/);
  assert.match(scene, /if \(!m \|\| !drawnInScene\(m\)\) return;\n\s*for \(const \[key, t\] of tops\)/, 'only on a head that is drawn');
  assert.match(scene, /markPx\(b\.key \? markNow\.copy\(b\.c\)\.addScaledVector\(b\.d, b\.w0\)\.applyMatrix4\(b\.m\.matrixWorld\) : b\.p\)/, 'the place at the press, on the head as it stands now');
  assert.match(scene, /const d = b\.key \? faceShiftPx\(Math\.hypot\(c\[0\] - a\[0\], c\[1\] - a\[1\]\), w - b\.w0\) : Math\.hypot/);
});

test('the words beside the pointer keep off a ring that shows', () => {
  // 3 December 2026: on a 390x844 phone the words of "Eyebrows" lay on the mirror body's head, over its ring
  assert.ok(TIP_KEEP_OFF.marks.split(', ').includes('.ns-move-mark'));
  const el = (hidden, box) => ({ hidden, getBoundingClientRect: () => box });
  const ring = el(false, { left: 190, top: 272, right: 210, bottom: 292, width: 20, height: 20 }), gone = el(true, { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
  const doc = { querySelector: () => null, querySelectorAll: sel => (sel === TIP_KEEP_OFF.marks ? [ring, gone] : []) };
  assert.deepEqual(tipKeepOffBoxes(doc, { left: 0, top: 0 }), [{ x0: 190, y0: 272, x1: 210, y1: 292, weight: TIP_KEEP_OFF.weight.mark }], 'a ring that shows is kept off; a hidden one is not');
});

test('the ring shows at full strength for showS from the press, then fades over fadeS and the mark ends', () => {
  assert.equal(markLevel(0.2), 1);
  assert.equal(markLevel(MOVE_MARK.showS - 0.01), 1);
  assert.ok(Math.abs(markLevel(MOVE_MARK.showS + MOVE_MARK.fadeS / 2) - 0.5) < 1e-9);
  assert.equal(markLevel(MOVE_MARK.showS + MOVE_MARK.fadeS), 0);
  // under reduced motion nothing fades: steady, then gone
  assert.equal(markLevel(MOVE_MARK.showS + MOVE_MARK.fadeS / 2 - 0.01, true), 1);
  assert.equal(markLevel(MOVE_MARK.showS + MOVE_MARK.fadeS / 2 + 0.01, true), 0);
  // the browser check's numbers: shown 1.2 s or more, gone by 2.5 s after the movement started
  assert.ok(MOVE_MARK.showS + MOVE_MARK.fadeS - MOVE_MARK.decideS >= 1.2);
  assert.ok(MOVE_MARK.showS + MOVE_MARK.fadeS <= 2.5);
  let m = run(newMoveMark(0), [[0.05, { own: { bestId: 'f', bestPx: 3 } }], [MOVE_MARK.decideS + 0.01, { own: { bestId: 'f', bestPx: 3 } }]]);
  assert.ok(m.rings.own && !m.done);
  assert.equal(m.level, 1);
  m = stepMoveMark(m, MOVE_MARK.showS + MOVE_MARK.fadeS + 0.01, { own: { bestId: 'f', bestPx: 0, trackedPx: 0 } });
  assert.equal(m.done, true);
  assert.equal(m.level, 0);
});

test('reduced motion: the travel is read later, after the soft spring has carried the part out', () => {
  const m = run(newMoveMark(0, { reduced: true }), [[0.1, { own: { bestId: 'f', bestPx: 1 } }], [MOVE_MARK.decideS + 0.01, { own: { bestId: 'f', bestPx: 3 } }]]);
  assert.equal(m.decided, false);
  const d = stepMoveMark(m, MOVE_MARK.reducedDecideS + 0.01, { own: { bestId: 'f', bestPx: 5 } });
  assert.equal(d.decided, true);
  assert.deepEqual(d.rings.own, { ids: ['f'], weights: [5] });
});

test('a ring whose bone turns out to move far is taken away', () => {
  let m = run(newMoveMark(0), [[0.05, { own: { bestId: 'f', bestPx: 8 } }], [MOVE_MARK.decideS + 0.01, { own: { bestId: 'f', bestPx: 9 } }]]);
  assert.deepEqual(m.rings.own, { ids: ['f'], weights: [9] });
  m = stepMoveMark(m, MOVE_MARK.retakeS + 0.01, { own: { bestId: 'f', bestPx: 12, trackedPx: MOVE_MARK.smallPx * MOVE_MARK.bigShare - 0.1 } });
  assert.deepEqual(m.rings.own, { ids: ['f'], weights: [9] }, 'a little past smallPx it stays');
  m = stepMoveMark(m, MOVE_MARK.retakeS + 0.06, { own: { bestId: 'f', bestPx: 30, trackedPx: 30 } });
  assert.equal(m.rings.own, null);
});

test('the same movement pressed again while its mark lasts keeps its ring; another movement starts a new mark', () => {
  const o = { regionId: 'lh_ankle', actionId: 'lh_ankle_evert', color: '#ffcc00' };
  const first = restartMoveMark(null, 10, o);
  assert.equal(first.keep, false, 'no mark in hand: the places are noted now');
  assert.deepEqual(first.mark, newMoveMark(10, o));
  // pressed again before the travel is decided: the same mark goes on reading from the first press
  const early = restartMoveMark(first.mark, 10.05, o);
  assert.equal(early.keep, true);
  assert.equal(early.mark, first.mark);
  // decided with a ring, and pressed again 0.45 s after the first press, the part standing at its end
  const m = run(first.mark, [[10.07, { own: { bestId: 'heel', bestPx: 2.4 } }], [10 + MOVE_MARK.decideS + 0.01, { own: { bestId: 'heel', bestPx: 2.4 } }]]);
  assert.deepEqual(m.rings.own, { ids: ['heel'], weights: [2.4] });
  const again = restartMoveMark(m, 10.45, o);
  assert.equal(again.keep, true, 'the places noted at the first press stand');
  assert.equal(again.mark.at, 10.45, 'its time starts again');
  assert.equal(again.mark.decided, true);
  assert.deepEqual(again.mark.rings, m.rings, 'the ring stays');
  assert.equal(m.at, 10, 'the given mark is not changed');
  // nothing moves from the end in the frames after the second press: the ring is still there, at full strength for showS more
  const held = stepMoveMark(again.mark, 10.6, { own: { bestId: 'heel', bestPx: 2.4, trackedPx: 2.4 } });
  assert.deepEqual(held.rings.own, { ids: ['heel'], weights: [2.4] });
  assert.equal(held.level, 1);
  assert.equal(stepMoveMark(again.mark, 10.45 + MOVE_MARK.showS - 0.01, {}).level, 1);
  assert.equal(stepMoveMark(again.mark, 10.45 + MOVE_MARK.showS + MOVE_MARK.fadeS, {}).done, true, 'and it ends as any mark does');
  // the starting commit's rule, for comparison: a new mark at the second press, the part not moving from its end
  const fresh = run(newMoveMark(10.45, o), [[10.5, { own: { bestId: 'heel', bestPx: 0 } }], [10.58, { own: { bestId: 'heel', bestPx: 0 } }]]);
  assert.equal(fresh.rings.own, null, 'read from the end, nothing moved: no ring');
  // another movement, another area's movement of the same name, or the same one after its mark is over: a new mark
  for (const [mk, opts] of [[m, { ...o, actionId: 'lh_ankle_invert' }], [m, { ...o, regionId: 'rh_ankle' }], [{ ...m, done: true }, o], [m, { color: '#ffcc00' }]]) {
    const r = restartMoveMark(mk, 11, opts);
    assert.equal(r.keep, false);
    assert.equal(r.mark.decided, false);
    assert.equal(r.mark.at, 11);
  }
});

test('the ring goes round the bones that moved half as far as the furthest or more, and takes them all in', () => {
  const movers = markMovers([{ id: 'a', px: 1 }, { id: 'heel', px: 6.1 }, { id: 'front', px: 6 }, { id: 'toe', px: 3.2 }, { id: 'b', px: 2.9 }, { id: 'x', px: NaN }]);
  assert.deepEqual(movers.map(q => q.id), ['heel', 'front', 'toe']);
  assert.equal(markMovers(Array.from({ length: 40 }, (_, i) => ({ id: `b${i}`, px: 5 }))).length, MOVE_MARK.maxMovers);
  assert.deepEqual(markMovers([]), []);
  // a turned sole on the mirror body: the heel and the front of the foot, 52 px apart
  const at = ringPlace([[862, 374], [896, 334]], [6.1, 6], 15);
  assert.ok(Math.abs(at.x - (862 * 6.1 + 896 * 6) / 12.1) < 1e-9 && Math.abs(at.y - (374 * 6.1 + 334 * 6) / 12.1) < 1e-9, 'the middle, weighted by how far each moved');
  for (const p of [[862, 374], [896, 334]]) assert.ok(Math.hypot(p[0] - at.x, p[1] - at.y) + MOVE_MARK.padPx <= at.r + 1e-9, 'both inside, with room');
  assert.equal(ringPlace([[0, 0], [500, 0]], [1, 1], 15).r, 15 * MOVE_MARK.growMax, 'never wider than growMax times the least');
  const small = ringPlace([[100, 100], [104, 100]], [1, 1], 15);
  assert.deepEqual(small, { x: 102, y: 100, r: 15 }, 'never under the least radius');
  assert.equal(ringPlace([null], [1], 15), null);
});

test('the ring is 10 to 16 px in radius at least, from the picture size', () => {
  assert.equal(markRadiusPx(1600, 900), 900 * MOVE_MARK.radiusShare);
  assert.equal(markRadiusPx(390, 844), MOVE_MARK.radiusMinPx);
  assert.equal(markRadiusPx(3840, 2160), MOVE_MARK.radiusMaxPx);
  assert.equal(markRadiusPx(NaN, NaN), MOVE_MARK.radiusMinPx);
});

test('the game tells the scene of each movement it starts, and the scene follows the ring every drawn frame', () => {
  const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  const scene = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
  assert.match(app, /callScene\('markMove', \{ regionId: tr\.regionId, actionId: tr\.actionId, color, reduced: prefersReducedMotion\(\) \}\)/);
  assert.match(app, /stepMoveMark\(\); \/\/ \(2 December 2026, ns-move-mark\)/);
  assert.match(app, /callScene\('markMove', null\)/, 'Reset body ends the mark');
  assert.match(scene, /renderFaceLayer\(\);\n\s*stepMoveMarkFrame\(\);/, 'after the frame is drawn, with its matrices');
  assert.match(scene, /markMove, moveMarkState,/);
  assert.match(scene, /const again = restartMoveMark\(moveMark\.base \? moveMark\.mark : null, nowMs\(\) \/ 1000,/);
  assert.match(scene, /if \(again\.keep\) return true;\n\s*moveMark\.base = markBones\(\);/, 'the places are noted afresh only for a new mark');
  const css = readFileSync(new URL('../scene/example/neurosurge.css', import.meta.url), 'utf8');
  const rule = css.slice(css.indexOf('.ns-move-mark {'), css.indexOf('}', css.indexOf('.ns-move-mark {')));
  assert.match(rule, /pointer-events: none/, 'never a pointer target');
  assert.match(rule, /border: 3px solid var\(--ns-mark/);
});

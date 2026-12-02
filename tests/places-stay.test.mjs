// 1 December 2026 (PLACES_STAY; a check of the places fitted to the view, ns-brain VIEW_PLACES): in windows about 800 px
// wide or less the places were cut again in the SAME view after things that only come and go while playing (a small
// area's gold ring that pushes the arm labels 28 px, an info card, labels a movement pushed that stay moved). A spot that
// had started one movement then started another movement of its area, and the left-arm dots jumped with no input aimed
// at them: at 700 by 900 a pass over all 142 movements with the spots of the start view started a wrong movement 5 times
// with the least to read and 13 times with more.
// The rule (ns-brain placesStayStep): within one view the places stay while the player only looks, aims, presses and
// watches movements. They are fitted again only for what lasts: another reading level, a tutorial card that moved labels
// with its own box, and a limb the player has placed so that the bodies rest elsewhere; and a new view's fit is made once
// more when its labels move and stay soon after it, before any movement has run in it.
// These are the rule's decisions, frame by frame; tests/browser-places.mjs measures the places in a tall window.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as NB from '../scene/src/ns-brain.mjs';

const R = NB.PLACES_STAY;
const lasting = (o = {}) => ({ reading: 'read', tutorial: '', placed: [0, 0, 0], ...o });
/** Steps frames from..to (inclusive) with the same things and returns each frame's act. */
function run(seen, from, to, args) {
  const acts = [];
  let s = seen, last = null;
  for (let f = from; f <= to; f++) { last = NB.placesStayStep(s, { ...args, frame: f }); s = last.seen; acts.push(last.act); }
  return { seen: s, acts, last };
}

test('the rule is on, and its times are whole frames', () => {
  assert.equal(R.on, true);
  for (const k of ['settleFrames', 'cardFrames']) assert.ok(Number.isInteger(R[k]) && R[k] > 0, k);
  assert.ok(R.placedStep > R.stillStep && R.stillStep > 0);
  assert.ok(Number.isInteger(R.viewFrames) && R.viewFrames > R.settleFrames, 'viewFrames');
});

test('a new view: labels that move and stay soon after its fit, before any movement, fit it once more', () => {
  // (700 by 900, one press of "back": the view's fit is made while the status panel still holds the arrow's line; when the
  // pointer leaves the arrow the line goes and the labels rise 21 px, over places fitted beside them)
  const view = NB.placesStayFitted(lasting(), 100, { view: true });
  assert.equal(view.viewAt, 100);
  assert.equal(NB.placesStayFitted(lasting(), 100).viewAt, null, 'a fit in the same view opens no window');
  let r = run(view, 101, 140, { lasting: lasting(), labels: 'moving' });
  assert.ok(r.acts.every(a => a === 'none'), 'not while the labels move');
  let st = NB.placesStayStep(r.seen, { frame: 141, lasting: lasting(), labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.equal(st.act, 'fit');
  assert.deepEqual(st.why, ['view']);
  // (labels a body pushed aside, whose free places are those of the fit: taken as fitted, as in any view)
  assert.equal(NB.placesStayStep(r.seen, { frame: 141, lasting: lasting(), labels: 'stayed', layoutSame: true, bodiesSame: true }).act, 'take');
  // (after that fit, made in the same view, what moves the labels is what passes)
  const again = NB.placesStayFitted(lasting(), 141);
  st = NB.placesStayStep(again, { frame: 200, lasting: lasting(), labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.equal(st.act, 'take');
});

test('a new view: once a movement has run in it, or viewFrames have passed, its labels no longer fit it again', () => {
  const view = NB.placesStayFitted(lasting(), 100, { view: true });
  // (a look starts a movement; it lights a small area's ring, which pushes the arm labels; it returns; they stay)
  let r = run(view, 101, 160, { lasting: lasting(), moving: true, labels: 'moving' });
  assert.equal(r.seen.viewAt, null, 'the movement closes the view');
  r = run(r.seen, 161, 240, { lasting: lasting(), labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.ok(r.acts.every(a => a === 'take'), 'the places stay');
  // (no movement, but the labels first move and stay long after the view's fit)
  const late = run(view, 101, 101 + R.viewFrames, { lasting: lasting(), labels: 'fitted' });
  assert.ok(late.acts.every(a => a === 'none'));
  const st = NB.placesStayStep(late.seen, { frame: 102 + R.viewFrames, lasting: lasting(), labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.equal(st.act, 'take');
  assert.equal(st.seen.viewAt, null);
});

test('labels that something passing moved are taken as fitted: the places stay', () => {
  const seen = NB.placesStayFitted(lasting(), 100);
  // (a ring, an info card, a line in the status panel: the labels have moved and stayed, the free layout differs)
  for (const bodiesSame of [true, false]) {
    const st = NB.placesStayStep(seen, { frame: 400, lasting: lasting(), labels: 'stayed', layoutSame: false, bodiesSame });
    assert.equal(st.act, 'take', `bodies the same ${bodiesSame}`);
    assert.deepEqual(st.why, []);
  }
  assert.equal(NB.placesStayStep(seen, { frame: 400, lasting: lasting(), labels: 'moving' }).act, 'none');
  assert.equal(NB.placesStayStep(seen, { frame: 400, lasting: lasting(), labels: 'fitted' }).act, 'none');
});

test('a movement never cuts the places again, however far it carries a limb, and however long its labels stay moved', () => {
  let s = NB.placesStayFitted(lasting(), 100);
  // (the movement runs: the limb is far from its rest, the labels move and stay)
  let r = run(s, 101, 220, { lasting: lasting({ placed: [40, 0, 0] }), moving: true, labels: 'stayed', layoutSame: false, bodiesSame: false });
  assert.ok(r.acts.every(a => a === 'take' || a === 'none'), 'no fit and no wait while it runs');
  // (it has returned: the rest is the one fitted)
  r = run(r.seen, 221, 400, { lasting: lasting(), moving: false, labels: 'stayed', layoutSame: false, bodiesSame: false });
  assert.ok(r.acts.every(a => a === 'take'), 'the labels it left moved are taken as fitted');
  assert.deepEqual(r.last.why, []);
});

test('another reading level is fitted once, to the labels as they stand, when they have stayed', () => {
  const s = NB.placesStayFitted(lasting(), 100);
  const more = lasting({ reading: 'more' });
  let r = run(s, 101, 100 + R.settleFrames, { lasting: more, labels: 'moving' });
  assert.ok(r.acts.every(a => a === 'none'), 'not while the labels move');
  r = run(s, 101, 101 + R.settleFrames - 1, { lasting: more, labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.ok(r.acts.every(a => a === 'wait'), 'not before it has settled');
  const st = NB.placesStayStep(r.seen, { frame: 101 + R.settleFrames, lasting: more, labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.equal(st.act, 'fit');
  assert.deepEqual(st.why, ['reading']);
  // (after the fit the level is the fitted one: what passes later is not put down to it)
  const after = NB.placesStayFitted(more, 101 + R.settleFrames);
  assert.equal(NB.placesStayStep(after, { frame: 500, lasting: more, labels: 'stayed', layoutSame: false, bodiesSame: true }).act, 'take');
});

test('a reading level that left the labels where they were is taken over, so a ring that comes later is not put down to it', () => {
  const s = NB.placesStayFitted(lasting(), 100);
  const more = lasting({ reading: 'more' });
  const r = run(s, 101, 101 + R.settleFrames, { lasting: more, labels: 'fitted' });
  assert.ok(r.acts.every(a => a === 'none'));
  const st = NB.placesStayStep(r.seen, { frame: 600, lasting: more, labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.equal(st.act, 'take');
  assert.deepEqual(st.why, []);
});

test('a limb the player has placed is fitted once it rests elsewhere, no movement runs, and the bodies as drawn differ', () => {
  const s = NB.placesStayFitted(lasting(), 100);
  const placed = lasting({ placed: [0, 25, 0] });
  // (while the player still moves it: each frame's place differs from the last one seen)
  let r = { seen: s };
  for (let f = 101; f <= 160; f++) {
    const st = NB.placesStayStep(r.seen, { frame: f, lasting: lasting({ placed: [0, (f - 100) * 0.4, 0] }), labels: 'stayed', layoutSame: false, bodiesSame: false });
    assert.notEqual(st.act, 'fit', `no fit while it is moved, frame ${f}`);
    if ((f - 100) * 0.4 > R.placedStep) assert.equal(st.act, 'wait', `it waits, frame ${f}`);
    r = st;
  }
  // (it rests: fitted settleFrames later)
  r = run(r.seen, 161, 161 + R.settleFrames - 2, { lasting: lasting({ placed: [0, 24, 0] }), labels: 'stayed', layoutSame: false, bodiesSame: false });
  assert.ok(r.acts.every(a => a === 'wait'));
  const st = NB.placesStayStep(r.seen, { frame: 161 + R.settleFrames, lasting: lasting({ placed: [0, 24, 0] }), labels: 'stayed', layoutSame: false, bodiesSame: false });
  assert.equal(st.act, 'fit');
  assert.deepEqual(st.why, ['limb']);
  // (the same rest, but the bodies are drawn where they were at the fit: nothing to fit)
  const same = run(s, 101, 300, { lasting: placed, labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.ok(same.acts.every(a => a === 'take' || a === 'wait' || a === 'none') && !same.acts.includes('fit'));
  assert.equal(same.acts[same.acts.length - 1], 'take');
  // (a placing too small to count: under placedStep)
  const small = run(s, 101, 300, { lasting: lasting({ placed: [0, R.placedStep * 0.5, 0] }), labels: 'stayed', layoutSame: false, bodiesSame: false });
  assert.ok(!small.acts.includes('fit') && !small.acts.includes('fitCard'));
});

test('where the bodies rest is not read while a movement runs', () => {
  const s = NB.placesStayFitted(lasting(), 100);
  let r = run(s, 101, 200, { lasting: lasting({ placed: [0, 30, 0] }), moving: true, labels: 'stayed', layoutSame: false, bodiesSame: false });
  assert.ok(!r.acts.includes('fit'));
  r = run(r.seen, 201, 400, { lasting: lasting(), moving: false, labels: 'stayed', layoutSame: false, bodiesSame: false });
  assert.ok(!r.acts.includes('fit') && !r.acts.includes('wait'), 'back at its rest: nothing lasting differs');
});

test('the tutorial\'s card: only the labels that move in the frame its own box does, shortly after its step has changed', () => {
  const s = NB.placesStayFitted(lasting({ tutorial: 'lookStrip' }), 100);
  const next = lasting({ tutorial: 'pressArea' });
  // (the step changes at frame 110; the page's boxes are read a few frames later, and the labels move in that frame)
  let r = run(s, 101, 109, { lasting: lasting({ tutorial: 'lookStrip' }), labels: 'fitted' });
  r = run(r.seen, 110, 113, { lasting: next, labels: 'fitted' });
  assert.ok(r.acts.every(a => a === 'none'));
  const hit = NB.placesStayStep(r.seen, { frame: 114, lasting: next, labels: 'moving', cardBox: true, cardLabels: true });
  assert.equal(hit.card, true, 'these labels are the card\'s own');
  assert.equal(hit.act, 'wait');
  // (fitted to the labels as last fitted with the card's, settleFrames after they last moved with it)
  r = run(hit.seen, 115, 114 + R.settleFrames - 1, { lasting: next, labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.ok(r.acts.every(a => a === 'wait'));
  const st = NB.placesStayStep(r.seen, { frame: 114 + R.settleFrames, lasting: next, labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.equal(st.act, 'fitCard');
  assert.deepEqual(st.why, ['tutorial']);
  // (while something else keeps the labels moving, the card's fit is still made: its labels are known)
  const busy = NB.placesStayStep(r.seen, { frame: 114 + R.settleFrames, lasting: next, labels: 'moving' });
  assert.equal(busy.act, 'fitCard');
  // (but not while a movement runs)
  const runs = NB.placesStayStep(r.seen, { frame: 114 + R.settleFrames, lasting: next, moving: true, labels: 'moving' });
  assert.equal(runs.act, 'wait');
});

test('a tutorial step that moved no label with the card\'s box fits nothing; nor does a box that changes long after the step', () => {
  const s = NB.placesStayFitted(lasting({ tutorial: 'done' }), 100);
  const gone = lasting({ tutorial: '' });
  // (with more to read the tutorial's last line stands in the status panel with the lines that come and go)
  let r = run(s, 101, 400, { lasting: gone, labels: 'stayed', layoutSame: false, bodiesSame: true });
  assert.ok(r.acts.every(a => a === 'take'), 'the card has gone, its box moved no label: the places stay');
  // (the card's box changes, but no label does)
  r = NB.placesStayStep(s, { frame: 101, lasting: gone, labels: 'fitted', cardBox: true, cardLabels: false });
  assert.equal(r.card, false);
  assert.equal(r.act, 'none');
  // (labels move with a cue's box long after the step)
  r = run(s, 101, 101 + R.cardFrames, { lasting: gone, labels: 'fitted' });
  const late = NB.placesStayStep(r.seen, { frame: 102 + R.cardFrames, lasting: gone, labels: 'moving', cardBox: true, cardLabels: true });
  assert.equal(late.card, false);
  assert.equal(late.act, 'none');
  // (and with no step at all since the fit)
  const none = NB.placesStayStep(s, { frame: 105, lasting: lasting({ tutorial: 'done' }), labels: 'moving', cardBox: true, cardLabels: true });
  assert.equal(none.card, false);
});

test('the labels that differ between two layouts, by label: moved, come and gone', () => {
  const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const before = { ids: [0, 2, 5, 6], boxes: [box(224, 142, 338, 180), box(174, 283, 296, 306), box(445, 107, 536, 130), box(464, 142, 573, 180)] };
  const after = { ids: [0, 2, 6, 7], boxes: [box(224, 170, 338, 208), box(175, 284, 297, 306), box(464, 142, 573, 180), box(504, 283, 626, 306)] };
  const moved = NB.placesStayMoved(before, after, 4);
  assert.deepEqual(moved.map(m => m.id), [0, 5, 7]);
  assert.deepEqual(moved[0].box, after.boxes[0], 'label 0 moved 28 px down');
  assert.equal(moved[1].box, null, 'label 5 has gone');
  assert.deepEqual(moved[2].box, after.boxes[3], 'label 7 has come');
  assert.deepEqual(NB.placesStayMoved(before, before, 4), []);
  assert.deepEqual(NB.placesStayMoved(null, after, 4).map(m => m.id), [0, 2, 6, 7]);
});

// 2 December 2026 (a phone check of the game at 390x844 with touch): at tutorial step 4 the pointer's tip "Left leg" lay
// on the hint line for 6440 px2, and at step 8 the brain arrows' caption "Show more of its front" lay under the tip
// "Sternum" for 1000 px2. The tip keeps off the hint line and the on-screen touch buttons, drawn over it, and off the
// arrows' captions, which keep their places by their arrows (ns-quiet TIP_KEEP_OFF). (Namespace import, so a missing
// part fails its own test.)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as NQ from '../scene/src/ns-quiet.mjs';
import { all, hasClass } from './fake-doc.mjs';

// A small page of class-named boxes (as in tip-keep-off.test.mjs).
function page(spec) {
  const make = ({ cls = '', box = null, hidden = false, kids = [] }, parent) => {
    const e = { className: cls, hidden, parentNode: parent, children: [] };
    e.getBoundingClientRect = () => { const [l, t, r, b] = box || [0, 0, 0, 0]; return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t }; };
    e.children = kids.map(k => make(k, e));
    return e;
  };
  const root = make({ kids: spec }, null);
  const one = (e, part) => part.split('.').filter(Boolean).every(c => hasClass(e, c));
  const matches = (e, sel) => {
    const parts = sel.trim().split(/\s+/);
    if (!one(e, parts[parts.length - 1])) return false;
    let i = parts.length - 2;
    for (let p = e.parentNode; p && i >= 0; p = p.parentNode) if (one(p, parts[i])) i--;
    return i < 0;
  };
  const list = sel => all(root, e => sel.split(',').some(s => matches(e, s)));
  return { querySelectorAll: list, querySelector: sel => list(sel)[0] || null };
}

test('the pointer\'s tip keeps off the hint line, the touch buttons and the brain arrows\' captions', () => {
  // the phone at 390x844 as measured at tutorial step 4: the hint line, the two groups of touch buttons, the limb
  // buttons, one shown caption and one hidden one
  const doc = page([
    { cls: 'ns-shell-toast', box: [12, 482, 378, 522] },
    { cls: 'ns-touch-motion', box: [6, 622, 146, 714] },
    { cls: 'ns-touch-actions', box: [238, 622, 384, 714] },
    { cls: 'ns-limbs', box: [57, 733, 333, 792] },
    { cls: 'ns-arrow-tip ns-arrow-tip-brain', box: [124, 451, 267, 471] },
    { cls: 'ns-arrow-tip ns-arrow-tip-mirror', box: [0, 0, 100, 20], hidden: true }
  ]);
  const boxes = NQ.tipKeepOffBoxes(doc, { left: 0, top: 0 });
  const has = (b, w) => boxes.some(x => x.x0 === b[0] && x.y0 === b[1] && x.x1 === b[2] && x.y1 === b[3] && x.weight === w);
  assert.ok(has([12, 482, 378, 522], 4), 'the hint line is a card (before: left out, and the tip lay on it for 6440 px2)');
  assert.ok(has([6, 622, 146, 714], 4) && has([238, 622, 384, 714], 4), 'the touch buttons are cards');
  assert.ok(has([124, 451, 267, 471], 2), 'a shown caption is a mark the tip keeps off');
  assert.equal(boxes.length, 5, 'the hidden caption is left out');
  // the tip "Left leg / The arrows and your look move it" (172 x 84) at the crosshair (195, 422) goes where it is clear
  const at = { x: 195, y: 422, width: 390, height: 844, tipW: 172, tipH: 84, card: boxes };
  const place = NQ.tipSides(at);
  assert.equal(NQ.tipStays({ ...at, place }), true, `a clear place is found (${JSON.stringify(place)})`);
});

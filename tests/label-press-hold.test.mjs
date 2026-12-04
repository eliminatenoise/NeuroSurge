/** A press on an area label that moves as the press is taken (ns-scene-three LABEL_PRESS_HOLD, labelHeldBox; ns-app
 * PILL_PRESS). The labels keep off the tutorial's tip, and on a touch screen the tip goes where the finger is, so a tap
 * could move the label under the finger before the press read it: on a phone page at the tutorial's third step the
 * "Face and neck" label stepped 14 px down as it was tapped, and the tap pressed an area that moves nothing. A label
 * that moved or went within holdMs is now still found where it stood, after the labels as they stand now. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LABEL_PRESS_HOLD, labelHeldBox } from '../scene/src/ns-scene-three.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('LABEL_PRESS_HOLD: a press in the box a label stood in counts until holdMs after it moved, and not after', () => {
  assert.equal(LABEL_PRESS_HOLD.holdMs, 400);
  // the "Face and neck" label of the phone check, before it stepped down (CSS px of the picture), moved at 1000 ms
  const was = { box: [220, 321, 342, 343], until: 1000 + LABEL_PRESS_HOLD.holdMs };
  assert.equal(labelHeldBox(was, 281, 332, 1100), true, 'the tap where the label stood, 0.1 s after it moved');
  assert.equal(labelHeldBox(was, 281, 332, 1399), true);
  assert.equal(labelHeldBox(was, 281, 332, 1400), false, 'not once holdMs has gone');
  assert.equal(labelHeldBox(was, 281, 345, 1100), false, 'not off the box it stood in');
  assert.equal(labelHeldBox(was, 219, 332, 1100), false);
  // the edges count, as labelAt counts them for a label as it stands
  assert.equal(labelHeldBox(was, 220, 321, 1100), true);
  assert.equal(labelHeldBox(was, 342, 343, 1100), true);
  // nothing kept, or a box with no size
  assert.equal(labelHeldBox(null, 281, 332, 1100), false);
  assert.equal(labelHeldBox({ box: [220, 321, 220, 343], until: 2000 }, 220, 330, 1100), false);
  assert.equal(labelHeldBox({ box: [220, 321, 342], until: 2000 }, 281, 332, 1100), false);
});

test('LABEL_PRESS_HOLD: the wiring in the scene (labels as they stand first; the box kept just before a label moves or goes)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(path.join(repo, 'scene/src/ns-scene-three.mjs'), 'utf8');
  const i = src.indexOf('  function labelAt(x, y) {'), body = src.slice(i, src.indexOf('\n  function labelWas(L) {', i));
  assert.ok(i > 0 && body.length > 0, 'labelAt and labelWas are there');
  const now = body.indexOf('const r = L.el.getBoundingClientRect();'), held = body.indexOf('if (!labelHeldBox(L.was, x, y, tNow)) continue;');
  assert.ok(now > 0 && held > now, 'labelAt reads the labels as they stand before the boxes they stood in');
  assert.match(body, /box: L\.was\.box\.slice\(\), held: true/);
  const w = src.indexOf('  function labelWas(L) {'), wBody = src.slice(w, src.indexOf('\n  }', w));
  assert.match(wBody, /L\.was = \{ box: \[r\.left - ox, r\.top - oy, r\.right - ox, r\.bottom - oy\], until: nowMs\(\) \+ LABEL_PRESS_HOLD\.holdMs \};/);
  // in the labels' layout, before the label's new place is written or it is hidden
  const k = src.indexOf('if (L.last.shown && !L.el.hidden && (!shown || L.last.left !== px(q.x) || L.last.top !== px(q.y))) labelWas(L);');
  const hide = src.indexOf('if (L.last.shown !== shown) { L.last.shown = shown; L.el.hidden = !shown; }', k);
  const move = src.indexOf('if (L.last.top !== t) { L.el.style.top = t; L.last.top = t; }', k);
  assert.ok(k > 0 && hide > k && move > hide && move - k < 1500, 'the box is kept in the layout loop before the label is hidden or moved');
});

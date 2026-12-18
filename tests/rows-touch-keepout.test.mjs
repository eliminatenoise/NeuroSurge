// 16 December 2026 (DESIGN-DECISIONS section 234): in the view from behind on a phone held sideways, the limb buttons
// stood beside your head and trunk on the touch set's Out, In, Left and Right (844x390, 740x360, 932x430): the strip
// beside the body (ns-rows-place rowsBesideBody) kept off the cards but not off the touch set's two groups, and the bar,
// lifted over the hint, reached up to them. ns-app's rowsOutside now hands the groups over as taken, each down to the
// window's foot (touchColumnsPx). And at 568x320 the hint, set across the whole window by neurosurge.css's rule for
// windows up to 600 px wide, lay on the touch set's lower row; held sideways it now stands between the two groups
// (quiet.css).
// The rule's answer with those boxes, and checks of the wiring; browser-sideways-rows checks the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rowsBesideBody } from '../scene/src/ns-rows-place.mjs';

const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
const quiet = readFileSync(new URL('../scene/example/quiet.css', import.meta.url), 'utf8');

test('with the touch set\'s groups taken down to the foot, no strip beside the body is left at 844x390', () => {
  const W = 844, H = 390, body = { x0: 330, y0: 150, x1: 514, y1: 390 };
  const groups = [{ x0: 6, y0: 188, x1: 132, y1: H }, { x0: 714, y0: 140, x1: 838, y1: H }];
  const without = rowsBesideBody({ W, H, body, taken: [] });
  assert.equal(without && without.side, 'left', 'without them the bar went to the left, where Out, In, Left and Right stand');
  assert.equal(rowsBesideBody({ W, H, body, taken: groups }), null, 'with them the rows keep their usual place');
  // the groups as drawn end above the band; only reaching to the foot puts them in its way
  const drawn = groups.map(g => ({ ...g, y1: 270 }));
  assert.ok(rowsBesideBody({ W, H, body, taken: drawn }), 'the groups as drawn do not reach into the band');
});

test('rowsOutside hands the touch groups over as taken', () => {
  const i = app.indexOf('function rowsOutside(sz) {'), body = app.slice(i, app.indexOf('\n      }\n', i));
  assert.ok(i > 0);
  assert.match(body, /for \(const r of touchColumnsPx\(H\)\) taken\.push\(r\);/);
  const j = app.indexOf('function touchColumnsPx(H) {'), fn = app.slice(j, app.indexOf('\n      }\n', j));
  assert.ok(j > 0);
  assert.match(fn, /#ns-device-touch:not\(\[hidden\]\) :is\(\.ns-touch-motion, \.ns-touch-actions\)/);
  assert.match(fn, /y1: Math\.max\(r\.bottom - o\.top, H\)/);
});

test('held sideways at 600 px or less with the touch set, the hint stands between the two groups of buttons', () => {
  assert.match(quiet, /@media \(min-aspect-ratio: 1\/1\) and \(max-width: 600px\) \{\n  body:has\(#ns-device-touch:not\(\[hidden\]\)\) \.ns-shell-root \.ns-shell-toast \{ left: calc\(var\(--ns-touch-right, 136px\) \+ env\(safe-area-inset-left\)\); right: calc\(var\(--ns-touch-right, 136px\) \+ env\(safe-area-inset-right\)\); bottom: calc\(116px \+ env\(safe-area-inset-bottom\)\); \}/);
  // (with the touch set; 18 December 2026, section 249: without it, a small desktop window, the hint does stand at the foot)
  assert.doesNotMatch(quiet, /body:has\(#ns-device-touch:not\(\[hidden\]\)\) \.ns-shell-root \.ns-shell-toast \{ left: 50%; right: auto;/, 'not at the foot: the limb buttons, lifted over it, reached the lost-graphics box');
  assert.equal((quiet.match(/\.ns-shell-root \.ns-shell-toast \{ left: 50%; right: auto;/g) || []).length, 1);
  assert.match(quiet, /body:not\(:has\(#ns-device-touch:not\(\[hidden\]\)\)\) \.ns-shell-root \.ns-shell-toast \{ left: 50%; right: auto;/);
});

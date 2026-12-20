// 19 December 2026 (DESIGN-DECISIONS section 251): the touch screen's list of an area's movements and the look-around
// hint. The list's arrangement counts the hint as in the way (chooserCost `hint`), and where no arrangement lies clear
// of both the touch buttons and the hint, the list is marked as standing over it (data-ns-over-hint) and the style
// sheet draws the hint with nothing while it is. 20 December 2026 (section 252): the hint is counted apart from what
// else the list lies on (chooserCost `hint`), and only past 2 px each way, as the mark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooserCost } from '../scene/src/ns-app.mjs';
const src = n => readFileSync(new URL(`../scene/${n}`, import.meta.url), 'utf8');

test('a list on the hint is in the way; one beside it is not', () => {
  const hint = [136, 164, 432, 204];
  // (568x320, the full level: the arrangement beside the touch buttons, six names, lay on all of the hint)
  assert.deepEqual(chooserCost([232, 41, 432, 217], { hint, height: 320 }), { hard: 0, soft: 0, hint: 200 * 40 });
  assert.equal(chooserCost([232, 41, 432, 160], { hint, height: 320 }).hint, 0);
  // (2 px into it is not over it, as for the mark; 3 px is)
  assert.equal(chooserCost([232, 41, 432, 166], { hint, height: 320 }).hint, 0);
  assert.equal(chooserCost([232, 41, 432, 167], { hint, height: 320 }).hint, 200 * 3);
  // (without a hint, as before)
  assert.equal(chooserCost([232, 41, 432, 217], { height: 320 }).hint, 0);
});

test('the fitting reads the hint as drawn, marks a list over it, and the style sheet hides the hint then', () => {
  const app = src('src/ns-app.mjs'), quiet = src('example/quiet.css');
  assert.match(app, /const hintEl = doc\.querySelector \? doc\.querySelector\('\.ns-shell-toast'\) : null;/);
  // (read past the style sheet's own hiding, so the mark does not take the hint away from the next fit)
  assert.match(app, /if \(hint && hintEl\.style && hintEl\.style\.opacity === '0'\) hint = null;/);
  for (const call of ['line, hint, controls })', 'height: view0.height, hint, controls })']) assert.ok(app.includes(call), call);
  assert.equal((app.match(/overHint\(box, hint\);/g) || []).length, 2, 'both ends of the fitting mark the list');
  assert.match(app, /if \(on\) box\.setAttribute\('data-ns-over-hint', ''\); else box\.removeAttribute\('data-ns-over-hint'\);/);
  assert.match(quiet, /body:has\(\.ns-move-chooser\[data-ns-over-hint\]:not\(\[hidden\]\)\) \.ns-shell-root \.ns-shell-toast \{ opacity: 0; \}/);
});

// 17 December 2026 (DESIGN-DECISIONS section 248): the information card as drawn is among the boxes the orientation
// labels keep off. Wiring only; browser-orient-off-card checks the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = n => readFileSync(new URL(`../scene/src/${n}`, import.meta.url), 'utf8');

test('wiring: the scene hands the card as drawn to the orientation labels', () => {
  const three = src('ns-scene-three.mjs'), app = src('ns-app.mjs');
  assert.match(three, /const toasts = \[\], limbs = \[\], touch = \[\], cards = \[\];/);
  assert.match(three, /if \(r\.toast \|\| r\.limbs \|\| r\.touch \|\| r\.info\) \(r\.toast \? toasts : r\.limbs \? limbs : r\.touch \? touch : cards\)\.push\(/);
  assert.match(three, /infoBottom, toasts, limbs, touch, cards, labelsPx, brainTopPlanPx \};/);
  assert.match(app, /\.\.\.\(Array\.isArray\(obstacles\.cards\) \? obstacles\.cards : \[\]\)\] : \[\];/);
});

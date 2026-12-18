// 16 December 2026 (the hunt of update 93): on a phone held sideways (844x390) at the end of the touch tutorial, the body's
// "Front (anterior)" label lay under the In button (16 by 18 px, in 2 runs of 2), for as long as the view put it there.
// The orientation labels kept off the look-around hint and the limb buttons (ns-scene-three overlayObstacles: toasts,
// limbs), not off the two groups of on-screen touch buttons, which the scene already measures (hudRectCache, touch). They
// are now handed over as a list of their own (touch) and ns-app adds them to the labels' keep-out boxes (labelRects).
// With it the same scripted tutorial run leaves no label on a touch button (2 runs of 2). A check of the wiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const scene = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');

test('the scene hands over the touch buttons as boxes, apart from the hint and the limb buttons', () => {
  const i = scene.indexOf('function overlayObstacles() {'), body = scene.slice(i, scene.indexOf('\n  }\n', i));
  // (17 December 2026, section 248: the same line now also sorts out the information card as drawn, into `cards`)
  assert.match(body, /if \(r\.toast \|\| r\.limbs \|\| r\.touch \|\| r\.info\) \(r\.toast \? toasts : r\.limbs \? limbs : r\.touch \? touch : cards\)\.push\(/);
  assert.match(body, /return \{[^}]*\btoasts, limbs, touch,/);
  // the touch groups are measured into the cache with that mark
  assert.match(scene, /#ns-device-touch:not\(\[hidden\]\) \.ns-touch-motion, #ns-device-touch:not\(\[hidden\]\) \.ns-touch-actions/);
  assert.match(scene, /quiet: true, touch: true \}\);/);
});

test('the app adds them to the orientation labels\' keep-out boxes', () => {
  const i = app.indexOf('const labelRects = obstacles ?'), decl = app.slice(i, app.indexOf(';', i));
  assert.ok(i > 0, 'the keep-out boxes of the orientation labels');
  for (const list of ['toasts', 'limbs', 'touch']) assert.ok(decl.includes(`Array.isArray(obstacles.${list}) ? obstacles.${list} : []`), `they include obstacles.${list}`);
  assert.match(app, /hud\.placeOrientation\([^)]*\), size, orientAvoid, \{[^}]*labelRects/);
});

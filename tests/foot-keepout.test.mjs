// 16 December 2026 (DESIGN-DECISIONS section 236): in a desktop window wider than tall and up to about 836 px wide, the
// bottom line of links reaches the information card's column (the card now stands above it: ns-app cardOverFoot,
// quiet.css data-ns-card-over-foot); under about 680 px wide it takes two rows, and the corner stack takes it as a
// keep-out where it stands higher than the stack's allowance (ns-scene-three footRowsPx); and the hint is placed over it
// again when its height changes. The stack's answer at 640x360, and checks of the wiring; browser-desktop-foot checks
// the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cornerStackFit, CORNER_STACK } from '../scene/src/ns-scene-three.mjs';

const scene = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
const quiet = readFileSync(new URL('../scene/example/quiet.css', import.meta.url), 'utf8');

test('at 640x360 the status card ends above the two-row bottom line, and a one-row line changes nothing', () => {
  const H = 360, g = 12, top = 40, statusH = 400, legendH = 0;
  const free = cornerStackFit({ height: H, topPx: top, gapPx: g, statusH, legendH });
  assert.equal(free.statusY + Math.min(statusH, free.statusMax), H - g - CORNER_STACK.footPx, 'without it the card ends at the allowance');
  const two = cornerStackFit({ height: H, topPx: top, gapPx: g, statusH, legendH, keepOut: { y0: 317, y1: 354 } });
  assert.ok(two.statusY + Math.min(statusH, two.statusMax) <= 317 - g / 2, 'with the two-row line the card ends half a gap above it');
  const one = cornerStackFit({ height: H, topPx: top, gapPx: g, statusH, legendH, keepOut: { y0: H - 29, y1: H - 6 } });
  assert.deepEqual(one, free, 'a one-row line lies within the allowance');
});

test('the stack takes the bottom line as a keep-out where no touch set does', () => {
  assert.match(scene, /keepOut: touchLeftRows\(W, H\) \|\| footRowsPx\(W, H\) \}\);/);
  const i = scene.indexOf('function footRowsPx(W, H) {'), fn = scene.slice(i, scene.indexOf('\n  }\n', i));
  assert.ok(i > 0);
  assert.match(fn, /querySelector\('\.preview-note'\)/);
});

test('the information card stands over the line where the line reaches its column, and the hint follows the line', () => {
  const i = app.indexOf('function cardOverFoot(sz, footH = footLineHeight()) {'), fn = app.slice(i, app.indexOf('\n      }\n', i));
  assert.ok(i > 0);
  assert.match(fn, /c\.left < f\.right && c\.right > f\.left && c\.bottom > f\.top - FOOT_LINE\.gapPx/);
  assert.match(fn, /setProperty\('--ns-card-over-foot', `\$\{Math\.ceil\(sz\.height - f\.top \+ FOOT_LINE\.gapPx\)\}px`\)/);
  assert.match(fn, /const shown = !card\.hidden && card\.offsetWidth > 0;/, 'whether the card shows is part of the key: the short card is drawn later');
  assert.match(fn, /\|\$\{shown \? 1 : 0\}`;/);
  assert.match(fn, /if \(!FOOT_LINE\.on \|\| touch \|\| !shown \|\| !\(sz\.width >= sz\.height\)\) return;/);
  assert.match(app, /if \(shell\) cardOverFoot\(size, footH\);/);
  assert.match(app, /shell\.placeToast\([^;]*`\$\{size\.width\}x\$\{size\.height\}\|\$\{footH\}\|\$\{touchKey\}`/);
  assert.match(quiet, /\.ns-app\[data-ns-card-over-foot\] \.ns-infopanel \{ bottom: var\(--ns-card-over-foot\); \}/);
});

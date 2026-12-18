// 18 December 2026 (DESIGN-DECISIONS section 249): a small desktop window wider than tall. The narrow windows' rule
// for the look-around hint (neurosurge.css, up to 600 px wide: one line across the width at the upright band's height)
// is meant for an upright window; in a window wider than tall without the touch set quiet.css gives the hint back the
// place it has from 601 px, and the limb buttons stand over the page's foot line by the style sheet in every window
// wider than tall (in an upright one since section 238), so they are clear of it while the hint is away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = n => readFileSync(new URL(`../scene/${n}`, import.meta.url), 'utf8');
const flat = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

test('up to 600 px wide the upright band\'s hint rule stands, and a window wider than tall without the touch set undoes it', () => {
  const base = flat(src('example/neurosurge.css')), quiet = flat(src('example/quiet.css')), loading = flat(src('example/loading-r302.css'));
  // (the rule this answers: left and right 12 px, no max-width, no transform, over the band)
  assert.match(base, /@media \(max-width: 600px\) \{[^@]*\.ns-shell-root \.ns-shell-toast \{ left: 12px; right: 12px; max-width: none; top: auto; transform: none; bottom: calc\(var\(--ns-gap, 12px\) \+ var\(--ns-info-portrait-vh, 36vh\) \+ 6px\); text-align: center; \}/);
  // (the hint's own place, which the new rule repeats: the middle of the foot)
  assert.match(loading, /\.ns-shell-toast \{ position: absolute; bottom: 14px; left: 50%; transform: translateX\(-50%\); box-sizing: border-box; max-width: min\(92vw, 640px\);/);
  const rule = '@media (min-aspect-ratio: 1/1) and (max-width: 600px) { body:not(:has(#ns-device-touch:not([hidden]))) .ns-shell-root .ns-shell-toast { left: 50%; right: auto; max-width: min(92vw, 640px); transform: translateX(-50%); bottom: 14px; } }';
  assert.ok(quiet.includes(rule), 'the rule for the hint in a small window wider than tall');
  // (with the touch set the rule of 16 December keeps its place between the two groups; the two rules never both apply)
  assert.ok(quiet.includes('@media (min-aspect-ratio: 1/1) and (max-width: 600px) { body:has(#ns-device-touch:not([hidden])) .ns-shell-root .ns-shell-toast { left: calc(var(--ns-touch-right, 136px) + env(safe-area-inset-left));'));
  assert.ok(quiet.indexOf(rule) > quiet.indexOf('body:has(#ns-device-touch:not([hidden])) .ns-shell-root .ns-shell-toast { left: calc(var(--ns-touch-right, 136px)'));
});

test('without the touch set the limb buttons stand over the foot line in a window wider than tall too', () => {
  const quiet = flat(src('example/quiet.css')), app = src('src/ns-app.mjs');
  // (section 238's rule for the upright windows, kept)
  assert.ok(quiet.includes('@media (max-aspect-ratio: 999/1000) { .ns-app:not(:has(#ns-device-touch:not([hidden]))) { --ns-limbs-lift: max(0px, calc(var(--ns-foot-line-top, 0px) + 4px - 34px)); } .ns-app:not(:has(#ns-device-touch:not([hidden]))) .ns-limbs { bottom: calc(34px + var(--ns-limbs-lift)); } }'));
  // (and its twin: the same lift, nothing kept above the row, where the cards stand beside it)
  assert.ok(quiet.includes('@media (min-aspect-ratio: 1/1) { .ns-app:not(:has(#ns-device-touch:not([hidden]))) .ns-limbs { bottom: calc(34px + max(0px, calc(var(--ns-foot-line-top, 0px) + 4px - 34px))); } }'));
  // (the line's top is written whatever the window's shape)
  assert.match(app, /root\.style\.setProperty\('--ns-foot-line-top', `\$\{footTopPx\}px`\);/);
  // (a one-row line, 29 px over the foot, lifts nothing: 29 + 4 - 34 < 0)
  assert.ok(29 + 4 - 34 < 0);
});

test('the hint and the limb buttons are measured again when the touch set comes or goes', () => {
  const app = src('src/ns-app.mjs');
  assert.match(app, /function touchSetShown\(\) \{\n        try \{ return Boolean\(doc && typeof doc\.querySelector === 'function' && doc\.querySelector\('#ns-device-touch:not\(\[hidden\]\)'\)\); \} catch \{ return false; \}/);
  assert.match(app, /const touchKey = touchSetShown\(\) \? 't' : '';/);
  // (in the three keys: the hint's place, the limb buttons' lift over it, and the foot line's top for the style sheet)
  assert.match(app, /shell\.placeToast\([^;]*`\$\{size\.width\}x\$\{size\.height\}\|\$\{footH\}\|\$\{touchKey\}`, size\.width >= size\.height\);/);
  assert.match(app, /shell\.clearHint\(limbHud\.box, `\$\{size\.width\}x\$\{size\.height\}\|\$\{placeLimbBar\(limbHud\.box, rowsOut\)\}\|\$\{touchKey\}\|\$\{footTop\}`\);/);
  assert.match(app, /const footTop = footLineTop\(size, `\$\{footH\}\|\$\{touchKey\}`\);/);
});

test('the foot line\'s top is measured as laid out and written before the limb buttons are measured against the hint', () => {
  const app = src('src/ns-app.mjs');
  // (from the app's own foot, not from the size the game last heard of: in the frame of a resize that size is the old one)
  assert.match(app, /const floor = r && Number\.isFinite\(r\.bottom\) && r\.height > 0 \? r\.bottom : sz\.height;\n          footTopPx = Math\.max\(0, Math\.ceil\(floor - f\.top\)\);\n          root\.style\.setProperty\('--ns-foot-line-top', `\$\{footTopPx\}px`\);/);
  assert.doesNotMatch(app, /Math\.ceil\(sz\.height - f\.top\)/);
  // (the order in the frame: the top, then the hint's place, then the limb buttons' lift, whose key holds the top)
  const i = app.indexOf('const footTop = footLineTop(size,'), j = app.indexOf('shell.placeToast(rowsOut ? rowsOut.hint'), k = app.indexOf('shell.clearHint(limbHud.box,');
  assert.ok(i > 0 && i < j && j < k, 'footLineTop, placeToast, clearHint in this order');
  // (every way out of footLineTop hands the value back)
  const fn = app.slice(app.indexOf('function footLineTop(sz, footH) {'), app.indexOf('function footLineTop(sz, footH) {') + 1400);
  assert.equal((fn.match(/return footTopPx;/g) || []).length, 4);
});

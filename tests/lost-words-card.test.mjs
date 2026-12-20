// 20 December 2026 (DESIGN-DECISIONS section 254): while the tip says the words of a lost view it is marked
// (data-ns-lost) and the style sheet gives it an opaque background, so it is drawn whole over the card it may stand on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = n => readFileSync(new URL(`../scene/${n}`, import.meta.url), 'utf8');

test('the lost view\'s words are a card of their own', () => {
  const app = src('src/ns-app.mjs'), quiet = src('src/ns-quiet.mjs'), css = src('example/quiet.css');
  // (the game says which words are the lost view's: tipCentre is set for them alone)
  assert.equal((app.match(/tipCentre = true/g) || []).length, 2, 'the lost view at the start level and at the full level');
  assert.match(app, /width: size\.width, height: size\.height, lost: tipCentre \}\);/);
  // (the quiet layer marks the tip while it shows them, and clears the mark otherwise, the layer hidden too)
  assert.match(quiet, /moving = false, lost = false \} = \{\}\) \{/);
  assert.match(quiet, /const lostNow = Boolean\(show && lost && model\);/);
  assert.match(quiet, /if \(lostNow !== lostMark\) \{ lostMark = lostNow; if \(lostNow\) tip\.setAttribute\('data-ns-lost', ''\); else tip\.removeAttribute\('data-ns-lost'\); \}/);
  assert.ok(quiet.indexOf('const lostNow') < quiet.indexOf('if (!show) return;', quiet.indexOf('const lostNow') - 2000), 'the mark is set before a hidden layer returns');
  // (an opaque background, more particular than the tip's own rules, which leave it see-through)
  const rule = /\.ns-tip\[data-ns-lost\] \{ background: rgb\(7, 11, 16\); \}/;
  assert.match(css, rule);
  assert.ok(!/\.ns-tip\[data-ns-lost\][^{]*\{[^}]*opacity/.test(css), 'no other look than the background');
});

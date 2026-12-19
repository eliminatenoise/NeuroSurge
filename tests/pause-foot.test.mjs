// 18 December 2026 (DESIGN-DECISIONS section 250): the Esc page's card and a foot line of two rows. In a window wider
// than tall the shell's card ended 28 px over the foot, a one-row line's height; under about 680 px wide the line has
// two rows and lay on the card's last 9 to 14 px. The card ends over the line's top as measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = n => readFileSync(new URL(`../scene/${n}`, import.meta.url), 'utf8');
const flat = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

test('in a window wider than tall the shell\'s card ends over the foot line\'s measured top, 28 px at least', () => {
  const quiet = flat(src('example/quiet.css'));
  const base = '@media (min-aspect-ratio: 1/1) { .ns-shell:not([hidden]) { padding-bottom: 28px; } }';
  const rule = '@media (min-aspect-ratio: 1/1) { .ns-shell:not([hidden]) { padding-bottom: max(28px, calc(var(--ns-foot-line-top, 0px) - 1px)); } }';
  assert.ok(quiet.includes(base), 'the 28 px of 21 November stay as the fallback');
  assert.ok(quiet.includes(rule), 'the rule that follows the line\'s top');
  assert.ok(quiet.indexOf(rule) > quiet.indexOf(base), 'the new rule comes after the old one');
  // (a one-row line, 29 px over the foot, leaves the 28: 29 - 1; two rows, 44 px, give 43)
  assert.equal(Math.max(28, 29 - 1), 28);
  assert.equal(Math.max(28, 44 - 1), 43);
  // (with the touch set the Esc page keeps its own, larger room: those rules are more specific and come later)
  const touch = 'body:has(#ns-app[data-ns-touch="true"]) .ns-shell[data-mode="paused"]:not([hidden]) { padding-bottom: 150px; }';
  assert.ok(quiet.includes(touch) && quiet.indexOf(touch) > quiet.indexOf(rule));
});

test('the line\'s top is written on the app root, which holds the shell', () => {
  const app = src('src/ns-app.mjs'), page = src('example/preview.html');
  assert.match(app, /root\.style\.setProperty\('--ns-foot-line-top', `\$\{footTopPx\}px`\);/);
  // (the shell's root stands inside the app's main element, so the value reaches the shell)
  const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
  assert.match(main, /^<main[^>]*class="[^"]*\bns-app\b/);
  assert.ok(main.includes('<div id="ns-shell-root" class="ns-shell-root"></div>'));
});

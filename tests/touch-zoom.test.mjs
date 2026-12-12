// Two fingers on the game's controls never zoom the page (quiet.css, at its end). touch-action: manipulation, which the
// touch set's tap buttons, Skip step, the list of movements and the limb names carried, lets two fingers pinch-zoom the
// page, and the bottom line's links had no touch-action at all: on a phone two fingers on View and Pause, on two limb
// names or on two links zoomed the page 2 to 5 times, and where the picture then filled the window no pinch undid it.
// These tests read the game page's own style sheets in the order the page loads them; tests/browser-phone-zoom.mjs
// pinches on a phone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../scene/example/${path}`, import.meta.url), 'utf8');
const page = read('preview.html');
const sheets = [...page.matchAll(/data-ns-style="\.\/([^"]+\.css)"/g)].map(m => m[1]);

// every rule that sets touch-action, in cascade order: { sheet, selectors: [...], value }
function touchRules() {
  const out = [];
  for (const sheet of sheets) {
    const css = read(sheet).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const value = /(?:^|;)\s*touch-action\s*:\s*([^;]+)/.exec(m[2]);
      if (!value) continue;
      // split a selector list at its top-level commas (not those inside :is(...))
      const selectors = []; let depth = 0, cur = '';
      for (const ch of m[1].trim()) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { selectors.push(cur.trim()); cur = ''; } else cur += ch; }
      selectors.push(cur.trim());
      out.push({ sheet, selectors: selectors.map(s => s.replace(/\s+/g, ' ')), value: value[1].trim().replace(/\s*!important$/, '') });
    }
  }
  return out;
}
const pinches = value => value === 'auto' || value === 'manipulation' || /\bpinch-zoom\b/.test(value);

test('the game page loads its style sheets and they set touch-action', () => {
  assert.ok(sheets.includes('preview.css') && sheets.includes('quiet.css'), sheets.join(', '));
  assert.ok(touchRules().length >= 5);
});

test('every control that allowed a pinch-zoom is given a touch-action without it by a later rule', () => {
  const rules = touchRules();
  const allowed = rules.flatMap((r, i) => (r.value === 'manipulation' ? r.selectors.map(s => ({ s, i, sheet: r.sheet })) : []));
  assert.ok(allowed.length >= 4, 'the tap buttons, Skip step, the list of movements and the limb names allowed it');
  for (const { s, i, sheet } of allowed) {
    const last = rules.map((r, j) => ({ r, j })).filter(({ r }) => r.selectors.includes(s)).at(-1);
    assert.ok(last.j > i && !pinches(last.r.value), `${s} (${sheet}): the last rule for it still allows a pinch-zoom (${last.r.value})`);
  }
});

test('the touch set, Skip step, the list of movements, the limb names and the bottom line take no pinch-zoom', () => {
  const rules = touchRules();
  for (const s of ['#ns-device-touch button', 'button.ns-prompt-skip', '.ns-move-chooser', '.ns-move-chooser-move', '.ns-limbs-chip', '.preview-note', '.preview-note > *']) {
    const last = rules.filter(r => r.selectors.includes(s)).at(-1);
    assert.ok(last, `${s}: no rule sets its touch-action (a pinch-zoom is allowed there)`);
    assert.ok(!pinches(last.value), `${s}: ${last.value}`);
    // a finger can still scroll the page from it
    assert.match(last.value, /pan-x/);
    assert.match(last.value, /pan-y/);
  }
  // the gaps between the touch set's buttons too
  assert.ok(rules.some(r => r.selectors.some(s => /#ns-device-touch :is\(\.ns-touch-motion, ?\.ns-touch-actions\)/.test(s)) && !pinches(r.value)));
});

test('the hold buttons, Turn and the picture keep their own touch-action, and the texts that are read can still be zoomed', () => {
  const rules = touchRules();
  assert.ok(rules.some(r => r.selectors.includes('#ns-device-touch button[data-hold]') && r.value === 'none'));
  assert.ok(rules.some(r => r.selectors.includes('#ns-device-touch [data-touch-turn]') && r.value === 'none'));
  for (const r of rules) for (const s of r.selectors) {
    // (no rule takes a pinch away from the tutorial's card or its words, or from the pause page)
    assert.ok(!/(^|\s)\.ns-prompt(-words)?$|(^|\s)\.ns-shell(-card)?$|^html$|^body$/.test(s) || pinches(r.value), `${s}: ${r.value}`);
  }
  // the page as a whole keeps the browser's zoom: switching it off for the whole page is not this change's choice
  const viewport = /<meta name="viewport" content="([^"]+)"/.exec(page)[1];
  assert.doesNotMatch(viewport, /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0*)?\b/);
});

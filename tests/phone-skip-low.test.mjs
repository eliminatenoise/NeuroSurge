// On a phone held sideways in a low window, the touch set's movement buttons stand lower, clear of Skip step (quiet.css,
// at its end). At 740x360 the tutorial's card at steps 6 and 7 reached down to y 160 and Out and In stood from y 158:
// Skip step's box, which reaches 10 px past the card's last row, lay 553 px2 on In. tests/browser-phone-skip.mjs walks
// the tutorial at 740x360, 812x375 and 844x390.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../scene/example/${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const quiet = read('quiet.css'), preview = read('preview.css');
const RULE = /@media \(orientation: landscape\) and \(min-width: 641px\) and \(max-height: 380px\) \{\s*([^{}]+)\{([^{}]*)\}\s*\}/;

// the bottom of the movement block in CSS px for a reserve of `reserve` px, from a calc() over --ns-limbs-reserve
const bottomOf = (decl, reserve) => {
  const m = /bottom:\s*calc\(var\(--ns-limbs-reserve,\s*84px\)\s*\+\s*env\(safe-area-inset-bottom\)\s*([+-])\s*(\d+)px\)/.exec(decl);
  assert.ok(m, `a bottom over the limbs' reserve (${decl})`);
  return reserve + (m[1] === '+' ? 1 : -1) * Number(m[2]);
};

test('in a low window held sideways the movement buttons stand lower than elsewhere, and only they', () => {
  const m = RULE.exec(quiet);
  assert.ok(m, 'the rule for a low window held sideways, wider than 640 px (a narrower phone has its own placement)');
  assert.match(m[1], /\.ns-app:has\(#ns-device-touch:not\(\[hidden\]\)\) \.ns-touch-motion/);
  assert.doesNotMatch(m[1], /ns-touch-actions/, 'the action buttons keep their place');
  const general = /\.ns-touch-motion,\.ns-touch-actions \{position:absolute;(bottom:[^;]+);/.exec(preview);
  assert.ok(general, 'the general placement of the two groups');
  // a touch page's reserve for the limb buttons (quiet.css: 102 px with a coarse pointer)
  const reserve = 102;
  const low = bottomOf(m[2], reserve), usual = bottomOf(general[1].replace('bottom:', 'bottom: ').replace(/\s+/g, ' '), reserve);
  assert.ok(usual - low >= 12, `at least 12 px lower (${usual} -> ${low} px from the foot)`);
  // at 740x360: two rows of 44 px with a 4 px gap; the block's top is below where Skip step's box ends at its tallest
  // card (y 169 there) and its foot stays above the bottom line's row (from about y 300)
  const top = 360 - low - (44 + 4 + 44), foot = 360 - low;
  assert.ok(top >= 172, `the block's top at 740x360: ${top}`);
  assert.ok(foot <= 300, `the block's foot at 740x360: ${foot}`);
});

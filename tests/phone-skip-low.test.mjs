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

// 16 December 2026 (DESIGN-DECISIONS section 234): the same for a window held sideways 560 to 640 px wide, which the rule
// above leaves to the narrower phones' placement (both groups 130 px over the foot). At 568x320 the card lay on Out and
// In at steps 1 and 3 to 6 and Skip step's centre on In from step 6; at 640x360 step 7 touched them.
const NARROW = /@media \(orientation: landscape\) and \(min-width: 560px\) and \(max-width: 640px\) and \(max-height: 380px\) \{\s*([^{}]+)\{([^{}]*)\}\s*\}/;
test('held sideways 560 to 640 px wide and low, the movement buttons stand under the tallest card and over the bottom line', () => {
  const m = NARROW.exec(quiet);
  assert.ok(m, 'the rule for a low window held sideways, 560 to 640 px wide');
  assert.match(m[1], /\.ns-app:has\(#ns-device-touch:not\(\[hidden\]\)\) \.ns-touch-motion/);
  assert.doesNotMatch(m[1], /ns-touch-actions/, 'the action buttons keep their place');
  const b = /bottom:\s*calc\((\d+)px \+ env\(safe-area-inset-bottom\)\)/.exec(m[2]);
  assert.ok(b, `a bottom in px over the foot (${m[2]})`);
  const low = Number(b[1]);
  const narrow = /@media \(max-width:640px\) \{[^@]*?\.ns-touch-motion,\.ns-touch-actions \{bottom:calc\((\d+)px \+ env\(safe-area-inset-bottom\)\)\}/.exec(preview);
  assert.ok(narrow && Number(narrow[1]) - low >= 40, 'lower than the narrower phones\' placement');
  // two rows of 44 px with a 4 px gap: the block's top below Skip step's box at the tallest card (step 7, y 151, and a
  // gap of 6 px), its foot above the bottom line (from y 277 at 568x320 and 317 at 640x360)
  for (const [W, H, line] of [[568, 320, 277], [640, 360, 317]]) {
    const top = H - low - (44 + 4 + 44), foot = H - low;
    assert.ok(top >= 157, `the block's top at ${W}x${H}: ${top}`);
    assert.ok(foot <= line - 6, `the block's foot at ${W}x${H}: ${foot}`);
  }
});

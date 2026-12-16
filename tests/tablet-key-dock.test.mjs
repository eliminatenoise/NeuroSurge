// 16 December 2026 (DESIGN-DECISIONS section 234): on a tablet held upright with the touch set, the colour key docks
// at the top of the bottom band for the information card's foot. The dock reckoned that foot from the limb buttons'
// room (102 px on a touch page), while the card stands over the touch buttons, 206 px up (quiet.css, --ns-touch-foot +
// 96 px): the key was not lifted, and the card lay on it (768x1024: up to 103 px with "Sources and rights" open). The
// HUD now docks the key for the card's own foot (cardReservePx, from the left-hand touch group's top), and quiet.css
// ends the card under a docked key. The dock's answer at 768x1024, and checks of the wiring; browser-tablet-key checks
// the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { portraitLegendDock, PORTRAIT_LEGEND_DOCK } from '../scene/src/ns-scene-three.mjs';

const scene = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
const quiet = readFileSync(new URL('../scene/example/quiet.css', import.meta.url), 'utf8');

test('at 768x1024 the key docked for the card\'s own foot ends above the card', () => {
  const H = 1024, g = 12, bandY1 = H - g, bandY0 = bandY1 - 0.36 * H, legendH = 157;
  const cardFoot = H - (102 + 8 + 96); // the card's foot over the touch buttons
  const old = portraitLegendDock({ bandY0, bandY1, legendH, limbsReservePx: 102, gapPx: g });
  assert.ok(old, 'docked before too');
  assert.equal(old.liftPx, 0, 'for the limb buttons\' room the key was not lifted');
  assert.ok(bandY0 + legendH > cardFoot - PORTRAIT_LEGEND_DOCK.cardMinPx, 'and reached into the card\'s least room');
  // the room cardReservePx gives there: the band's foot and the gap, less the left-hand group's top (H - 110 - 92) less 4
  const reserve = Math.ceil(bandY1 + g - ((H - 110 - 92) - 4));
  assert.equal(reserve, 206);
  const now = portraitLegendDock({ bandY0, bandY1, legendH, limbsReservePx: reserve, gapPx: g });
  assert.ok(now && now.liftPx > 0, 'lifted');
  const keyFoot = bandY0 - now.liftPx + legendH;
  assert.ok(keyFoot + PORTRAIT_LEGEND_DOCK.gapPx + PORTRAIT_LEGEND_DOCK.cardMinPx <= cardFoot + 1, `the key ends at ${keyFoot}, a card's least room above the card's foot ${cardFoot}`);
  // the card's greatest height under the docked key (quiet.css): the band less the key's room
  assert.ok(0.36 * H - now.reservePx <= cardFoot - keyFoot - PORTRAIT_LEGEND_DOCK.gapPx + 1, 'the card capped under the key');
});

test('the HUD docks the key for cardReservePx at all three places', () => {
  const i = scene.indexOf('function cardReservePx(W, H, bandY1, g) {'), fn = scene.slice(i, scene.indexOf('\n  }\n', i));
  assert.ok(i > 0);
  assert.match(fn, /const rows = touchLeftRows\(W, H\);/);
  assert.match(fn, /return Math\.max\(lr, Math\.ceil\(bandY1 \+ g - \(rows\.y0 - 4\)\)\);/);
  assert.match(fn, /if \(!\(H > W\)/, 'only in a window taller than wide');
  assert.equal(scene.split('cardReservePx(W, H, reserved.y1, g)').length - 1, 3);
  assert.doesNotMatch(scene, /limbsReservePx: limbsReservePx\(W, H\)/);
});

test('on a tablet held upright the card ends under a docked key', () => {
  assert.match(quiet, /@media \(max-aspect-ratio: 999\/1000\) and \(min-width: 641px\) \{\n  \.ns-app:has\(#ns-device-touch:not\(\[hidden\]\)\):has\(\.ns-panel-legend\[data-ns-docked="band"\]\):is\(\[data-ns-read="read"\], \[data-ns-read="more"\]\) \.ns-infopanel \{\n    max-height: max\(var\(--ns-touch-card-least\), min\(calc\(var\(--ns-info-portrait-vh, 36vh\) \+ var\(--ns-gap, 12px\) - var\(--ns-touch-foot\) - 96px\), calc\(var\(--ns-info-portrait-vh, 36vh\) - var\(--ns-portrait-legend-reserve\)\)\)\) !important;/);
});

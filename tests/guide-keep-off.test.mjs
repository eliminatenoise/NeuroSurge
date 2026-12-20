// 20 December 2026 (DESIGN-DECISIONS section 252): the floating "Try this" chip keeps off the touch buttons and the touch
// list of movements as drawn, besides the status card and the colour key (GUIDE_KEEP_OFF); with no clear place the
// step's short words go into the status card, as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GUIDE_KEEP_OFF } from '../scene/src/ns-app.mjs';

test('the chip keeps off the touch buttons and the touch list as drawn', () => {
  assert.ok(Object.isFrozen(GUIDE_KEEP_OFF));
  const parts = GUIDE_KEEP_OFF.selector.split(',').map(s => s.trim());
  assert.deepEqual(parts, ['#ns-device-touch:not([hidden]) button', '.ns-move-chooser:not([hidden])']);
  const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  // (read with the cards, every GUIDE_COVER.rectEveryFrames frames, and among the boxes the chip's place must be clear of)
  const at = app.indexOf('guideCardsPx = typeof hud.cardRectsPx');
  assert.ok(at > 0);
  const refresh = app.slice(at, app.indexOf('guideCardsAt = frames;', at));
  assert.match(refresh, /doc\.querySelectorAll\(GUIDE_KEEP_OFF\.selector\)/);
  assert.match(refresh, /guideCardsPx\.push\(\{ x0: r\.left, y0: r\.top, x1: r\.right, y1: r\.bottom \}\)/);
  assert.match(app, /!cardsPx\.some\(b => hitsBox\(r, b\)\)/, 'a place on any of them is not clear');
  // (with no clear place, in the corner layout, the step's short words go into the status card, as before)
  assert.match(app, /if \(!guideFloat && cornerPx\) \{ guideFloat = null; if \(GUIDE_CARD_SHORT\.on\)/);
});

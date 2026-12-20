// 20 December 2026 (DESIGN-DECISIONS section 253): in a window wider than tall where the limits line stops short of the
// column at the right edge (so the list is not started under it, section 245), an arrangement that, started at the top,
// still lies on the line is started under it, and the arrangement taken is drawn where it was measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHOOSER_FIT, chooserRoom } from '../scene/src/ns-app.mjs';
const F = CHOOSER_FIT;

test('an arrangement on the end of the limits line is started under it', () => {
  const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  const fit = app.slice(app.indexOf('function fitMoveChooser('), app.indexOf('function overHint('));
  assert.ok(fit.length > 500);
  // (only where the list is not already started under the line, in a window wider than tall, the line in its top third)
  assert.match(fit, /const lineFoot = wide && underLine === null && boxOk\(lineBox\) && lineBox\[1\] < view0\.height \/ 3 \? lineBox\[3\] : null;/);
  // (measured at the top, then under the line where it lies on it; the place each arrangement was measured at is kept)
  assert.match(fit, /let under = underLine, room = put\(t, under\), at = rel\(box\.getBoundingClientRect\(\)\);/);
  assert.match(fit, /if \(lineFoot !== null && boxMeet\(at, lineBox\) > 0\) \{ under = lineFoot; room = put\(t, under\); at = rel\(box\.getBoundingClientRect\(\)\); \}/);
  assert.match(fit, /if \(pick >= 0 && pick !== costs\.length - 1\) put\(CHOOSER_FIT\.tries\[pick\], unders\[pick\]\);/);
  // (a skipped arrangement keeps its place in the list of places, so the indices of the pick and the places agree)
  assert.match(fit, /if \(t\.beside && beside === null\) \{ costs\.push\(null\); unders\.push\(underLine\);/);
  // (as for the line of section 245: started under it, the list stands gapPx below its foot; 915x412, the line's foot 19)
  assert.deepEqual(chooserRoom({ cols: 2, width: 915, under: 19 }), { topPx: 19 + F.gapPx, roomPx: null });
});

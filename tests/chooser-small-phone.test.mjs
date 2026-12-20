// 20 December 2026 (DESIGN-DECISIONS section 252): the touch screen's list of an area's movements on a phone held
// sideways at 568x320. The limb row's buttons and the foot line's links count as in the way (chooserCost `controls`);
// the look-around hint counts apart (chooserCost `hint`) and in the pick only whether the list stands over it, after
// what else it lies on and before the small names; and one column of names, and two columns of 30 px names, are also
// tried beside the touch buttons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHOOSER_FIT, chooserRoom, chooserCost, chooserPick } from '../scene/src/ns-app.mjs';
const F = CHOOSER_FIT;

test('the limb row\'s buttons and the foot line\'s links are in the way', () => {
  // (568x320 beside the touch buttons: five names lay on the limb row's buttons and two links of the foot line)
  const chips = [[154, 217, 212, 261], [218, 217, 282, 261], [288, 217, 352, 261], [358, 217, 414, 261]];
  const links = [[16, 279, 102, 291], [105, 279, 176, 291], [183, 279, 268, 291], [276, 279, 371, 291]];
  const lips = [232, 95, 432, 289];
  const on = chooserCost(lips, { controls: [...chips, ...links], height: 320 });
  // (the first button ends left of the list; three are under it, 44 px high; two links, 10 px of them)
  assert.equal(on.hard, (282 - 232) * 44 + (352 - 288) * 44 + (414 - 358) * 44 + (268 - 232) * 10 + (371 - 276) * 10);
  assert.equal(on.hint, 0);
  // (the row's frame round its buttons is not among them: a list may end on it)
  assert.equal(chooserCost([306, 8, 432, 215], { controls: chips, height: 320 }).hard, 0);
  assert.equal(chooserCost([306, 8, 432, 215], { controls: [null, [0, 0, 0, 0]], height: 320 }).hard, 0, 'a missing or empty box counts for nothing');
});

test('one column stands beside the tutorial\'s card where two do not', () => {
  // (568x320: the card ends at x = 300, the touch buttons begin at x = 438)
  const card = [8, 8, 300, 89], beside = 438, right = 568 - beside + F.gapPx;
  assert.deepEqual(chooserRoom({ cols: 1, width: 568, card, beside }), { topPx: F.edgePx, roomPx: 568 - right - (card[2] + F.gapPx), rightPx: right });
  assert.ok(568 - right - (card[2] + F.gapPx) >= F.minWidthPx[1]);
  assert.deepEqual(chooserRoom({ cols: 2, width: 568, card, beside }), { topPx: card[3] + F.gapPx, roomPx: null, rightPx: right }, 'two columns: below the card, as before');
  const tries = F.tries.map(t => `${t.cols}${t.rows}${t.beside ? '-beside' : ''}`);
  for (const t of ['2short-beside', '1short-beside', '2tight-beside', '1tight-beside']) assert.ok(tries.includes(t), t);
  assert.ok(tries.indexOf('2tall-beside') < tries.indexOf('2short-beside') && tries.indexOf('2short-beside') < tries.indexOf('1short-beside'), 'taller names first, then two columns before one');
});

test('the pick: what else the list lies on, then the hint (over it or not), then the small names', () => {
  const c = (hard, soft, hint) => ({ hard, soft, hint });
  // (568x320 with the tutorial's card, the left thumb's four names, as measured: before, the small names at the top
  // right were taken (5944 px under View, Pause, Grip and Turn) over those beside the buttons (8000 px on the hint).
  // Now one column of 30 px names beside the card, which lies on nothing but the hint)
  const thumb = [c(16000, 264, 1788), c(9778, 744, 0), c(12932, 937, 179), c(8929, 869, 0), c(2688, 14885, 8000), c(1319, 14054, 8000), c(0, 5596, 3922), c(5944, 819, 0), c(0, 11128, 5513), c(0, 4689, 1150)];
  assert.equal(F.tries[chooserPick(thumb)].cols, 1);
  assert.equal(chooserPick(thumb), 6, 'one column of 30 px names beside the buttons');
  // (however little of the hint a list covers, the hint is hidden whole: the small names are not taken for less of it)
  assert.notEqual(chooserPick(thumb), 9);
  // (the full level without the card, the lips' five names: two columns of 30 px names above the limb row)
  const lips = [c(18400, 264, 2400), c(15518, 264, 3560), c(16711, 264, 2400), c(14526, 965, 1563), c(1360, 14292, 8000), c(0, 12244, 6391), c(4264, 13939, 7520), c(12763, 935, 228), c(0, 9406, 513), c(634, 9470, 6753)];
  assert.equal(chooserPick(lips), 5);
  // (where the small names lie clear of the hint and the others do not, the small ones are taken, as in section 251)
  const two = [{ cols: 2, rows: 'short', beside: true }, { cols: 2, rows: 'tight', beside: true, lastResort: true }];
  assert.equal(chooserPick([c(0, 100, 800), c(0, 50, 0)], two), 1);
  // (and the area on a touch button outweighs any of the hint)
  assert.equal(chooserPick([c(1, 0, 0), c(0, 0, 99999)], two), 1);
});

test('the fitting reads the limb row\'s buttons and the foot line\'s links as drawn', () => {
  const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  const fit = app.slice(app.indexOf('function fitMoveChooser('), app.indexOf('function overHint('));
  assert.ok(fit.length > 500);
  assert.match(fit, /hudRoot\.querySelectorAll\('\.ns-limbs button'\)/);
  assert.match(fit, /\$\{FOOT_LINE\.selector\} > a, \$\{FOOT_LINE\.selector\} > button, \$\{FOOT_LINE\.selector\} > span/);
  assert.equal((fit.match(/hint, controls \}\)/g) || []).length, 3, 'the kept list, the arrangements under the status card and the others');
  // (a kept list, and one under the status card, must lie off the hint as before)
  assert.match(fit, /if \(kept\.hard === 0 && kept\.hint === 0 && /);
  assert.match(fit, /costs1\.push\(on === 0 && cost\.hard === 0 && cost\.hint === 0 \? cost : null\);/);
});

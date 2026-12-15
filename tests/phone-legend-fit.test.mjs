// The colour key of a small upright phone at the full reading level (ns-scene-three portraitLegendFit). At 320x568 and
// 360x640 the whole key (about 170 px with its credits line) left the information card too little of the bottom band,
// so it was not docked and stood at the top of the picture over the tutorial's card and the status card, whose lines
// showed through it. It now drops whole parts there, as the corner stack's key does, and docks at the first level whose
// height leaves the card room, never above the status card's foot; tests/browser-phone-layout.mjs looks at it on the
// phones themselves.
import assert from 'node:assert/strict';
import test from 'node:test';
import { portraitLegendFit, portraitLegendDock, infoPanelRect, LEGEND_FIT, PORTRAIT_LEGEND_DOCK as R } from '../scene/src/ns-scene-three.mjs';

const band = (W, H) => { const r = infoPanelRect({ width: W, height: H }); assert.equal(r.layout, 'portrait'); return { bandY0: r.y0, bandY1: r.y1 }; };
// the parts the levels drop, as measured on a phone: the credits line, then the two key items with the rough-map note
const drop = [56, 40];
const limbs = 102; // the limb buttons' room on a touch page (quiet.css --ns-limbs-reserve)

test('a small phone\'s whole key does not dock; a level without the credits line does, and the card keeps its least room', () => {
  for (const [W, H, full] of [[320, 568, 172], [360, 640, 190]]) {
    assert.equal(portraitLegendDock({ ...band(W, H), legendH: full, limbsReservePx: limbs }), null, `${W}x${H}: the whole key`);
    const f = portraitLegendFit({ ...band(W, H), fullPx: full, dropPx: drop, limbsReservePx: limbs });
    assert.ok(f.level >= 1 && f.level <= 2, `${W}x${H}: level ${f.level}`);
    assert.ok(f.dock && f.dock.cardPx >= R.cardLeastPx, `${W}x${H}: ${JSON.stringify(f)}`);
    // the height of the level drawn: the whole key less the parts dropped and their margins
    let h = full; for (let k = 0; k < f.level; k++) h -= drop[k] + LEGEND_FIT.marginPx[k];
    assert.equal(f.legendH, h);
    assert.deepEqual(f.dock, portraitLegendDock({ ...band(W, H), legendH: h, limbsReservePx: limbs }));
    // the first level that docks: the one before it does not
    let before = full; for (let k = 0; k < f.level - 1; k++) before -= drop[k] + LEGEND_FIT.marginPx[k];
    assert.equal(portraitLegendDock({ ...band(W, H), legendH: before, limbsReservePx: limbs }), null);
  }
});

test('a key that docks whole stays whole, and a key that docks at no level is not shown', () => {
  const f = portraitLegendFit({ ...band(390, 844), fullPx: 208, dropPx: drop, limbsReservePx: limbs });
  assert.equal(f.level, 0);
  assert.deepEqual(f.dock, portraitLegendDock({ ...band(390, 844), legendH: 208, limbsReservePx: limbs }));
  assert.equal(portraitLegendFit({ ...band(820, 1180), fullPx: 172, dropPx: drop, limbsReservePx: limbs }).level, 0);
  const none = portraitLegendFit({ ...band(320, 480), fullPx: 400, dropPx: drop, limbsReservePx: limbs });
  assert.equal(none.level, 3);
  assert.equal(none.dock, null);
});

test('with the touch buttons the key is lifted far, but never above the status card\'s foot', () => {
  // the touch set's limb and movement buttons take 228 px at the foot of a small phone (quiet.css --ns-limbs-reserve),
  // so the dock lifts the key up to 216 px: at 360x640 its top was 194 px down, under a status card whose foot is at
  // 170 px, or 203 px with a limb chosen
  const touch = 228, b = band(360, 640);
  for (const foot of [182, 215]) {
    const f = portraitLegendFit({ ...b, fullPx: 250, dropPx: [56, 54], limbsReservePx: touch, topPx: foot });
    if (f.dock) assert.ok(b.bandY0 - f.dock.liftPx >= foot, `foot ${foot}: key top ${b.bandY0 - f.dock.liftPx}`);
    else assert.equal(f.level, 3);
  }
  // the same key with no foot given reaches above it
  const free = portraitLegendFit({ ...b, fullPx: 250, dropPx: [56, 54], limbsReservePx: touch });
  assert.ok(b.bandY0 - free.dock.liftPx < 182);
  // 320x568: under a status card whose foot is 197 px down there is no room for even the shortest key
  assert.deepEqual(portraitLegendFit({ ...band(320, 568), fullPx: 230, dropPx: [56, 54], limbsReservePx: touch, topPx: 197 }), { level: 3, legendH: 110, dock: null });
  // a lift limited by maxLiftPx leaves the dock as it was when the limit is not reached
  assert.deepEqual(portraitLegendDock({ ...band(390, 844), legendH: 208, limbsReservePx: touch, maxLiftPx: 400 }), portraitLegendDock({ ...band(390, 844), legendH: 208, limbsReservePx: touch }));
});

// 27 November 2026 (section 219; a check of the places of 26 November, ns-bodymap ACTION_PLACES: cut once on the start
// view's picture, one press of the brain's "back" arrow left 22 movements without a pixel inside the picture and 30
// below one tenth of their area; two presses put three out of reach of every look; at the start view the area labels hid
// three places wholly). The places are fitted to the view in the game (ns-brain VIEW_PLACES, fitViewPlaces), each time
// the brain's view settles after a change, the area labels' boxes left out; the left-arm dots move onto their places.
// These are the rules, on the atlas brain with the game's own view matrices (source mm to clip space, read in the game
// at 1600x900: the start view after the tutorial, and one press of "back") and the labels' boxes as drawn there.
// tests/browser-places.mjs measures the places in the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as NB from '../scene/src/ns-brain.mjs';
import { BODY_MOTOR_MAP, ACTION_PLACES } from '../scene/src/ns-bodymap.mjs';

const START = [0.047648558, 0, 0, 0, 0, 0.082700617, -0.009342532, -0.009341785, 0, -0.000916714, -0.002107072, -0.002106903, 0.030348711, 10.611451368, 9.468477761, 9.507718713];
const START_LABELS = [[549.7, 147, 644.7, 175], [664.2, 86, 747.2, 109], [622.5, 114.8, 752.5, 137.8], [462, 301.4, 584, 324.4], [848.8, 86, 939.8, 109], [847.5, 114.8, 977.5, 137.8], [950.8, 147, 1054.8, 175], [1016.1, 301.4, 1138.1, 324.4]];
const BACK = [0.047648558, 0, 0, 0, 0, 0.080119925, -0.008478843, -0.008478165, 0, 0.020519017, -0.004453301, -0.004452944, 0.030348711, -22.765637146, 13.168045699, 13.206990698];
const BACK_LABELS = [[545.1, 39, 640.1, 67], [457.7, 252.8, 579.7, 275.8], [955.5, 39, 1059.5, 67], [1020.3, 252.8, 1142.3, 275.8]];
const boxes = a => a.map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1 }));

const root = new URL('../', import.meta.url);
let segCache = null;
function atlasSeg() {
  if (segCache) return segCache;
  const manifest = JSON.parse(readFileSync(new URL('inputs/MESH-MANIFEST.json', root), 'utf8'));
  const readObj = rel => {
    const P = [], I = [];
    for (const line of readFileSync(new URL(rel, root), 'utf8').split('\n')) {
      if (line[0] === 'v' && line[1] === ' ') { const a = line.split(/\s+/); P.push(Number(a[1]), Number(a[2]), Number(a[3])); }
      else if (line[0] === 'f' && line[1] === ' ') { const a = line.trim().split(/\s+/).slice(1).map(s => parseInt(s, 10) - 1); for (let k = 1; k + 1 < a.length; k++) I.push(a[0], a[k], a[k + 1]); }
    }
    return { positions: Float32Array.from(P), indices: Uint32Array.from(I) };
  };
  const atlas = manifest.assets.filter(a => (a.groups || []).includes('brain')).map(a => {
    const rel = existsSync(new URL(`packets/pov-demo-assets/${a.path}`, root)) ? `packets/pov-demo-assets/${a.path}` : `packets/pov-demo-assets-r2/${a.path}`;
    return { id: a.element_id, name: a.embedded_source_name, ...readObj(rel) };
  });
  segCache = NB.segmentMotorStrips(NB.motorStripDescriptors(atlas), BODY_MOTOR_MAP, {});
  return segCache;
}
const multi = () => atlasSeg().regions.filter(r => r.actions.length >= 2);

test('balanced cuts: equal shares where nothing is covered; with a covered stretch every place still shows and none falls below its floor', () => {
  const v = Float64Array.from({ length: 60 }, (_, i) => i);
  const all = NB.balancedCuts(v, new Uint8Array(60).fill(1), 3);
  assert.deepEqual(all.cuts, [19.5, 39.5]);
  assert.equal(all.all, 1); assert.equal(all.seen, 1);
  // the middle third covered (a label): each place keeps floorAll of an equal share and shows some of the rest
  const seen = Uint8Array.from(v, x => (x >= 20 && x < 40 ? 0 : 1));
  const c = NB.balancedCuts(v, seen, 3);
  const parts = [0, 0, 0], shows = [0, 0, 0];
  v.forEach((x, i) => { const p = x < c.cuts[0] ? 0 : x < c.cuts[1] ? 1 : 2; parts[p]++; shows[p] += seen[i]; });
  assert.ok(parts.every(n => n >= NB.VIEW_PLACES.floorAll * 20), JSON.stringify(parts));
  assert.ok(shows.every(n => n >= 1), JSON.stringify(shows));
  // a cut never falls between two equal values (the medial wall's strip coordinate is one value): no rising cut, no places
  assert.equal(NB.balancedCuts(Float64Array.from([0, 0, 0, 0, 0, 0]), new Uint8Array(6).fill(1), 3), null);
  assert.equal(NB.balancedCuts(v, seen, 1), null);
  // (28 November 2026, VIEW_PLACES.seenPxMin) the last half past the picture's edge: by default the share of the whole
  // comes first and the last place shows 2 of the 30 cells that show; with seenFirst every place shows floorSeen of an
  // equal share of them and keeps at least a tenth of the whole
  const edge = Uint8Array.from(v, x => (x < 30 ? 1 : 0));
  const count = cut => { const t = [0, 0, 0], w = [0, 0, 0]; v.forEach((x, i) => { const p = x < cut.cuts[0] ? 0 : x < cut.cuts[1] ? 1 : 2; t[p]++; w[p] += edge[i]; }); return { t, w }; };
  const d = count(NB.balancedCuts(v, edge, 3)), f = count(NB.balancedCuts(v, edge, 3, undefined, undefined, undefined, undefined, { seenFirst: true }));
  assert.ok(d.t.every(n => n >= NB.VIEW_PLACES.floorMin * 20) && Math.min(...d.w) < NB.VIEW_PLACES.floorSeen * 10, JSON.stringify(d));
  assert.ok(f.w.every(n => n >= NB.VIEW_PLACES.floorSeen * 10) && f.t.every(n => n >= 0.1 * 60), JSON.stringify(f));
});

test('fitted to the start view with no label, the places are the table\'s (the table was cut from the game\'s own picker on that picture)', () => {
  const r = NB.fitViewPlaces(atlasSeg(), { clip: START, width: 1600, height: 900 });
  assert.equal(r.places.size, multi().length);
  let same = 0, worst = 0;
  for (const [id, p] of r.places) {
    const q = ACTION_PLACES[id];
    assert.ok(NB.validPlaces(p, q.cuts.length + 1), id);
    if (p.axis !== q.axis) continue;
    same++;
    worst = Math.max(worst, ...p.cuts.map((c, i) => Math.abs(c - q.cuts[i]) / (q.range[1] - q.range[0])));
  }
  assert.ok(same >= multi().length - 2, `${same} on the table's axis`);
  assert.ok(worst < 0.05, `cuts within ${worst.toFixed(3)} of each area's drawn range`);
});

for (const [name, clip, labels] of [['the start view, the labels left out', START, START_LABELS], ['one press of "back"', BACK, BACK_LABELS]]) {
  test(`fitted to ${name}: every place has a tenth of its area as seen and shows in the picture, uncovered`, () => {
    const seg = atlasSeg();
    const r = NB.fitViewPlaces(seg, { clip, width: 1600, height: 900, exclude: boxes(labels), explain: true });
    assert.equal(r.places.size, multi().length);
    for (const [id, p] of r.places) {
      const e = r.explained.find(x => x.region === id && x.axis === p.axis && x.cuts.every((c, i) => Math.abs(c - p.cuts[i]) <= (p.axis === 'y' ? 1e-5 : 1e-7)));
      const T = e.all.reduce((a, b) => a + b, 0), S = e.seen.reduce((a, b) => a + b, 0);
      e.all.forEach((n, i) => assert.ok(n / T >= 0.1, `${id} place ${i}: ${(100 * n / T).toFixed(1)} % of its area`));
      if (S >= 10 * e.seen.length) e.seen.forEach((n, i) => assert.ok(n > 0, `${id} place ${i}: shows in the picture, uncovered`));
      // the look's own rule picks by these places
      const region = seg.regionById.get(id), pl = NB.regionPlaces(region, NB.viewPlacesOf({ viewFit: { places: r.places } }, region));
      assert.equal(pl.axis, p.axis);
    }
  });
}

// 28 November 2026 (section 219; a check: after one press of "back" the toe areas lay mostly above the picture's top edge,
// and "Lift right toes" and "Lift left toes" showed 71 and 72 square px in the picture, the rest of each place past the
// edge; the rule: no place under about 150 square px at 1600x900). Every place has VIEW_PLACES.seenPxMin in the
// picture wherever its area has room for it there (0.8 of an equal share of its part in the picture), and the toes'
// places can each be pointed at there.
test('fitted to one press of "back": every place shows about 150 square px in the picture where its area has room, the toes\' among them', () => {
  const seg = atlasSeg();
  const r = NB.fitViewPlaces(seg, { clip: BACK, width: 1600, height: 900, exclude: boxes(BACK_LABELS), explain: true });
  const cellPx2 = r.cellPx * r.cellPx;
  for (const [id, p] of r.places) {
    const e = r.explained.find(x => x.region === id && x.axis === p.axis && x.cuts.every((c, i) => Math.abs(c - p.cuts[i]) <= (p.axis === 'y' ? 1e-5 : 1e-7)));
    const S = e.pic.reduce((a, b) => a + b, 0), need = Math.min(NB.VIEW_PLACES.seenPxMin, (NB.VIEW_PLACES.seenShareMax * S * cellPx2) / e.pic.length);
    e.pic.forEach((n, i) => assert.ok(n * cellPx2 >= need, `${id} place ${i}: ${n * cellPx2} square px in the picture (${need.toFixed(0)} asked)`));
    if (/_toes$/.test(id)) e.deepSeen.forEach((n, i) => assert.ok(n >= 1, `${id} place ${i}: a spot to point at in the picture`));
  }
  for (const id of ['rh_toes', 'lh_toes']) assert.ok(r.places.has(id), id);
});

// 28 November 2026 (section 219; a check: labels that stay moved after a movement fitted the places and the left-arm dots
// again with no input aimed at them, and the spots of some movements then named a neighbour). In the same view, a fit
// for labels that moved keeps every area's places that still give each place its least share, a spot to point at and
// about 150 square px in the picture, and the dots on them (ns-scene-three passes the places as fitted, `keep`).
test('a fit for labels that moved keeps the places that still do, and the dots on them', () => {
  const seg = atlasSeg();
  const dots = NB.placeRegionMarkers(seg);
  const first = NB.fitViewPlaces(seg, { clip: START, width: 1600, height: 900, exclude: boxes(START_LABELS), dots });
  // the "Belly and back" pair hidden and the leg pair 14 px lower (as after "Turn left thigh outward" with a ring shown)
  const moved = boxes(START_LABELS.filter((b, i) => i !== 2 && i !== 5).map(([x0, y0, x1, y1], i) => (i === 1 || i === 3 ? [x0, y0 + 14, x1, y1 + 14] : [x0, y0, x1, y1])));
  const again = NB.fitViewPlaces(seg, { clip: START, width: 1600, height: 900, exclude: moved, dots: first.dots, keep: first.places, explain: true });
  assert.equal(again.places.size, first.places.size);
  let same = 0;
  for (const [id, p] of again.places) {
    if (p === first.places.get(id)) { same++; continue; }
    // recut only where the places kept would have failed a rule
    const k = again.explained.find(e => e.region === id && e.kept);
    assert.ok(k && (k.score[1] < 1 || k.score[2] < 1 || k.score[0] < Math.min(NB.VIEW_PLACES.floorMin, NB.VIEW_PLACES.leastShare * k.all.length)), `${id}: recut though its places still did`);
  }
  assert.equal(again.kept, same);
  assert.ok(same >= first.places.size - 2, `${same} of ${first.places.size} areas keep their places`);
  first.dots.forEach((d, i) => { const region = seg.regions.find(q => q.isLeftArm && q.hemisphere === 'right' && q.actions.some(a => a.armActionId === d.actionId)); if (region && again.places.get(region.id) === first.places.get(region.id)) assert.equal(again.dots[i], d, `${d.actionId}: the dot stays`); });
  // without keep the same labels cut more areas again
  const fresh = NB.fitViewPlaces(seg, { clip: START, width: 1600, height: 900, exclude: moved });
  const changed = [...fresh.places].filter(([id, p]) => p.axis !== first.places.get(id).axis || p.cuts.some((c, i) => c !== first.places.get(id).cuts[i])).length;
  assert.ok(changed >= first.places.size - same, `${changed} areas cut again without keep`);
});

test('the left-arm dots move onto their own movements\' places as fitted, uncovered and apart', () => {
  const seg = atlasSeg();
  const dots = NB.placeRegionMarkers(seg);
  const r = NB.fitViewPlaces(seg, { clip: START, width: 1600, height: 900, exclude: boxes(START_LABELS), dots });
  assert.equal(r.dots.length, dots.length);
  const px = p => { const M = START, w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [((M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w + 1) * 800, (1 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w) * 450]; };
  const at = [];
  for (const d of r.dots) {
    assert.equal(d.viewPlaced, true, d.actionId);
    const region = seg.regions.find(q => q.isLeftArm && q.hemisphere === 'right' && q.actions.some(a => a.armActionId === d.actionId));
    const places = r.places.get(region.id);
    const act = NB.regionActionAt(region, d.uVertex, d.uVertex, { y: d.position[1], places });
    assert.equal(act.armActionId, d.actionId, `${d.actionId}: on its own place`);
    const [x, y] = px(d.position);
    assert.ok(!START_LABELS.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1), `${d.actionId}: not under a label (${x.toFixed(0)}, ${y.toFixed(0)})`);
    at.push([x, y]);
  }
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) assert.ok(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) >= 8, `dots ${i} and ${j} apart`);
});

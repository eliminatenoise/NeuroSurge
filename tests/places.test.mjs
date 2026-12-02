// 26 November 2026 (section 219, point 4; a browser hunt of Body update 78, finding 6: "Pull left foot up" was about 27
// square px at the start view against "Curl left big toe" at 1476; a 7 px grid of the strip met no place for 7 of 142
// movements). Each movement of an area is picked in its own place (ns-bodymap ACTION_PLACES): an equal share of the area
// as drawn at the start view, cut across the gyrus on the point's source y (the lips and the throats along the strip).
// tests/browser-places.mjs measures the places in the picture; these are the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as NB from '../scene/src/ns-brain.mjs';
import { BODY_MOTOR_MAP, ACTION_PLACES } from '../scene/src/ns-bodymap.mjs';

const map = NB.validateBodyMotorMap(BODY_MOTOR_MAP);
const withMoves = map.regions.filter(r => r.actions.length >= 2);

test('every area of two or more movements has places that tile it in order, with no gap and no overlap', () => {
  assert.ok(map.ok, map.errors.join('; '));
  assert.ok(withMoves.length >= 40);
  for (const r of withMoves) {
    assert.ok(ACTION_PLACES[r.id], `${r.id}: has places`);
    assert.ok(r.places, `${r.id}: the places reach the segmentation's region`);
    assert.equal(r.places.axis, /_(lips|throat)$/.test(r.id) ? 's' : 'y', `${r.id}: across the gyrus, except the lips and throats`);
    assert.ok(NB.validPlaces(r.places, r.actions.length), `${r.id}: one rising cut between each two movements, inside the drawn range`);
    const pl = NB.regionPlaces(r);
    assert.equal(pl.bounds.length, r.actions.length);
    for (let i = 1; i < pl.bounds.length; i++) assert.equal(pl.bounds[i][0], pl.bounds[i - 1][1], `${r.id}: place ${i} starts where ${i - 1} ends`);
    // the first and last place run on past the drawn range: every point of the area belongs to a movement
    const first = NB.regionActionPlace(r, r.actions[0].id), last = NB.regionActionPlace(r, r.actions[r.actions.length - 1].id);
    assert.equal(first.lo, -Infinity); assert.equal(last.hi, Infinity);
    const far = r.places.axis === 'y' ? 1e3 : 10;
    const at = x => NB.regionActionAt(r, x, x, r.places.axis === 'y' ? { y: x } : {});
    assert.equal(at(r.places.range[0] - far).id, r.actions[0].id);
    assert.equal(at(r.places.range[1] + far).id, r.actions[r.actions.length - 1].id);
  }
  // the validator refuses broken places
  assert.equal(NB.validPlaces({ axis: 'y', cuts: [2, 1], range: [0, 3] }, 3), false);
  assert.equal(NB.validPlaces({ axis: 'y', cuts: [1], range: [0, 3] }, 3), false);
  assert.equal(NB.validPlaces({ axis: 'x', cuts: [1, 2], range: [0, 3] }, 3), false);
  assert.equal(NB.validPlaces({ axis: 'y', cuts: [1, 4], range: [0, 3] }, 3), false);
  assert.equal(NB.validPlaces({ axis: 'y', cuts: [1, 2], range: [0, 3] }, 3), true);
});

test('the middle of every place picks its movement, also coming from either neighbour (the hold is at most a quarter of the place entered)', () => {
  let n = 0;
  for (const r of withMoves) {
    const pl = NB.regionPlaces(r), y = r.places.axis === 'y';
    const at = (x, active) => NB.regionActionAt(r, x, x, { ...(y ? { y: x } : {}), activeActionId: active });
    pl.bounds.forEach(([lo, hi], i) => {
      const id = r.actions[i].id, w = hi - lo;
      assert.equal(at((lo + hi) / 2, null).id, id, `${r.id}: the middle of ${id}`);
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= pl.bounds.length) continue;
        const from = r.actions[j].id;
        // a quarter of the way in from the neighbour's side, and the middle: the movement entered is picked
        const edge = j < i ? lo + 0.26 * w : hi - 0.26 * w;
        assert.equal(at(edge, from).id, id, `${r.id}: ${id} a quarter in, coming from ${from}`);
        assert.equal(at((lo + hi) / 2, from).id, id, `${r.id}: the middle of ${id}, coming from ${from}`);
        // just past the border, the movement being looked at is kept (no flicker at the border)
        const h = Math.min(y ? NB.PLACE_HOLD.yMm : NB.SEGMENT_DEFAULTS.hysteresisActionU, NB.PLACE_HOLD.share * w);
        const past = j < i ? lo + 0.5 * h : hi - 0.5 * h;
        assert.equal(at(past, from).id, from, `${r.id}: ${from} kept just past its border into ${id}`);
        n++;
      }
    });
  }
  assert.ok(n > 150, `${n} neighbour pairs`);
  // the equal split's hold (0.004 of s) was wider than a sixth of the hip's core; a place across the gyrus holds at most
  // 0.3 mm, about the left-arm areas' hold before
  assert.ok(NB.PLACE_HOLD.share <= 0.25 && NB.PLACE_HOLD.yMm <= 0.3);
});

test('without the point\'s y (a caller with only a strip position) an area cut across the gyrus falls back to equal shares of its core', () => {
  const r = map.regions.find(q => q.id === 'rh_hip');
  const [c0, c1] = r.core, n = r.actions.length;
  for (let i = 0; i < n; i++) assert.equal(NB.regionActionAt(r, 0, c0 + (i + 0.5) * (c1 - c0) / n).id, r.actions[i].id);
});

// the atlas brain, as the game segments it
const root = new URL('../', import.meta.url);
function atlasSeg(options = { outline: false }) {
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
  return NB.segmentMotorStrips(NB.motorStripDescriptors(atlas), BODY_MOTOR_MAP, options);
}
const triArea = (P, a, b, c) => {
  const bx = P[3 * b] - P[3 * a], by = P[3 * b + 1] - P[3 * a + 1], bz = P[3 * b + 2] - P[3 * a + 2];
  const cx = P[3 * c] - P[3 * a], cy = P[3 * c + 1] - P[3 * a + 1], cz = P[3 * c + 2] - P[3 * a + 2];
  return Math.hypot(by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx) / 2;
};

test('on the atlas brain every place lies on its area: at least 5 mm2 of strip surface each (the medial wall shared too)', () => {
  const seg = atlasSeg();
  let smallest = Infinity, at = '';
  for (const r of seg.regions) {
    if (r.actions.length < 2) continue;
    const per = new Map(), wall = new Map();
    for (const pi of r.partIndices) {
      const p = seg.parts[pi], I = p.indices, P = p.positions;
      for (let t = 0; t < I.length; t += 3) {
        const s = (p.s[I[t]] + p.s[I[t + 1]] + p.s[I[t + 2]]) / 3, y = (P[3 * I[t] + 1] + P[3 * I[t + 1] + 1] + P[3 * I[t + 2] + 1]) / 3;
        const a = triArea(P, I[t], I[t + 1], I[t + 2]), act = NB.regionActionAt(r, s, s, { y });
        per.set(act.id, (per.get(act.id) || 0) + a);
        if (p.surface === 'medial') wall.set(act.id, (wall.get(act.id) || 0) + a);
      }
    }
    for (const a of r.actions) { const m = per.get(a.id) || 0; if (m < smallest) { smallest = m; at = `${r.id}/${a.id}`; } }
    // the toes' medial wall is no longer all the first toe movement's (before: s 0 everywhere on the wall)
    if (r.id.endsWith('_toes')) assert.ok(r.actions.filter(a => (wall.get(a.id) || 0) > 10).length >= 3, `${r.id}: the wall is shared`);
  }
  assert.ok(smallest >= 5, `smallest place ${at}: ${smallest.toFixed(1)} mm2`);
});

// 27 November 2026 (section 219): placeRegionMarkers returned null because MARKERS still lists "relax_release", which the body
// map no longer has (since R558), so the game drew the legacy left-arm dots, laid out by the |x| fraction: most stood on
// a neighbouring area's place (the thumb's bend on the neck's). Now every MARKERS action the map has gets a dot inside
// its own movement's place.
test('on the atlas brain every left-arm dot stands inside its own movement\'s place and picks its own movement', () => {
  const seg = atlasSeg({}); // (as the game segments it: with the areas' drawn outlines)
  const dots = NB.placeRegionMarkers(seg);
  assert.ok(Array.isArray(dots), 'the dots are placed (not the legacy layout)');
  const want = NB.MARKERS.map(m => m.actionId).filter(id => map.regions.some(r => r.isLeftArm && r.actions.some(a => a.armActionId === id)));
  assert.ok(!want.includes('relax_release') && want.length === 11, want.join(' '));
  assert.deepEqual(dots.map(d => d.actionId), want);
  // (the places are equal shares of their areas, and some are slanting bands about 1.4 mm across, narrower than a lit dot:
  // the dot's centre stands at least the smallest margin inside its place, the place's middle)
  const r = NB.MARKER_MARGIN_MM[NB.MARKER_MARGIN_MM.length - 1], k = Math.SQRT1_2 * r;
  for (const d of dots) {
    assert.equal(d.fallback, false, `${d.actionId}: a visible dot`);
    assert.equal(d.viewChecked, true, `${d.actionId}: seen on its own place from the virtual cameras`);
    const area = seg.regions.find(q => q.isLeftArm && q.hemisphere === 'right' && q.actions.some(a => a.armActionId === d.actionId));
    // the strip under it, by the look's own rule without the dots, at its centre and on a ring of that margin round it
    for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [k, k], [-k, k], [k, -k], [-k, -k]]) {
      const q = NB.classifyRegionGaze([d.position[0] + dx, d.position[1] + dy, d.position[2] + 30], [0, 0, -1], seg, {});
      assert.ok(q.kind === 'region' && q.regionId === area.id && q.armActionId === d.actionId, `${d.actionId} at ${dx}, ${dy}: ${q.kind} ${q.regionId} ${q.armActionId}`);
    }
    // a look onto the dot picks it
    const hit = NB.classifyRegionGaze([d.position[0], d.position[1], d.position[2] + 30], [0, 0, -1], seg, { markers: dots });
    assert.equal(hit.via, 'dot'); assert.equal(hit.armActionId, d.actionId);
  }
});

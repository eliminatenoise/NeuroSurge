/** The scene's skin records take the weights the posture bake already made (ns-body bakedSkinWeights) instead of
 * searching every vertex of the same muscles a second time at the start. The records must stay exactly what a fresh
 * search gives. The cases load the game's own body from disk (tools/load-body.mjs). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { loadBody } = await import(path.join(repo, 'tools/load-body.mjs'));
const { body, inputs, rig } = await loadBody(repo);

const records = body.handSkinRecords(rig, inputs.meshesById);
// The same meshes with a copy of each positions array: equal values, but no weights of the bake are kept for them.
const copies = new Map([...inputs.meshesById].map(([id, m]) => [id, m && m.positions ? { ...m, positions: Float32Array.from(m.positions) } : m]));
const fresh = body.handSkinRecords(rig, copies);

test('the skin records made with the bake\'s weights equal those of a fresh search, value for value', () => {
  assert.ok(records.size > 200, `skin records: ${records.size}`);
  assert.deepEqual([...records.keys()].sort(), [...fresh.keys()].sort());
  for (const [id, r] of records) {
    const f = fresh.get(id);
    assert.deepEqual(Object.keys(r).sort(), Object.keys(f).sort(), id);
    for (const k of Object.keys(r)) assert.deepEqual(r[k], f[k], `${id}: ${k}`);
  }
});

test('four in five skinned muscles or more take the bake\'s weights; the records keep their own bone indices', () => {
  const clouds = rig._clouds || {};
  let reused = 0;
  for (const [id, r] of records) {
    const info = rig.meshSegment[id], p = inputs.meshesById.get(id).positions;
    const avail = (info.candidates || []).filter(s => clouds[s]);
    const w = body.bakedSkinWeights(rig, id, p, avail, 'neck') || body.bakedSkinWeights(rig, id, p, avail, 'elbow');
    if (!w) continue;
    reused++;
    assert.deepEqual(r.i0, w.ia, id); assert.deepEqual(r.i1, w.ib, id);
    const again = body.bakedSkinWeights(rig, id, p, avail, 'neck') || body.bakedSkinWeights(rig, id, p, avail, 'elbow');
    assert.notEqual(again.ia, w.ia, `${id}: each caller gets its own copy of the bone indices`);
    for (let v = 0; v < w.wa.length; v++) if (Math.fround(w.wa[v]) !== r.w0[v]) assert.fail(`${id}: weight of vertex ${v}`);
  }
  assert.ok(reused >= 0.8 * records.size, `muscles that took the bake's weights: ${reused} of ${records.size}`);
});

test('no weights are taken for another positions array, other candidate bones or the other kind of weights', () => {
  const clouds = rig._clouds || {};
  const id = [...records.keys()].find(k => {
    const info = rig.meshSegment[k], avail = (info.candidates || []).filter(s => clouds[s]);
    return body.bakedSkinWeights(rig, k, inputs.meshesById.get(k).positions, avail, 'elbow');
  });
  assert.ok(id, 'a muscle with elbow weights from the bake');
  const info = rig.meshSegment[id], p = inputs.meshesById.get(id).positions, avail = (info.candidates || []).filter(s => clouds[s]);
  assert.equal(body.bakedSkinWeights(rig, id, Float32Array.from(p), avail, 'elbow'), null);
  assert.equal(body.bakedSkinWeights(rig, id, p, avail.slice(1), 'elbow'), null);
  assert.equal(body.bakedSkinWeights(rig, id, p, avail, 'neck'), null);
  assert.equal(body.bakedSkinWeights({ ...rig }, id, p, avail, 'elbow'), null);
});

test('the records of the elbow\'s and the neck\'s muscles are made from the bake\'s own weights, not from a second search', () => {
  // bakedSkinWeights hands out the bake's own weight array (only the bone indices are copies), so a weight changed there
  // shows in a record made afterwards only when the record took the bake's weights.
  const clouds = rig._clouds || {};
  const seen = { neck: 0, elbow: 0 };
  for (const id of records.keys()) {
    const info = rig.meshSegment[id], mesh = inputs.meshesById.get(id), avail = (info.candidates || []).filter(s => clouds[s]);
    for (const kind of ['neck', 'elbow']) {
      const w = body.bakedSkinWeights(rig, id, mesh.positions, avail, kind);
      if (!w) continue;
      const v = w.wa.length >> 1, keep = w.wa[v];
      w.wa[v] = keep === 0.375 ? 0.625 : 0.375;
      try {
        const r = body.bodySkinWeights(rig, id, mesh);
        assert.equal(r.w0[v], w.wa[v], `${id} (${kind}): the record has the bake's weight`);
      } finally { w.wa[v] = keep; }
      seen[kind]++;
    }
  }
  assert.ok(seen.neck > 0 && seen.elbow > 0, `muscles checked: ${JSON.stringify(seen)}`);
});

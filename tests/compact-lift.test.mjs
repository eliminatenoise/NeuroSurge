/** The Body Worlds stack of the lightweight packs is made when the packs are built (tools/build-compact-lift.mjs,
 * packs/COMPACT-LIFT.bin) and the game takes it from that file (ns-lift-file, ns-body bodyWorldsLayersFromFile) instead
 * of computing it at every start on a phone. The file must give exactly the stack the code computes for the body
 * prepared from those packs, and it must be refused (the stack is then computed as before) for anything else. The cases
 * prepare the game's body from the lightweight packs on disk, as the page does. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { buildCompactLift, compactBodyLayers } = await import(path.join(repo, 'tools/build-compact-lift.mjs'));
const { COMPACT_LIFT_FILE, startLiftFile } = await import(path.join(repo, 'scene/src/ns-lift-file.mjs'));
const { COMPACT_PACK_INDEX_SHA256 } = await import(path.join(repo, 'lite/mobile-pack-pin.mjs'));
const { PACK_INDEX_SHA256 } = await import(path.join(repo, 'scene/src/ns-pack.mjs'));
const { editionPacks } = await import(path.join(repo, 'scene/example/edition.mjs'));
const sha256 = b => createHash('sha256').update(b).digest('hex');

const committed = fs.readFileSync(path.join(repo, 'packs', COMPACT_LIFT_FILE.file));
const raw = zlib.gunzipSync(committed);
const made = await compactBodyLayers(repo);
const { layers, meshesById, extraBones, packIndexSha256, body, rig, baked } = made;
const opts = { meshesById, extraBones, packIndexSha256 };
const bitsOf = a => new Uint32Array(a.buffer, a.byteOffset, a.length);
const sameBits = (a, b) => a.length === b.length && bitsOf(a).every((w, i) => w === bitsOf(b)[i]);
const plain = L => { const o = {}; for (const k of Object.keys(L)) if (k !== 'ms' && k !== 'fillMs') o[k] = L[k]; return o; };
const refusal = (fn, re) => assert.throws(fn, err => /^ns:body_lift: /.test(err.message) && re.test(err.message), String(re));

test('the committed stack file and its pin are what the tool makes from the lightweight packs today', async () => {
  const { gz, pin } = await buildCompactLift(repo);
  assert.equal(sha256(committed), sha256(gz), 'packs/COMPACT-LIFT.bin is not what this code makes from the lightweight packs: run node tools/build-compact-lift.mjs');
  assert.deepEqual({ ...COMPACT_LIFT_FILE }, pin, 'the pin in scene/src/ns-lift-file.mjs is not that of the file: run node tools/build-compact-lift.mjs');
  assert.equal(COMPACT_LIFT_FILE.packIndexSha256, COMPACT_PACK_INDEX_SHA256, 'the file is made for the lightweight packs the game pins');
});

test('the file gives the stack the code computes, value for value (every full-lift position bit for bit)', () => {
  const back = body.bodyWorldsLayersFromFile(new Uint8Array(raw), rig, baked, opts);
  assert.deepStrictEqual(plain(back), plain(layers));
  const a = body.bodyStackLiftedPositions(layers), b = body.bodyStackLiftedPositions(back);
  assert.deepEqual([...b.keys()], [...a.keys()], 'the same muscles, in the same order');
  assert.ok(a.size > 250, `lifted or filled muscles: ${a.size}`);
  for (const [id, p] of a) assert.ok(sameBits(p, b.get(id)), id);
  // the pose takes it as it takes a computed stack
  const pose = body.poseBodyDetailed(rig, {}, { baked, layers: back, layerAmount: 1 });
  assert.equal(pose.layers.lifted, layers.displaySelected.length);
});

test('a stack file made for other packs, another rig, another posture or other bones is refused', () => {
  const bytes = new Uint8Array(raw);
  refusal(() => body.bodyWorldsLayersFromFile(bytes, rig, baked, { ...opts, packIndexSha256: PACK_INDEX_SHA256 }), /other packs/);
  refusal(() => body.bodyWorldsLayersFromFile(bytes, rig, baked, { ...opts, extraBones: null }), /other meshes, another rig or another rule/);
  const rig2 = JSON.parse(JSON.stringify(rig));
  for (const k of Object.getOwnPropertyNames(rig)) if (!(k in rig2)) Object.defineProperty(rig2, k, { value: rig[k], enumerable: false });
  rig2.pivots.r_knee.point[0] += 0.5;
  const baked2 = body.bakeBodyPosture(rig2, meshesById, { posture: body.DEFAULT_BODY_POSTURE });
  refusal(() => body.bodyWorldsLayersFromFile(bytes, rig2, baked2, opts), /other meshes, another rig or another rule/);
  const seated = body.bakeBodyPosture(rig, meshesById, { posture: 'seated' });
  refusal(() => body.bodyWorldsLayersFromFile(bytes, rig, seated, opts), /prepared array|other meshes/);
  refusal(() => body.bodyWorldsLayersFromFile(bytes.subarray(0, bytes.length - 8), rig, baked, opts), /not whole/);
  refusal(() => body.bodyWorldsLayersFromFile(new Uint8Array(16), rig, baked, opts), /not a stack file/);
});

test('a stale file is refused when a preparation step moved the meshes; a last-bit difference (another browser\'s sine) is not', () => {
  const bytes = new Uint8Array(raw);
  const id = layers.displaySelected[0], src = meshesById.get(id).positions, keep = src.slice();
  try {
    // a muscle made a thousandth larger about its middle (a changed build step): refused
    const n = src.length / 3, c = [0, 0, 0];
    for (let i = 0; i < src.length; i++) c[i % 3] += src[i] / n;
    for (let i = 0; i < src.length; i++) src[i] = c[i % 3] + (keep[i] - c[i % 3]) * 1.001;
    refusal(() => body.bodyWorldsLayersFromFile(bytes, rig, baked, opts), /prepared array \d+ differs/);
    // one checked vertex moved by a hundredth of a millimetre: refused
    src.set(keep); src[0] += 0.01;
    refusal(() => body.bodyWorldsLayersFromFile(bytes, rig, baked, opts), /prepared array \d+ differs at value 0/);
  } finally { src.set(keep); }
  // every baked position one float step away (as a browser whose sine or power differs in the last bit): taken, and a
  // vertex the stack leaves in place lies exactly on the baked place of that browser
  const touched = [];
  try {
    for (const [, m] of baked.meshesById) { const p = m.positions; touched.push([p, p.slice()]); const u = bitsOf(p); for (let i = 0; i < u.length; i++) if (u[i] & 0x7fffffff) u[i] += 1; }
    const back = body.bodyWorldsLayersFromFile(bytes, rig, baked, opts);
    const want = body.bodyStackLiftedPositions(layers);
    let same = 0, moved = 0, worst = 0;
    for (const [mid, p] of body.bodyStackLiftedPositions(back)) {
      const b = baked.meshesById.get(mid).positions, w = want.get(mid), old = touched.find(t => t[0] === b)[1];
      for (let i = 0; i < p.length; i++) {
        if (w[i] === old[i]) { assert.equal(p[i], b[i], `${mid} ${i}`); same++; } else { moved++; worst = Math.max(worst, Math.abs(p[i] - w[i]) / Math.max(Math.abs(w[i]), Math.abs(old[i]))); }
      }
    }
    assert.ok(same > 100000 && moved > 100000, `${same} in place, ${moved} moved`);
    assert.ok(worst < 3e-7, `a moved vertex is off by ${worst} of the larger of its value and its baked value (two float steps of it at most)`);
  } finally { for (const [p, old] of touched) p.set(old); }
  assert.ok(body.bodyWorldsLayersFromFile(bytes, rig, baked, opts));
});

/** A window with a fetch that serves `files` (url -> bytes or a status) and records each request's cache mode. */
function fakeWindow(files) {
  const asked = [];
  const win = {
    AbortController, setTimeout, clearTimeout, Blob, Response, DecompressionStream, crypto: globalThis.crypto,
    fetch: async (url, init = {}) => {
      asked.push([url, init.cache]);
      const f = typeof files === 'function' ? files(url, asked.length) : files[url];
      if (typeof f === 'number') return new Response('missing', { status: f });
      return new Response(f);
    }
  };
  return { win, asked };
}

test('the page fetches the file only for the lightweight packs, checks it against its pin and unpacks it; it never fails the start', async () => {
  const url = 'https://game.test/packs/COMPACT-LIFT.bin';
  // the standard packs (the desktop's) have no file: nothing is asked for, the stack is computed as before
  assert.equal(editionPacks(new URLSearchParams('')).expectedIndexSha256, undefined);
  assert.equal(startLiftFile({ win: fakeWindow({}).win, packIndexSha256: PACK_INDEX_SHA256, url }), null);
  assert.equal(startLiftFile({ win: fakeWindow({}).win, packIndexSha256: undefined, url }), null);
  assert.equal(editionPacks(new URLSearchParams('edition=lite')).expectedIndexSha256, COMPACT_PACK_INDEX_SHA256);
  // the lightweight packs: the file, unpacked
  { const { win, asked } = fakeWindow({ [url]: committed });
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url });
    assert.equal(r.packIndexSha256, COMPACT_PACK_INDEX_SHA256); assert.ok(Buffer.from(r.bytes).equals(raw)); assert.deepEqual(asked, [[url, 'default']]); }
  // a copy left from an earlier version (other bytes): asked for once more past the cache, and taken if right then
  { const { win, asked } = fakeWindow((u, n) => (n === 1 ? committed.subarray(1) : committed));
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url });
    assert.ok(Buffer.from(r.bytes).equals(raw)); assert.deepEqual(asked.map(a => a[1]), ['default', 'reload']); }
  // wrong twice, or missing: no stack from the file, and no error thrown
  { const { win } = fakeWindow(() => Buffer.concat([committed.subarray(0, 100), Buffer.alloc(committed.length - 100)]));
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url });
    assert.equal(r.bytes, null); assert.match(r.error, /does not match its pin/); }
  { const { win } = fakeWindow({ [url]: 404 });
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url });
    assert.equal(r.bytes, null); assert.match(r.error, /HTTP 404/); }
  // a server that never answers: given up after answerMs
  { const win = { ...fakeWindow({}).win, fetch: (u, init) => new Promise((res, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))) };
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url, answerMs: 50 });
    assert.equal(r.bytes, null); }
  // a browser without DecompressionStream computes the stack
  { const { win } = fakeWindow({ [url]: committed }); delete win.DecompressionStream;
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url });
    assert.equal(r.bytes, null); }
});

test('a file that does not answer, or stops coming, is given up: it is not asked for a second time', async () => {
  const url = 'https://game.test/packs/COMPACT-LIFT.bin';
  // no answer for answerMs: the fetch is aborted, and the aborted fetch's own error does not hide that nothing came
  { const asked = [];
    const win = { ...fakeWindow({}).win, fetch: (u, init) => { asked.push(init.cache); return new Promise((res, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('signal is aborted without reason', 'AbortError')))); } };
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url, answerMs: 50 });
    assert.equal(r.bytes, null); assert.equal(r.error, 'no answer'); assert.deepEqual(asked, ['default'], 'asked for once'); }
  // the first bytes, then nothing for answerMs
  { const asked = [];
    const win = { ...fakeWindow({}).win, fetch: async (u, init) => { asked.push(init.cache); return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(committed.subarray(0, 1000))); } })); } };
    const r = await startLiftFile({ win, packIndexSha256: COMPACT_PACK_INDEX_SHA256, url, answerMs: 50 });
    assert.equal(r.bytes, null); assert.match(r.error, /^no data for /); assert.deepEqual(asked, ['default'], 'asked for once'); }
});

test('the game takes the file only with the rig of the rig file, and otherwise computes the stack as before (source)', () => {
  const app = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
  assert.match(app, /let layers = bodyRigFrom === 'file' \? await layersFromFile\(rig, baked, inputsB\.meshesById\) : null;\n\s+if \(stopped \|\| failed\) return;\n\s+if \(!layers\) \{ layers = layersFor\(rig, baked, inputsB\.meshesById\);/);
  assert.match(app, /bodyWorldsLayersFromFile\(file\.bytes, rig, baked, \{ meshesById, extraBones: armBonesForLift, packIndexSha256: file\.packIndexSha256 \}\)/);
  // taken only if it is already there when the stack is needed (a slow line computes it rather than waits)
  assert.match(app, /const file = await Promise\.race\(\[prebuiltLift\(\), LIFT_NOT_YET\]\);[^\n]*\n\s+if \(file === LIFT_NOT_YET\) \{ bodyLiftFrom = 'computed \(the stack file had not arrived\)'; return null; \}/);
  const launcher = fs.readFileSync(path.join(repo, 'scene/example/eye-view-r558.mjs'), 'utf8');
  assert.match(launcher, /packProfile\.expectedIndexSha256 \? startLiftFile\(\{ win: window, packIndexSha256: packProfile\.expectedIndexSha256 \}\) : null/);
  assert.match(launcher, /prebuiltLift = \(\) => \{ const p = liftFile; liftFile = null; return p \|\| Promise\.resolve\(null\); \}/);
});

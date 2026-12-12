#!/usr/bin/env node
// NeuroSurge: make the layer stack of the lightweight packs (packs/COMPACT-LIFT.bin) from those packs.
//
//   node tools/build-compact-lift.mjs            write the file and its pin in scene/src/ns-lift-file.mjs
//   node tools/build-compact-lift.mjs --check    build in memory and compare with the committed file and pin (exit 1 if they differ)
//
// The body is prepared exactly as the page prepares it from the lightweight packs (tools/page-body.mjs, every mesh
// read from lite/mobile-packs as the page's pack loader hands it over, the rig of the packs' rig file), then baked in
// the start posture, and its Body Worlds stack is computed (ns-body bodyWorldsLayers) and written with what it was made
// from (ns-body bodyLiftFileBytes). The tool refuses to write a file that does not give back exactly the stack it
// computed (ns-body bodyWorldsLayersFromFile). Deterministic: the same packs and code give the same bytes (fixed gzip
// settings, no dates). See packs/README.md, "The stack of the lightweight packs".
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { decodePack, validatePackIndex, packIndexRig, packedMesh, packKeyOfUrl } from '../scene/src/ns-pack.mjs';
import { COMPACT_PACK_INDEX_SHA256 } from '../lite/mobile-pack-pin.mjs';
import { loadPageBody } from './page-body.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = b => createHash('sha256').update(b).digest('hex');

/** The lightweight packs as the page reads them: the index (its bytes must match the game's pin), Map(key -> record)
 * of every mesh and the rig file. */
export function readCompactPacks(repo = root) {
  const dir = path.join(repo, 'lite', 'mobile-packs');
  const indexBytes = fs.readFileSync(path.join(dir, 'PACK-INDEX.json'));
  assert.equal(sha256(indexBytes), COMPACT_PACK_INDEX_SHA256, 'lite/mobile-packs/PACK-INDEX.json is not the index the game pins');
  const index = JSON.parse(indexBytes);
  const records = new Map();
  for (const p of validatePackIndex(index)) {
    const gz = fs.readFileSync(path.join(dir, p.file));
    assert.equal(sha256(gz), p.sha256, `${p.file} does not match the index`);
    for (const [k, r] of decodePack(zlib.gunzipSync(gz)).meshes) records.set(k, r);
  }
  const rig = packIndexRig(index), rigBytes = fs.readFileSync(path.join(dir, rig.file));
  assert.equal(sha256(rigBytes), rig.sha256, `${rig.file} does not match the index`);
  return { packIndexSha256: sha256(indexBytes), records, rigFile: JSON.parse(rigBytes.toString('utf8')) };
}

/** The page's body from the lightweight packs, baked, with its stack computed: { layers, meshesById, extraBones,
 * packIndexSha256, body, rig, baked }. */
export async function compactBodyLayers(repo = root) {
  const { packIndexSha256, records, rigFile } = readCompactPacks(repo);
  // each mesh as the pack loader hands it to the game (ns-pack packedMesh of the decoded record)
  const fetchPacked = async url => { const k = packKeyOfUrl(url), r = k && records.get(k); return r ? packedMesh({ ...r, mesh: { ...r.mesh, positions: r.mesh.positions.slice(), indices: r.mesh.indices.slice() } }) : null; };
  const { app, body, assets, inputs, meshesById, rig } = await loadPageBody(repo, { fetchPacked, rigFile });
  assert.ok(body.bodyRigMatchesFile(rig, rigFile), 'the rig built from the lightweight packs does not match their rig file');
  // the left arm's bones, as the page hands them to the stack (ns-app: the arm's build, ns-body bulkArmAssets, then
  // prepareSceneData(...).bones)
  const arm = body.bulkArmAssets(inputs.assets.arm, id => assets.SEGMENT_OF[id] || null).arm;
  const extraBones = app.prepareSceneData({ binding: inputs.binding, assets: { ...inputs.assets, arm }, placeholder: false, armTwist: 'continuous' }).bones;
  const baked = body.bakeBodyPosture(rig, meshesById, { posture: body.DEFAULT_BODY_POSTURE });
  const layers = body.bodyWorldsLayers(rig, baked, { meshesById, extraBones });
  return { layers, meshesById, extraBones, packIndexSha256, body, rig, baked };
}

/** The file's bytes (gzipped) and its pin, checked: the file gives back exactly the stack computed here. */
export async function buildCompactLift(repo = root) {
  const { layers, meshesById, extraBones, packIndexSha256, body, rig, baked } = await compactBodyLayers(repo);
  const raw = body.bodyLiftFileBytes(layers, { meshesById, extraBones, packIndexSha256 });
  const back = body.bodyWorldsLayersFromFile(raw, rig, baked, { meshesById, extraBones, packIndexSha256 });
  const plain = L => { const o = {}; for (const k of Object.keys(L)) if (k !== 'ms' && k !== 'fillMs') o[k] = L[k]; return o; };
  assert.deepStrictEqual(plain(back), plain(layers), 'the file does not give back the stack it was made from');
  const a = body.bodyStackLiftedPositions(layers), b = body.bodyStackLiftedPositions(back);
  assert.deepEqual([...b.keys()], [...a.keys()]);
  for (const [id, p] of a) {
    const q = b.get(id), x = new Uint32Array(p.buffer, p.byteOffset, p.length), y = new Uint32Array(q.buffer, q.byteOffset, q.length);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) assert.fail(`${id}: value ${i} of the full-lift positions is not given back bit for bit`);
  }
  const gz = zlib.gzipSync(raw, { level: 9, memLevel: 9 });
  gz[9] = 255; // the "operating system" byte of the gzip header: fixed, so every machine writes the same bytes
  const floats = [...a.values()].reduce((n, p) => n + p.length, 0);
  return { gz, raw, pin: { file: 'COMPACT-LIFT.bin', bytes: gz.length, sha256: sha256(gz), packIndexSha256 }, meshes: a.size, floats };
}

const PIN_RE = /(export const COMPACT_LIFT_FILE = Object\.freeze\()\{[^}]*\}(\);)/;
const pinText = pin => `{ file: '${pin.file}', bytes: ${pin.bytes}, sha256: '${pin.sha256}', packIndexSha256: '${pin.packIndexSha256}' }`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  assert.ok(process.argv.slice(2).every(a => a === '--check'), 'usage: node tools/build-compact-lift.mjs [--check]');
  const t0 = Date.now();
  const { gz, raw, pin, meshes, floats } = await buildCompactLift(root);
  const file = path.join(root, 'packs', pin.file), codePath = path.join(root, 'scene', 'src', 'ns-lift-file.mjs');
  const code = fs.readFileSync(codePath, 'utf8');
  if (!PIN_RE.test(code)) { console.error('ns-lift-file.mjs has no COMPACT_LIFT_FILE line'); process.exit(1); }
  const pinned = code.replace(PIN_RE, `$1${pinText(pin)}$2`);
  console.log(`${pin.file}  ${meshes} meshes, ${floats} values: ${(raw.length / 1e6).toFixed(2)} MB, gzipped ${(gz.length / 1e6).toFixed(2)} MB, sha256 ${pin.sha256} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (check) {
    let differs = false;
    if (!fs.existsSync(file) || sha256(fs.readFileSync(file)) !== pin.sha256) { differs = true; console.log(`DIFFERS packs/${pin.file}`); }
    if (pinned !== code) { differs = true; console.log('DIFFERS the pin in scene/src/ns-lift-file.mjs'); }
    if (differs) process.exit(1);
  } else {
    fs.writeFileSync(file, gz);
    if (pinned !== code) fs.writeFileSync(codePath, pinned);
  }
}

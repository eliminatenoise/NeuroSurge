import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { simplifyMesh } from './half-edge-mobile.mjs';
import { uncoveredVertices } from './surface-check.mjs';
import { MeshoptSimplifier } from 'meshoptimizer';
import {
  decodePack,
  encodePack,
  validatePackIndex,
  packIndexRig
} from '../../scene/src/ns-pack.mjs';

const game = new URL('../../', import.meta.url);
const packs = new URL('packs/', game);
const args = process.argv.slice(2);
const check = args[0] === '--check';
if (check) args.shift();
if (args.length && !(args.length === 2 && args[0] === '--out'))
  throw Error('Usage: build-mobile-packs.mjs [--check] [--out directory]');
const output = args.length
  ? pathToFileURL(resolve(args[1]) + '/')
  : new URL('lite/mobile-packs/', game);
const generated = new Map();
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const load = (path) => readFile(new URL(path, packs));
const sourceIndex = await load('PACK-INDEX.json');
const pins = JSON.parse(
  await readFile(new URL('sources.json', import.meta.url), 'utf8')
);
if (sha(sourceIndex) !== pins.sha256['packs/PACK-INDEX.json'])
  throw Error('Unrecognized source packs');
const index = JSON.parse(sourceIndex);
validatePackIndex(index);
const rigInfo = packIndexRig(index),
  rig = await load(rigInfo.file);
if (sha(rig) !== rigInfo.sha256) throw Error('Rig checksum mismatch');
const bindings = JSON.parse(rig).rig.meshSegment;
async function pinnedManifest(path) {
  const bytes = await readFile(new URL(path, game));
  if (sha(bytes) !== pins.sha256[path])
    throw Error('Changed source manifest: ' + path);
  return JSON.parse(bytes);
}
const bodyMetadata = await pinnedManifest('inputs/FULLBODY-MESH-MANIFEST.json');
const boneIds = new Set(
  bodyMetadata.assets.filter((a) => a.kind === 'bone').map((a) => a.element_id)
);

// Keep the same anatomical bounds in the actual triangles, not just in metadata.
function extrema(positions) {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  const lo = [0, 0, 0],
    hi = [0, 0, 0];
  for (let p = 0; p < positions.length; p += 3)
    for (let k = 0; k < 3; k++) {
      const n = positions[p + k];
      if (n < low[k]) {
        low[k] = n;
        lo[k] = p / 3;
      }
      if (n > high[k]) {
        high[k] = n;
        hi[k] = p / 3;
      }
    }
  return { indices: [...lo, ...hi], bounds: { min: low, max: high } };
}
// Gameplay and collisions use every source vertex in its original order. The
// renderer can draw a subset of source triangles without dropping those points.
function rule(pack, id, record) {
  if (pack === 'arm-brain' || brainIds.has(id)) return null;
  if (pack === 'face-muscles')
    return { floor: 50, share: 0.085, tolerance: 0.6 };
  if (pack === 'head') return { floor: 80, share: 0.03, tolerance: 0.6 };
  if (record.derived?.kind === 'cut')
    return { floor: 105, share: 0.035, tolerance: 2.5 };
  if (
    boneIds.has(id) ||
    bindings[id]?.kind === 'bone' ||
    (pack === 'arm-brain' && !record.derived)
  )
    return { floor: 40, share: 0.07, tolerance: 1.4 };
  return { floor: 42, share: 0.035, tolerance: 4 };
}
const armMetadata = await pinnedManifest('inputs/MESH-MANIFEST.json');
const brainIds = new Set(
  armMetadata.assets
    .filter((a) => a.groups.includes('brain'))
    .map((a) => a.element_id)
);
await MeshoptSimplifier.ready;
generated.set(rigInfo.file, rig);
const published = [];
for (const pack of index.packs) {
  const encoded = await load(pack.file);
  if (sha(encoded) !== pack.sha256)
    throw Error('Source checksum mismatch: ' + pack.name);
  const original = decodePack(gunzipSync(encoded)),
    entries = [];
  let vertices = 0,
    triangles = 0,
    unchanged = 0;
  for (const record of original.meshes.values()) {
    const id = record.key
      .split('/')
      .at(-1)
      .replace(/\.obj$/, '');
    const mesh = record.mesh,
      settings = rule(pack.name, id, record);
    let result = record;
    if (settings) {
      const count = mesh.indices.length / 3,
        target = Math.min(
          count,
          Math.max(settings.floor, Math.round(count * settings.share))
        );
      const { indices: extreme, bounds } = extrema(mesh.positions);
      const locked = new Uint8Array(mesh.vertexCount),
        incident = new Int32Array(mesh.vertexCount).fill(-1);
      const components = Array.from({ length: mesh.vertexCount }, (_, i) => i);
      function root(i) {
        while (i !== components[i]) {
          components[i] = components[components[i]];
          i = components[i];
        }
        return i;
      }
      function join(a, b) {
        a = root(a);
        b = root(b);
        if (a !== b) components[b] = a;
      }
      const byXYZ = new Map();
      for (let v = 0; v < mesh.vertexCount; v++) {
        const key = mesh.positions.subarray(3 * v, 3 * v + 3).join(',');
        const twin = byXYZ.get(key);
        if (twin === undefined) byXYZ.set(key, v);
        else join(v, twin);
      }
      const areas = new Float64Array(mesh.indices.length / 3);
      for (let i = 0; i < mesh.indices.length; i += 3) {
        const [a, b, c] = mesh.indices.subarray(i, i + 3);
        join(a, b);
        join(a, c);
        const x = 3 * a,
          y = 3 * b,
          z = 3 * c,
          P = mesh.positions;
        const ux = P[y] - P[x],
          uy = P[y + 1] - P[x + 1],
          uz = P[y + 2] - P[x + 2],
          vx = P[z] - P[x],
          vy = P[z + 1] - P[x + 1],
          vz = P[z + 2] - P[x + 2];
        const area =
          (uy * vz - uz * vy) ** 2 +
          (uz * vx - ux * vz) ** 2 +
          (ux * vy - uy * vx) ** 2;
        areas[i / 3] = area;
        for (const q of [a, b, c])
          if (incident[q] < 0 || areas[incident[q] / 3] < area) incident[q] = i;
      }
      function keepFace(i) {
        if (i >= 0) {
          locked[mesh.indices[i]] = 1;
          locked[mesh.indices[i + 1]] = 1;
          locked[mesh.indices[i + 2]] = 1;
        }
      }
      for (const i of extreme) keepFace(incident[i]);
      const seed = new Map();
      for (let i = 0; i < mesh.indices.length; i += 3) {
        const group = root(mesh.indices[i]),
          last = seed.get(group);
        if (last === undefined || areas[last / 3] < areas[i / 3])
          seed.set(group, i);
      }
      for (const i of seed.values()) keepFace(i);
      const tolerance =
        pack.name === 'face-muscles' || pack.name === 'head'
          ? 0.5
          : boneIds.has(id)
            ? 1
            : 2;
      for (let attempt = 0; attempt < 6; attempt++) {
        const factor = attempt < 4 ? 1 : attempt === 4 ? 2 : 4;
        const targetIndices = Math.min(
          mesh.indices.length,
          3 * Math.ceil(target * factor)
        );
        if (targetIndices >= mesh.indices.length) break;
        const [indices] = MeshoptSimplifier.simplifyWithAttributes(
          mesh.indices,
          mesh.positions,
          3,
          new Float32Array(0),
          0,
          [],
          locked,
          targetIndices,
          settings.tolerance / factor,
          ['ErrorAbsolute', 'Permissive']
        );
        if (indices.length < 3 || indices.length >= mesh.indices.length)
          continue;
        const present = new Set(indices);
        const extremaSeen = extreme.every((v, k) => {
          const coord = k % 3,
            expected = mesh.positions[3 * v + coord];
          if (present.has(v)) return true;
          for (const j of present)
            if (mesh.positions[3 * j + coord] === expected) return true;
          return false;
        });
        const missed = uncoveredVertices(
          mesh.positions,
          indices,
          bounds,
          tolerance
        );
        if (missed.length || !extremaSeen) {
          const cells = new Set(),
            cell = 2 * tolerance;
          for (const v of missed) {
            const pt = mesh.positions.subarray(3 * v, 3 * v + 3);
            const key = [
              Math.floor(pt[0] / cell),
              Math.floor(pt[1] / cell),
              Math.floor(pt[2] / cell)
            ].join(',');
            if (!cells.has(key)) {
              keepFace(incident[v]);
              cells.add(key);
            }
          }
          if (!extremaSeen)
            for (const v of extreme) {
              for (let i = 0; i < mesh.indices.length; i += 3)
                if (
                  mesh.indices[i] === v ||
                  mesh.indices[i + 1] === v ||
                  mesh.indices[i + 2] === v
                )
                  keepFace(i);
            }
          continue;
        }
        result = {
          ...record,
          mesh: {
            ...mesh,
            indices,
            faceCount: indices.length / 3,
            polygonCount: indices.length / 3
          },
          derived: {
            kind: 'mobile',
            baseVertices: mesh.vertexCount,
            baseTriangles: count,
            sourceVertices: record.derived?.sourceVertices ?? mesh.vertexCount,
            sourceTriangles: record.derived?.sourceTriangles ?? count,
            verifiedFullVertexDistanceMm: tolerance,
            sourceOrderRetained: true
          }
        };
        break;
      }
    }
    if (settings) {
      const tolerance =
        pack.name === 'face-muscles' || pack.name === 'head'
          ? 0.5
          : boneIds.has(id)
            ? 1
            : 2;
      const q = simplifyMesh(mesh.positions, mesh.indices, {
        maxDevMm: tolerance,
        maxEdgeMm: 80,
        minTriangles: settings.floor
      });
      if (q.indices.length < result.mesh.indices.length) {
        const byCoordinate = new Map();
        for (let v = 0; v < mesh.vertexCount; v++)
          byCoordinate.set(
            mesh.positions.subarray(3 * v, 3 * v + 3).join(','),
            v
          );
        const newToSource = Array.from(
          { length: q.positions.length / 3 },
          (_, v) =>
            byCoordinate.get(q.positions.subarray(3 * v, 3 * v + 3).join(','))
        );
        if (newToSource.some((i) => i === undefined))
          throw Error('Simplifier introduced a new position: ' + id);
        const indices = q.indices.map((v) => newToSource[v]),
          bounds = extrema(mesh.positions).bounds,
          actual = extrema(q.positions).bounds;
        if (
          JSON.stringify(bounds) === JSON.stringify(actual) &&
          !uncoveredVertices(mesh.positions, indices, bounds, tolerance).length
        ) {
          result = {
            ...record,
            mesh: {
              ...mesh,
              indices,
              faceCount: indices.length / 3,
              polygonCount: indices.length / 3
            },
            derived: {
              kind: 'mobile',
              method: 'bounded half-edge collapse',
              baseVertices: mesh.vertexCount,
              baseTriangles: mesh.indices.length / 3,
              sourceVertices:
                record.derived?.sourceVertices ?? mesh.vertexCount,
              sourceTriangles:
                record.derived?.sourceTriangles ?? mesh.indices.length / 3,
              verifiedFullVertexDistanceMm: tolerance,
              sourceOrderRetained: true
            }
          };
        }
      }
    }
    if (result === record) unchanged++;
    vertices += result.mesh.vertexCount;
    triangles += result.mesh.indices.length / 3;
    entries.push(result);
  }
  const raw = encodePack({
    name: pack.name,
    licence: original.licence,
    entries
  });
  const bytes = gzipSync(raw, { level: 9 });
  generated.set(pack.file, bytes);
  published.push({
    ...pack,
    detail: 'coarse',
    bytes: bytes.length,
    rawBytes: raw.length,
    sha256: sha(bytes),
    vertices,
    triangles,
    fullVertices: pack.vertices,
    fullTriangles: pack.triangles,
    unchangedGeometry: unchanged
  });
  console.log(
    pack.name,
    entries.length,
    vertices,
    triangles,
    bytes.length,
    unchanged
  );
}
const manifest = {
  format: index.format,
  detail: 'coarse',
  codec: 'gzip',
  sourceIndexSha256: sha(sourceIndex),
  note: 'All original anatomical mesh keys and source identities are present. The mobile packs store lower-detail display surfaces. Each mesh retains the Full vertex positions, their order, bounds and source identities. All brain surfaces retain their Full triangles. Other surfaces use simplified render triangles. The body rig is unchanged.',
  rights:
    'All source credits and licences in each pack apply to its mobile adaptations. See CREDITS-AND-LICENCES.md and ASSET-ATTRIBUTION-INDEX.md in the game.',
  rig: index.rig,
  packs: published
};
const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
validatePackIndex(manifest);
generated.set('PACK-INDEX.json', bytes);
if (!check) await mkdir(output, { recursive: true });
for (const [name, payload] of generated) {
  const dest = new URL(name, output);
  if (check) {
    if (!Buffer.from(payload).equals(await readFile(dest)))
      throw Error('Output mismatch: ' + name);
  } else {
    const temp = new URL(name + '.' + process.pid + '.tmp', output);
    await writeFile(temp, payload);
    await rename(temp, dest);
  }
}
console.log('index', sha(bytes));

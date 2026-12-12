/** The bones' cartilage and end values (ns-detail boneEndWeights) are read only by the WebGL renderer's bone shader. A
 * page that made no WebGL renderer draws with the software renderer for good, so its body set-up (createScene setBody)
 * no longer searches every bone vertex for them. These cases read the source: nothing else may come to read them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../scene/src/${name}`, import.meta.url), 'utf8');
const three = read('ns-scene-three.mjs'), canvas = read('ns-scene-canvas.mjs');

test('the software renderer reads only position, normal, colour, sulcus and tendon, never the bone ends', () => {
  assert.ok(!/nsBoneEnd|boneEnd/i.test(canvas), 'ns-scene-canvas.mjs names no bone-end value');
  const names = new Set([...canvas.matchAll(/attributes\.([A-Za-z0-9_]+)/g)].map(m => m[1]));
  assert.deepEqual([...names].sort(), ['color', 'normal', 'nsSulc', 'nsTendon', 'position']);
  assert.ok(!/attributes\[|getAttribute\(/.test(canvas), 'no attribute is read by a computed name');
});

test('in the scene the bone ends are set on a bone\'s geometry and declared only in the WebGL bone shader', () => {
  const uses = [...three.matchAll(/nsBoneEnd/g)].map(m => three.slice(three.lastIndexOf('\n', m.index) + 1, three.indexOf('\n', m.index)));
  assert.ok(uses.length >= 3, 'the attribute, its varying and the geometry\'s attribute');
  for (const line of uses) assert.ok(/attribute vec2 nsBoneEnd|vNsBoneEnd = nsBoneEnd|setAttribute\('nsBoneEnd'|^\s*\/\//.test(line), line.trim().slice(0, 120));
});

test('setBody computes the bone ends only when the page made a WebGL renderer, which is made at the start or never', () => {
  const at = three.indexOf('boneEnds = boneEndWeights(');
  assert.ok(at > 0);
  const line = three.slice(three.lastIndexOf('\n', at) + 1, at);
  assert.match(line, /^\s*if \(gpuRenderer\) try \{ $/);
  const sets = [...three.matchAll(/\bgpuRenderer\s*=(?!=)\s*([^;\n]*)/g)].map(m => m[1].trim());
  assert.deepEqual(sets.map(s => s.startsWith('new THREE.WebGLRenderer') ? 'new' : s), ['new', 'null'], 'made once at the start; dropped at once on a handheld software GL');
  const made = three.indexOf('gpuRenderer = new THREE.WebGLRenderer'), body = three.indexOf('function setBody(');
  assert.ok(made > 0 && made < body, 'the renderer is chosen before any body is set');
});

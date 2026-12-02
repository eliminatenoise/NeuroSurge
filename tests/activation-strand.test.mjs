import test from 'node:test';
import assert from 'node:assert/strict';
import {STRAND, strandPath, strandSeed, surfaceContact} from '../scene/src/ns-activation-strand.mjs';

test('one continuous core joins the original endpoints and becomes steady at a fixed clock', () => {
  const start = [0, 0, 0], end = [0, 0, -1], seed = strandSeed('left elbow');
  const points = new Float64Array(3 * (STRAND.segments + 1));
  assert.equal(strandPath(points, start, end, seed, 0), true);
  assert.deepEqual([...points.slice(0, 3)], start);
  assert.deepEqual([...points.slice(-3)], end);
  assert.ok(points.some((value, i) => i % 3 !== 2 && Math.abs(value) > 0.004));
  const rest = points.slice();
  strandPath(points, start, end, seed, 0);
  assert.deepEqual(points, rest);
  strandPath(points, start, end, seed, 0.35);
  assert.notDeepEqual(points, rest);
  assert.deepEqual([...points.slice(0, 3)], start);
  assert.deepEqual([...points.slice(-3)], end);
  assert.equal(STRAND.profile.filter(x => x === 1).length, 1);
  assert.equal(strandPath(points, end, end, seed, 1), false);
});

test('the endpoint comes from a real posed surface sample facing the camera', () => {
  const positions = [0, 0, -1, 0, 0, 1, 0, 1, 0];
  assert.equal(surfaceContact(positions, 3, [0,0,0], {x:0,y:0,z:5}, 121), 1);
  assert.equal(surfaceContact(positions, 3, [0,0,0], {x:0,y:0,z:-5}, 121), 0);
});

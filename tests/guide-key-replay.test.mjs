/** The tutorial counts a key's move of a leg or the right arm once the limb's end is GUIDE_KEY_MOVE minM from where it
 * was when the key went down (ns-app stepLimbHoldCore, guideKeyFrom). The timed replay of the keys (stepKeyedBodyLimb,
 * replayPrimaryArm) runs the hold more than once in one frame; a later run in the same frame must go on from the run
 * before it, or the distance starts again on every run and a held key's move is not counted. Source checks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = await readFile(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');

test('a later run of the hold in the same frame keeps the place the key went down at', () => {
  assert.match(src, /if \(guideKeyFrom\.limb !== limb \|\| \(guideKeyFrom\.frame !== frames - 1 && guideKeyFrom\.frame !== frames\)\) guideKeyFrom = \{ limb, frame: frames, x: null, z: null \};/);
  assert.equal(src.split('guideKeyFrom = { limb, frame: frames, x: null, z: null }').length - 1, 1, 'one place starts it again');
  // the replay runs the hold for each of its steps in one frame
  const i = src.indexOf('function stepKeyedBodyLimb('), body = src.slice(i, src.indexOf('\n      function ', i + 10));
  assert.match(body, /stepLimbHold\(dt,out,null,step\.axes,stamp\);/);
});

test('the same rule on a short model: two runs a frame, a held key, the end moving 5 mm a run', () => {
  // (frames: the frame counter; a run: one call of the hold; minM 30 mm)
  const count = sameFrameGoesOn => {
    let from = { frame: -10, x: null }, at = 0, counted = 0;
    for (let frame = 0; frame < 20; frame++) for (let run = 0; run < 2; run++) {
      if (!(from.frame === frame - 1 || (sameFrameGoesOn && from.frame === frame))) from = { frame, x: null };
      from.frame = frame;
      if (from.x === null) from.x = at;
      at += 0.005;
      if (at - from.x >= 0.03) counted++;
    }
    return counted;
  };
  assert.equal(count(false), 0, '(each run starting again: never counted)');
  assert.ok(count(true) > 0, 'counted once the end is 30 mm on');
});

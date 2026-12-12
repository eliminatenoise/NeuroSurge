// 12 December 2026 (ns-cue-place MOTOR_CUE_GATE): a ring or a sign of the tutorial's first two steps is kept while
// nothing it was found from moves, for at most a few frames, instead of being worked out again in every frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOTOR_CUE_GATE, motorCueKey, createMotorCueGate, createMotorCue } from '../scene/src/ns-cue-place.mjs';

const spots = () => [{ key: 'hand|right', id: 'hand', x: 400.2, y: 300.4, front: true }, { key: 'toes|right', id: 'toes', x: 520, y: 260, front: true }];

test('the key changes when an area moves a pixel, the pointer moves, the size or the step changes, and not otherwise', () => {
  const k = motorCueKey(spots(), { x: 800, y: 300 }, 1600, 900, 'lookStrip|0');
  assert.equal(motorCueKey(spots(), { x: 800.3, y: 299.8 }, 1600, 900, 'lookStrip|0'), k, 'less than half a pixel is the same');
  const moved = spots(); moved[1].x += 1;
  assert.notEqual(motorCueKey(moved, { x: 800, y: 300 }, 1600, 900, 'lookStrip|0'), k, 'an area a pixel to the side');
  const behind = spots(); behind[0].front = false;
  assert.notEqual(motorCueKey(behind, { x: 800, y: 300 }, 1600, 900, 'lookStrip|0'), k, 'an area now behind the camera');
  assert.notEqual(motorCueKey(spots(), { x: 801, y: 300 }, 1600, 900, 'lookStrip|0'), k, 'the pointer a pixel on');
  assert.notEqual(motorCueKey(spots(), null, 1600, 900, 'lookStrip|0'), k, 'no pointer');
  assert.notEqual(motorCueKey(spots(), { x: 800, y: 300 }, 1280, 720, 'lookStrip|0'), k, 'another size');
  assert.notEqual(motorCueKey(spots(), { x: 800, y: 300 }, 1600, 900, 'pressArea|0'), k, 'the second step');
  assert.notEqual(motorCueKey(spots(), { x: 800, y: 300 }, 1600, 900, 'lookStrip|1'), k, 'a press held');
  assert.notEqual(motorCueKey(spots().slice(1), { x: 800, y: 300 }, 1600, 900, 'lookStrip|0'), k, 'an area fewer');
});

test('a ring found is kept for everyFrames frames while the key is the same, then worked out again', () => {
  const g = createMotorCueGate(), n = MOTOR_CUE_GATE.everyFrames;
  assert.ok(n >= 2 && n <= 30, `a few frames (${n})`);
  assert.equal(g.need('a', 100), true, 'nothing kept yet');
  const ring = { ring: { key: 'hand|right', x: 400, y: 300 }, edge: null };
  g.keep('a', 100, ring);
  for (let f = 101; f < 100 + n; f++) assert.equal(g.need('a', f), false, `frame ${f}: kept`);
  assert.equal(g.last(), ring);
  assert.equal(g.need('a', 100 + n), true, 'after everyFrames frames it is worked out again');
  assert.equal(g.need('b', 101), true, 'a new key: worked out again at once');
  assert.equal(g.need('a', 99), true, 'a frame number that went back');
  g.reset();
  assert.equal(g.need('a', 101), true, 'reset forgets it');
});

test('nothing found keeps nothing: the next frame tries again, as before', () => {
  const g = createMotorCueGate();
  g.keep('a', 10, null);
  assert.equal(g.need('a', 11), true);
  g.keep('a', 11, { ring: null, edge: null });
  assert.equal(g.need('a', 12), true);
  const edge = { ring: null, edge: { key: 'toes|right', x: 30, y: 30, angle: -1.57 } };
  g.keep('a', 12, edge);
  assert.equal(g.need('a', 13), false, 'a sign is kept like a ring');
  g.keep('a', 13, null);
  assert.equal(g.need('a', 14), true, 'and forgotten when the cue found nothing');
});

test('kept, the motor cue asks the page nothing; worked out again, it asks as before', () => {
  // (the cue as the game drives it: the gate in front of createMotorCue, every area pressable with room)
  const cue = createMotorCue(), g = createMotorCueGate();
  let asked = 0;
  const takes = () => { asked++; return true; };
  const frame = f => {
    const s = spots(), k = motorCueKey(s, { x: 410, y: 300 }, 1600, 900, 'lookStrip|0');
    if (!g.need(k, f)) return g.last();
    const got = cue.step({ spots: s, width: 1600, height: 900, near: { x: 410, y: 300 }, takes });
    g.keep(k, f, got);
    return got;
  };
  const first = frame(1);
  assert.equal(first.ring.key, 'hand|right');
  const once = asked;
  assert.ok(once > 0);
  for (let f = 2; f <= MOTOR_CUE_GATE.everyFrames; f++) assert.equal(frame(f).ring.key, 'hand|right', `frame ${f}`);
  assert.equal(asked, once, 'no try in the kept frames');
  frame(1 + MOTOR_CUE_GATE.everyFrames);
  assert.ok(asked > once, 'tried again after everyFrames frames');
});

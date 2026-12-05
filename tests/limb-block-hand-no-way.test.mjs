/** The left arm, pushed as its hand's move, is no longer swung on by a press that makes no way (ns-limb-pace LIMB_BLOCK
 * handNoWay, handNoWayCount). Pure checks on one line, with the press as ns-app makes it for the left arm: the chosen
 * limb comes toward the arm by a fixed step a frame while the key is held and waits at the stop; the press moves the
 * hand by what the key's move asked past the stop, with no test beforehand of whether that takes the arm out of the way
 * (the hand goes where it is pushed and the arm follows it in the next step). Where the two touch near the shoulder, a
 * push of the hand hardly moves the arm's face. The rule reads what each press did: the overlap fell, or the chosen limb
 * went on, by at least clearShare of it; after handNoWay presses in a row that did neither, none is made until one of
 * those happens or the press ends. They establish what this display rule computes; nothing here says anything about a
 * real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const app = await import(path.join(repo, 'scene/src/ns-app.mjs'));

const o = P.LIMB_BLOCK, slack = app.LIMB_PUSH.slackM, maxStep = app.LIMB_PUSH.maxStepM;

/** frames of a held key against the left arm: the chosen limb's face at x, the arm's face at y (overlap x - y), the pair
 * blocking since the first touch at slackM. reach: the share of a push of the hand that moves the arm's face (1: all of
 * it; little where the two touch near the shoulder). rule: whether handNoWay is applied (false: every press is made, as
 * the left arm had it). The press acts on the arm one frame later (the hand's move is taken in the next step). Returns
 * the chosen limb's travel, how far the hand was pushed in all, and the presses made. */
function hold({ frames, stepM, penStart, reach, rule = true }) {
  let x = penStart, y = 0, hand = 0, made = 0, way = null, owed = 0;
  for (let f = 0; f < frames; f++) {
    y += owed * reach; owed = 0; // (last frame's push of the hand, taken in this step)
    const penNow = x - y;
    const past = s => penNow + stepM * s - P.blockAllowM(penNow, slack, s === 1, o);
    const share = P.blockedShare(past, o), move = stepM * share;
    x += move;
    if (!(share < 1)) { way = null; continue; }
    const p = P.pressStepM(past(1), maxStep, o);
    if (!(p > 0)) { way = null; continue; }
    if (rule) {
      const n = P.handNoWayCount(way, x - y, way ? x - way.x : 0, o);
      if (n >= o.handNoWay) { way = { ...way, n }; continue; }
      way = { penM: x - y, stepM: p, x, n };
    }
    owed = p; hand += p; made++;
  }
  return { travelM: x - penStart, handM: hand, made };
}

test('LIMB_BLOCK handNoWay, handNoWayCount: a press made way when the overlap fell or the chosen limb went on by clearShare of it', () => {
  assert.equal(o.handNoWay, 4);
  const prev = { penM: 0.012, stepM: 0.01, n: 2 };
  assert.equal(P.handNoWayCount(null, 0.012, 0), 0, 'the first press: nothing to read yet');
  assert.equal(P.handNoWayCount(prev, 0.008, 0), 0, 'the overlap fell 4 mm after a 10 mm press: way made');
  assert.equal(P.handNoWayCount(prev, 0.012, 0.004), 0, 'the chosen limb went on 4 mm: way made');
  assert.equal(P.handNoWayCount(prev, 0.0105, 0.002), 0, '(both together: 3.5 mm, more than clearShare of the press)');
  assert.equal(P.handNoWayCount(prev, 0.012, 0.001), 3, 'neither: one more press in a row that made no way');
  assert.equal(P.handNoWayCount(prev, 0.013, 0), 3, 'deeper: no way made');
  assert.equal(P.handNoWayCount({ penM: 0.012, stepM: 0.01 }, 0.012, 0), 1, '(no count kept: the first that made none)');
  for (const bad of [{ penM: NaN, stepM: 0.01, n: 2 }, { penM: 0.012, stepM: undefined, n: 2 }]) assert.equal(P.handNoWayCount(bad, 0.012, 0), 0, '(nothing to read: as the first press)');
});

test('LIMB_BLOCK handNoWay: a press near the shoulder no longer swings the hand on while the chosen limb stays', () => {
  for (const reach of [0, 0.05, 0.1]) for (const stepM of [0.004, 0.02, 0.04]) {
    const swept = hold({ frames: 180, stepM, penStart: 0.012, reach, rule: false });
    assert.ok(swept.handM > 0.5 && swept.travelM < 0.15 * swept.handM, `(without the rule: the hand pushed ${swept.handM.toFixed(2)} m in 180 frames, the chosen limb ${(swept.travelM * 1000).toFixed(0)} mm; ${reach} of a push reaches the face, ${stepM * 1000} mm a frame)`);
    const now = hold({ frames: 180, stepM, penStart: 0.012, reach });
    assert.ok(now.made <= o.handNoWay + 1, `${reach} of a push reaches the face, ${stepM * 1000} mm a frame: ${now.made} presses, then none`);
    assert.ok(now.handM <= (o.handNoWay + 1) * maxStep + 1e-9, `the hand is pushed ${(now.handM * 1000).toFixed(0)} mm in all, not on and on`);
  }
});

test('LIMB_BLOCK handNoWay: where pushing the hand does take the arm out of the way, the press goes on as before', () => {
  for (const reach of [0.5, 0.8, 1]) for (const stepM of [0.004, 0.02, 0.04]) {
    const before = hold({ frames: 180, stepM, penStart: 0.012, reach, rule: false });
    const now = hold({ frames: 180, stepM, penStart: 0.012, reach });
    assert.ok(now.travelM > 0.25, `${reach} of a push reaches the face, ${stepM * 1000} mm a frame: the chosen limb goes on ${(now.travelM * 1000).toFixed(0)} mm`);
    assert.ok(now.travelM >= 0.9 * before.travelM, `as far as without the rule (${(before.travelM * 1000).toFixed(0)} mm)`);
  }
});

/** frames of a key held, let go and held again against the left arm (pattern: whether the key is down, frame by frame),
 * in ns-app's order: the chosen limb's move and the press asked; on a frame the chosen limb did not move, the count
 * ends unless the press is asked of its pair (handWayEnds; ends false: as before, the count was read only on a frame the
 * chosen limb moved), and with neither a move nor a press nothing else is done that frame; then the press of the pair,
 * as in `hold` above. Returns the presses made while the key was down, run by run. */
function holdAgain({ pattern, stepM, penStart, reach, ends = true }) {
  const KEY = 'leftLeg>leftArm';
  let x = penStart, y = 0, way = null, owed = 0, run = -1;
  const made = [];
  for (let f = 0; f < pattern.length; f++) {
    y += owed * reach; owed = 0;
    if (pattern[f] && !pattern[f - 1]) made[++run] = 0;
    const penNow = x - y;
    let move = 0, p = 0;
    if (pattern[f]) {
      const past = s => penNow + stepM * s - P.blockAllowM(penNow, slack, s === 1, o);
      const share = P.blockedShare(past, o);
      move = stepM * share; x += move;
      if (share < 1) p = P.pressStepM(past(1), maxStep, o);
    }
    const moved = move > 0.0004;
    if (ends && way && P.handWayEnds(way.key, moved, p > 0 ? KEY : null)) way = null;
    if (!moved && !(p > 0)) continue;
    if (!(p > 0)) { way = null; continue; } // (a frame the chosen limb moved with no press of the pair ends the count)
    const n = P.handNoWayCount(way, x - y, way ? x - way.x : 0, o);
    if (n >= o.handNoWay) { way = { ...way, n }; continue; }
    way = { key: KEY, penM: x - y, stepM: p, x, n };
    owed = p; made[run]++;
  }
  return made;
}

test('LIMB_BLOCK handNoWay, handWayEnds: letting go of the key ends the count, also while the chosen limb stands still', () => {
  const K = 'leftLeg>leftArm';
  assert.equal(P.handWayEnds(K, false, null), true, 'no move, no press asked (the key let go): it ends');
  assert.equal(P.handWayEnds(K, false, 'leftLeg>rightArm'), true, 'no move, the press asked of another pair: it ends');
  assert.equal(P.handWayEnds(K, false, K), false, 'no move, the press still asked of its pair: it stays');
  assert.equal(P.handWayEnds(K, true, null), false, '(a frame the chosen limb moved: the push reads each pair itself)');
  assert.equal(P.handWayEnds(null, false, null), false, '(no count: nothing to end)');
  // held into a contact near the shoulder, where a push of the hand hardly moves the arm: handNoWay presses, then none
  // while the key stays down; let go for a few frames, the chosen limb still, and held again: the presses start again
  const pattern = [...Array(60).fill(true), ...Array(10).fill(false), ...Array(60).fill(true)];
  for (const reach of [0, 0.05]) for (const stepM of [0.004, 0.02]) {
    const now = holdAgain({ pattern, stepM, penStart: 0.012, reach });
    assert.equal(now[0], o.handNoWay, `(the first hold: ${now[0]} presses, then none; ${reach} of a push reaches the face, ${stepM * 1000} mm a frame)`);
    assert.equal(now[1], o.handNoWay, `held again after it was let go: ${now[1]} presses, as the first time`);
    const before = holdAgain({ pattern, stepM, penStart: 0.012, reach, ends: false });
    assert.equal(before[0], o.handNoWay);
    assert.equal(before[1], 0, '(before: the count stood over the release, and the next hold was refused at once)');
  }
  // never more than handNoWay presses in one hold, however often the key is let go and held again
  const taps = [];
  for (let i = 0; i < 6; i++) taps.push(...Array(20).fill(true), ...Array(3).fill(false));
  for (const n of holdAgain({ pattern: taps, stepM: 0.02, penStart: 0.012, reach: 0 })) assert.ok(n <= o.handNoWay);
});

test('LIMB_BLOCK handNoWay: the wiring in the game (the count ends on a frame the chosen limb did not move and no press is asked of its pair)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
  const i = src.indexOf('function stepLimbPush(out, dt) {'), body = src.slice(i, src.indexOf('\n      function ', i + 10));
  assert.match(body, /if \(P\.handWay && NsPace\.handWayEnds\(P\.handWay\.key, moved, pressM > 0 \? `\$\{mover\}>\$\{press\.other\}` : null\)\) P\.handWay = null;\n\s*if \(\(!moved && !\(pressM > 0\) && !lingers\) \|\| holdBusy\(\)\) return;/,
    'before the push returns on a frame with neither a move nor a press (nor the short time after a move, LIMB_BLOCK pastStopAfterS)');
  assert.match(body, /if \(!pressed && !behind && P\.handWay && P\.handWay\.key === key\) P\.handWay = null;/, '(and on a frame the chosen limb moved, pair by pair, as before)');
});

/** A limb that blocks the chosen limb no longer holds it for good (ns-limb-pace LIMB_BLOCK ahead, blockAllowM). Pure
 * checks on one line: the chosen limb comes toward another limb by a fixed step a frame; the push moves the other limb
 * away by the growth of the overlap, and only on a frame the chosen limb moved (as ns-app's push does). They establish
 * what this display rule computes; nothing here says anything about a real joint. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(path.join(repo, 'scene/src/ns-limb-pace.mjs'));
const app = await import(path.join(repo, 'scene/src/ns-app.mjs'));

const o = P.LIMB_BLOCK, slack = app.LIMB_PUSH.slackM;

/** frames of a held key: the chosen limb's face at x, the other limb's at y (overlap x - y), the pair blocking since the
 * first touch at pen0. take(penNow, stepM): the share of the frame's step that is taken. gives: whether the other limb
 * can give way. Returns { x0, x, pen (the deepest overlap seen), moved (frames with a move) }. */
function hold({ frames, stepM, penStart, pen0 = slack, gives, take }) {
  let x = penStart, y = 0, deepest = penStart, moved = 0;
  for (let f = 0; f < frames; f++) {
    const penNow = x - y, share = take(penNow, stepM, pen0);
    if (share > 0) {
      x += stepM * share; moved++;
      deepest = Math.max(deepest, x - y);
      if (gives) y += (x - y) - penNow; // (the push: the growth of the overlap, on a frame with a move only)
    }
  }
  return { travelM: x - penStart, deepest, moved };
}
const whole = (penNow, stepM, pen0) => (P.blockRefuses(penNow, penNow + stepM, o, pen0 + o.deepM) ? 0 : 1);
const shareOf = (allowM, share = P.blockedShare) => (penNow, stepM, pen0) => share(s => penNow + stepM * s - allowM(penNow, pen0, s === 1));

test('LIMB_BLOCK ahead, blockAllowM: what a move may reach with the limb that blocks it', () => {
  assert.equal(o.on && o.ahead, true);
  // not yet deepM past the first touch: down to there, as before the block (aheadAllowM gives the same)
  assert.ok(Math.abs(P.blockAllowM(0.006, slack) - (slack + o.deepM)) < 1e-12);
  assert.ok(Math.abs(P.blockAllowM(0.006, slack) - P.aheadAllowM(0.006, slack)) < 1e-12);
  assert.ok(Math.abs(P.blockAllowM(-0.02, slack) - (slack + o.deepM)) < 1e-12, 'drawn back out: it may come in again that far');
  // deeper already: aheadShare's tolM past this is the overlap now, so nothing takes it deeper
  const deep = 0.03, allow = P.blockAllowM(deep, slack);
  assert.ok(allow < deep - o.tolM / 2 && allow + o.tolM > deep && allow + o.tolM - deep < 2e-6, 'tolM under the overlap now, to a micrometre');
  assert.equal(P.aheadShare(s => deep - 0.01 * s - allow), 1, 'away: whole');
  assert.equal(P.aheadShare(() => deep - allow), 1, 'along (the overlap kept exactly): whole');
  assert.equal(P.aheadShare(s => deep + 0.01 * s - allow), 0, 'deeper: none of it');
  assert.ok(P.aheadAllowM(deep, slack) + o.tolM - deep > o.tolM / 2, '(aheadAllowM would let it in tolM deeper every frame)');
  // the whole move is taken exactly where it did not wait before (blockRefuses)
  assert.equal(P.blockAllowM(deep, slack, true), deep);
  for (const penNow of [-0.02, 0.004, 0.011, 0.03]) for (const d of [-0.01, 0, 0.0005, 0.00099, 0.00101, 0.005, 0.02, 0.04]) {
    const waited = P.blockRefuses(penNow, penNow + d, o, slack + o.deepM);
    assert.equal(shareOf(P.blockAllowM)(penNow, d, slack) === 1, !waited, `${penNow * 1000} mm in, ${d * 1000} mm deeper: whole ${!waited}`);
  }
});

test('LIMB_BLOCK ahead: a blocked limb takes the share of its move that fits, so a limb that can give way is pushed on', () => {
  // the fault as measured: a lifted, drawn-in leg lies 6 to 10 mm into the arm on its side when the pair blocks; the
  // swing key asks 20 to 75 mm a frame at the knee on a slow page. Refused as a whole, no frame ever has a move, the
  // push never acts again and the limb stays where it is however long the key is held
  for (const penStart of [0.006, 0.010]) for (const stepM of [0.02, 0.04, 0.075]) {
    const before = hold({ frames: 120, stepM, penStart, gives: true, take: whole });
    assert.equal(before.moved, 0, `(the fault: the whole move waits every frame, ${penStart * 1000} mm in, ${stepM * 1000} mm a frame)`);
    assert.equal(before.travelM, 0);
    const now = hold({ frames: 120, stepM, penStart, gives: true, take: shareOf(P.blockAllowM) });
    assert.ok(now.moved >= 100, `a move on nearly every frame: ${now.moved} of 120`);
    assert.ok(now.travelM > 0.1, `the limb goes on, ${(now.travelM * 1000).toFixed(0)} mm in 120 frames`);
    assert.ok(now.deepest <= slack + o.deepM + o.tolM + 1e-9, `never deeper than the stop allows: ${(now.deepest * 1000).toFixed(2)} mm`);
  }
  // the smallest share aheadShare tries is 1/32 of the move: 2 mm of room under the stop and a 75 mm step find none, and
  // the limb would wait every frame again. blockedShare looks within that smallest share
  const coarse = hold({ frames: 120, stepM: 0.075, penStart: 0.010, gives: true, take: shareOf(P.blockAllowM, P.aheadShare) });
  assert.equal(coarse.moved, 0, '(aheadShare alone: no share found on any frame)');
  assert.equal(shareOf(P.blockAllowM)(0.010, 0.075, slack) > 0.02, true, 'blockedShare: most of the 2 mm of room');
  assert.equal(P.blockedShare(() => 1), 0, 'no room: none');
  assert.equal(P.blockedShare(s => s - 0.5), P.aheadShare(s => s - 0.5), 'a share aheadShare finds is kept as it is');
});

test('LIMB_BLOCK ahead: against a limb that cannot give way the blocked limb still stops, and does not creep in', () => {
  // (steps of more than tolM a frame: a move that takes the two no more than tolM deeper never waited, and does not now)
  for (const stepM of [0.004, 0.02, 0.04, 0.075]) {
    const r = hold({ frames: 600, stepM, penStart: 0.006, gives: false, take: shareOf(P.blockAllowM) });
    assert.ok(r.deepest <= slack + o.deepM + o.tolM + 1e-6, `${stepM * 1000} mm a frame: stops ${(r.deepest * 1000).toFixed(2)} mm in`);
    assert.ok(r.moved <= 12, `and then waits (${r.moved} frames with a move in 600)`);
  }
  // (why the limb that blocks has its own rule: tested as a limb that does not block, a 20 mm step's smallest share is
  // within tolM of the overlap now on every frame, and the limb goes through)
  const creep = hold({ frames: 600, stepM: 0.02, penStart: 0.006, gives: false, take: shareOf(P.aheadAllowM, P.aheadShare) });
  assert.ok(creep.deepest > 0.1, `(aheadAllowM alone: ${(creep.deepest * 1000).toFixed(0)} mm in after 600 frames)`);
  // already deeper than the stop allows (the other limb came in): no deeper, and it can still be drawn back out
  const deepIn = hold({ frames: 600, stepM: 0.02, penStart: 0.03, gives: false, take: shareOf(P.blockAllowM) });
  assert.ok(deepIn.deepest - 0.03 < 1e-3, `no deeper than it lay: ${((deepIn.deepest - 0.03) * 1000).toFixed(3)} mm in 600 frames`);
  assert.equal(shareOf(P.blockAllowM)(0.03, -0.02, slack), 1, 'a move back out is taken whole');
});

/** frames of a held key at a slow pace: as `hold`, but the push acts only on a frame the chosen limb came in by more
 * than LIMB_PUSH approachM (as ns-app's push does), and with `waitPush` the limb that blocks is pushed by
 * blockWaitPushM on a frame the chosen limb's move was cut short or found no room. dt: the frame's time (s). */
function holdSlow({ frames, stepM, penStart, pen0 = slack, gives, waitPush, dt = 1 / 45 }) {
  let x = penStart, y = 0, deepest = penStart, moved = 0, waitPushes = 0;
  for (let f = 0; f < frames; f++) {
    const penNow = x - y, share = shareOf(P.blockAllowM)(penNow, stepM, pen0);
    if (share > 0) {
      x += stepM * share; moved++;
      deepest = Math.max(deepest, x - y);
      if (gives && stepM * share > app.LIMB_PUSH.approachM) y += (x - y) - penNow;
    }
    if (share < 1 && gives && waitPush) {
      const m = P.blockWaitPushM(penNow, pen0, dt);
      if (m > 0) { y += m; waitPushes++; }
    }
  }
  return { travelM: x - penStart, deepest, moved, waitPushes };
}

test('LIMB_BLOCK waitPushMS: a limb that came in slowly to the stop pushes the limb that blocks it on, and goes on', () => {
  // the fault as measured on a phone-sized page at 40 to 50 frames a second: the leg, drawn in at a slow pace, came in
  // by less than approachM a frame, so the arm was never pushed, and lay at the stop (11 mm here) or deeper (17 mm);
  // there its move found no room on any frame. (Steps of more than tolM a frame, as in the checks above.)
  for (const penStart of [0.011, 0.017]) for (const stepM of [0.002, 0.004, 0.02]) {
    const before = holdSlow({ frames: 300, stepM, penStart, gives: true, waitPush: false });
    assert.ok(before.travelM <= Math.max(0, slack + o.deepM - penStart) + o.tolM + 1e-9, `(the fault: ${(before.travelM * 1000).toFixed(2)} mm, then it waits)`);
    const now = holdSlow({ frames: 300, stepM, penStart, gives: true, waitPush: true });
    assert.ok(now.travelM > 0.05, `${penStart * 1000} mm in, ${stepM * 1000} mm a frame: the limb goes on, ${(now.travelM * 1000).toFixed(0)} mm in 300 frames`);
    assert.ok(now.deepest <= Math.max(penStart, slack + o.deepM) + o.tolM + 1e-9, `no deeper than it lay or than the stop: ${(now.deepest * 1000).toFixed(2)} mm`);
    assert.ok(now.waitPushes > 0);
  }
  // against a limb that cannot give way nothing is pushed, and the limb still waits at the stop
  const fixed = holdSlow({ frames: 600, stepM: 0.002, penStart: 0.006, gives: false, waitPush: true });
  assert.ok(fixed.deepest <= slack + o.deepM + o.tolM + 1e-9, `stops ${(fixed.deepest * 1000).toFixed(2)} mm in`);
  assert.equal(fixed.waitPushes, 0);
});

test('LIMB_BLOCK waitPushMS: blockWaitPushM pushes only at the stop, by a distance that grows with the frame\'s time', () => {
  assert.ok(o.waitPushMS > 0);
  const stop = slack + o.deepM;
  assert.equal(P.blockWaitPushM(stop - 2 * o.tolM, slack, 1 / 30), 0, 'short of the stop: no push');
  assert.ok(Math.abs(P.blockWaitPushM(stop, slack, 1 / 30) - o.waitPushMS / 30) < 1e-12, 'at the stop: waitPushMS a second');
  assert.ok(Math.abs(P.blockWaitPushM(stop + 0.01, slack, 1 / 60) * 2 - P.blockWaitPushM(stop + 0.01, slack, 1 / 30)) < 1e-12, 'twice the time, twice as far');
  assert.equal(P.blockWaitPushM(stop + 0.01, slack, 1), P.blockWaitPushM(stop + 0.01, slack, 0.1), 'a long frame counts as 0.1 s');
  assert.equal(P.blockWaitPushM(stop, slack, 0), 0, 'no time: no push');
  assert.equal(P.blockWaitPushM(stop, slack, 1 / 30, { ...o, waitPushMS: 0 }), 0, 'waitPushMS 0: off');
});

test('LIMB_BLOCK waitPushMS: the wiring in the game (the hold marks the wait, the push of the same frame acts on it)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');
  assert.match(src, /if \(cut\) \{\n(?:\s*\/\/.*\n)*\s*if \(keyed && cut\.blocked\) limbPush\.waited = limb;\n/, 'a key move cut short or waiting while a pair blocks the limb is marked');
  assert.match(src, /if \(!\(share > 0\)\) return \{ share: 0, joints: null, endMm: null, blocked \};/, 'the ahead cut says whether a pair blocks the limb');
  assert.match(src, /endMm: NsGrasp\.limbPoint\(bodyRig, asDrawn\(\{ \.\.\.start, \.\.\.js \}\), limb, 'end'\), blocked \};/);
  const i = src.indexOf('function stepLimbPush(out, dt) {'), body = src.slice(i, src.indexOf('\n      function ', i + 10));
  assert.match(body, /const waited = P\.waited; P\.waited = null;/, 'the mark lasts one frame');
  assert.match(body, /const waitOn = waited === mover && P\.block && P\.block\.mover === mover && holdTrunkAtRest\(\) \? P\.block\.other : null;/);
  assert.match(body, /if \(!\(moved \|\| waitOn\) \|\| holdBusy\(\)\) return;/);
  assert.match(body, /const waitM = other === waitOn && P\.block \? NsPace\.blockWaitPushM\(best\.pen, P\.block\.pen0, dt\) : 0;/);
  assert.match(body, /const moveStep = growing && approach > LIMB_PUSH\.approachM \* perFrame \? Math\.min\(grow, approach, LIMB_PUSH\.maxStepM\) : 0;/, 'a push by the move is as before');
  assert.match(body, /const step = Math\.min\(Math\.max\(moveStep, waitM\), LIMB_PUSH\.maxStepM\);/);
  // the push still gives way only along the push (pushGivesWay), as every push does
  assert.match(body, /alongWay = pushGivesWay\(/);
});

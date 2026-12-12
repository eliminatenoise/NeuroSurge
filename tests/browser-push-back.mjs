// 25 November 2026 (a browser hunt of Body update 78, finding 7; the rule: no movement is permanent), in
// Chromium at 1600x900, the eye view at the start. A movement from the brain of the CHOSEN limb pushes another limb out
// of its way; once the movement has returned, the pushed limb is back where it was (its end within 1 mm, its joints'
// places within 0.1 degree), and so is the chosen limb itself (its places within 0.05 degree). On update 80: with the left
// arm chosen, "Swing left arm in across the body" left the left leg 2.7 cm off; with the left leg chosen, "Lift left
// thigh" left the left arm 7.1 cm off; with the right leg chosen, "Lift right thigh" left the right arm 12 cm off, and the
// thigh itself stayed lifted at 110 degrees in some tries (its place crept 0.2 to 0.5 degrees in the others).
// A check of that rule: with the right leg chosen, "Lift right thigh" and the look turned up 80 px during it, the look's
// aim held the leg up at 106 degrees, and the right arm's way back took it back to its place inside the leg (47 mm deep
// on the rods below; with the left leg, your left hand 18 mm). Now the way back takes the pushed limb no deeper into the
// leg than the same look alone leaves it (a look at rest pushes the arm and leaves the two just touching: 11 to 14 mm),
// waits there, and goes on home once the look is turned back down and the leg goes down.
// (5 December 2026: since dbdad5c the hips start turned inward, and from that start the left thigh lifted by the movement
// and the look passed 7.9 mm clear of your left hand, so no browser check came to the rule that slows the hand's way
// back near another limb, PUSH_BACK handNearMmS. The hand is now first placed with D, held 0.25 s with the left arm
// chosen, about 14 cm in toward the body: the lifted thigh then pushes it, its way back runs beside the leg, and the
// page's count of the frames that rule cut a step of that way back, push.nearCuts, must have grown.)
// (8 December 2026: that count shows the rule ran, not that its shorter step was the step taken: a copy of the game that
// counted the cut frames but took the whole step passed this check. The page also counts the frames on which a tested
// step of the hand's way back, with another limb near, was longer than PUSH_BACK handNearMmS allows on that frame,
// measured from the hand's place before and after the step, push.nearOver (ns-limb-pace handNearOver); it must not grow.
// Each frame is held against the rule's own bound for that frame, so the count is 0 at any frame rate.)
// (9 December 2026: a push made with the keys at rest goes back too, ns-limb-pace PUSH_BACK keyBack: the right leg drawn
// in with S pushes the right arm aside, the arm waits beside the leg, and is home once W has brought the leg back.)
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const { placeSpots } = await import(pathToFileURL(resolve(root, 'tests/place-spots.mjs')));
const { LIMB_PUSH } = await import(pathToFileURL(resolve(root, 'scene/src/ns-app.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const width = 1600, height = 900;
const errors = [];
const report = { errors, cases: [] };
// the limbs' joints whose places are read (ns-grasp LIMB_CHAIN); the left arm is the game arm: its place beside the shoulder
const CHAIN = { leftLeg: ['hip_flex_L', 'hip_abd_L', 'knee_ext_L'], rightLeg: ['hip_flex_R', 'hip_abd_R', 'knee_ext_R'], rightArm: ['r_shoulder_flex', 'r_shoulder_abd', 'r_elbow_flex'] };
// [the key that chooses the limb (null: the left arm, chosen at the start), the area and its movement, where the movement
// lies on the strip in the eye view at the start at 1600x900, the limb it pushes, the chosen limb]
// (3 December 2026: since dbdad5c the hips start turned inward, and from that start "Lift left thigh" with the left leg
// chosen no longer meets the left arm: no movement of a leg, the trunk or an arm pushes another limb with the left leg
// chosen. That case is left out; the left arm pushed by the leg is still checked with the look below.)
const CASES = [
  [null, 'rh_shoulder', 'shoulder_adduction', [656, 118], 'leftLeg', 'leftArm'],
  ['3', 'lh_hip', 'lh_hip_flex', [875, 148], 'rightArm', 'rightLeg'],
  ['3', 'lh_hip', 'lh_hip_flex', [875, 148], 'rightArm', 'rightLeg'],
  ['3', 'lh_hip', 'lh_hip_flex', [875, 148], 'rightArm', 'rightLeg']
];
const park = [1480, 420];
// [the key that chooses the leg, the area and its movement, where it lies on the strip, the limb it pushes, the leg,
// and a key held on your left arm before the leg is chosen, with how long, that places the hand where the leg meets it]
const LOOK_CASES = [
  ['3', 'lh_hip', 'lh_hip_flex', [875, 148], 'rightArm', 'rightLeg', null],
  ['2', 'rh_hip', 'rh_hip_flex', [722, 146], 'leftArm', 'leftLeg', ['d', 250]]
];
// the limbs' rods as the game's push measures them (ns-app LIMB_PUSH: radiusM, and an arm's hand 7 cm past its end)
const RADII = { leftArm: [0.05, 0.04], rightArm: [0.05, 0.04], leftLeg: [0.082, 0.056], rightLeg: [0.082, 0.056] };
function segDist(p1, q1, p2, q2) {
  const d1 = q1.map((v, i) => v - p1[i]), d2 = q2.map((v, i) => v - p2[i]), r = p1.map((v, i) => v - p2[i]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  if (a <= 1e-12 && e <= 1e-12) { s = t = 0; }
  else if (a <= 1e-12) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = dot(d1, r);
    if (e <= 1e-12) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0; t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const c1 = p1.map((v, i) => v + d1[i] * s), c2 = p2.map((v, i) => v + d2[i] * t);
  return Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]);
}
const rodsOf = (k, L) => { let tip = L.end; if (k.endsWith('Arm')) { const v = L.end.map((x, i) => x - L.bend[i]), n = Math.hypot(...v) || 1; tip = L.end.map((x, i) => x + v[i] * 0.07 / n); } return [[L.root, L.bend, RADII[k][0]], [L.bend, tip, RADII[k][1]]]; };
const overlapMm = (ka, A, kb, B) => { let best = -Infinity; for (const a of rodsOf(ka, A)) for (const b of rodsOf(kb, B)) best = Math.max(best, a[2] + b[2] - segDist(a[0], a[1], b[0], b[1])); return best * 1000; };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width, height } });
  // (3 December 2026: since dbdad5c the look follows the pointer by default, cursorLook. This check rests the free pointer on each area to start its movement, which only the free-pointer mode does, so it
  // turns cursorLook off in the stored settings, as the pause page's switch does.)
  await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(45_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
  await page.waitForTimeout(1200);
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
  await page.mouse.move(...park); await page.waitForTimeout(900);
  // (27 November 2026: the places are fitted to the view in the game, ns-brain VIEW_PLACES: each movement's look spot is
  // asked for, tests/place-spots.mjs; the spots in the lists are those of 26 November, used only if one is missing)
  const SPOTS = await placeSpots(page);
  const spotOf = (area, action, at) => SPOTS[`${area}/${action}`] || at;
  report.spots = SPOTS;
  const state = () => page.evaluate(() => {
    const s = window.__nsQA.inspect(), L = s.limbs, m = s.motion || {};
    const ends = {}; for (const k of Object.keys(L.ends || {})) ends[k] = L.ends[k].end;
    return { chosen: L.limb, ends, goal: { ...s.state.activity.bodyGoal }, hand: L.leftHand ? L.leftHand.besideShoulderM : null, push: L.push, trigger: s.state.trigger,
      busy: (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length };
  });
  const quiet = async () => { await page.waitForFunction(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length === 0 && s.limbs.push.back.length === 0; }, null, { polling: 50, timeout: 10_000 }); await page.waitForTimeout(300); };
  const mm = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000 : Infinity);
  const off = (a, b, ids) => Math.max(...ids.map(id => Math.abs(a[id] - b[id])));

  for (const [key, area, action, at0, other, mover] of CASES) {
    const at = spotOf(area, action, at0);
    const name = `${area}/${action} (${mover} chosen)`;
    if (key) { await page.keyboard.press(key); await page.waitForTimeout(1500); }
    await quiet();
    const s0 = await state();
    assert.equal(s0.chosen, mover, `${name}: the chosen limb`);
    await page.mouse.move(at[0], at[1], { steps: 4 });
    await page.waitForFunction(({ seq, area, action }) => { const t = window.__nsQA.inspect().state.trigger; return t.seq > seq && t.regionId === area && t.actionId === action; },
      { seq: s0.trigger.seq, area, action }, { polling: 30, timeout: 5_000 });
    await page.waitForTimeout(1100);
    await page.mouse.move(...park, { steps: 3 });
    await quiet();
    const s1 = await state();
    // the push happened (else there is nothing to check)
    assert.ok(s1.push.pushes > s0.push.pushes && s1.push.last && s1.push.last.mover === mover && s1.push.last.other === other, `${name}: it pushed the ${other} (${JSON.stringify(s1.push.last)})`);
    const c = { name, otherEndMm: +mm(s1.ends[other], s0.ends[other]).toFixed(2), moverEndMm: +mm(s1.ends[mover], s0.ends[mover]).toFixed(2) };
    assert.ok(c.otherEndMm < 1, `${name}: the ${other} is back where it was (its end ${c.otherEndMm} mm off)`);
    assert.ok(c.moverEndMm < 1, `${name}: the ${mover} is back where it was (its end ${c.moverEndMm} mm off)`);
    if (other === 'leftArm') { c.handMm = +mm(s1.hand, s0.hand).toFixed(2); assert.ok(c.handMm < 1, `${name}: the left hand's place is back (${c.handMm} mm off)`); }
    else { c.otherDeg = +off(s1.goal, s0.goal, CHAIN[other]).toFixed(3); assert.ok(c.otherDeg < 0.1, `${name}: the ${other}'s places are back (${c.otherDeg} degrees off)`); }
    if (CHAIN[mover]) { c.moverDeg = +off(s1.goal, s0.goal, CHAIN[mover]).toFixed(3); assert.ok(c.moverDeg < 0.05, `${name}: the ${mover}'s own places are back (${c.moverDeg} degrees off)`); }
    else { c.handMm = +mm(s1.hand, s0.hand).toFixed(2); assert.ok(c.handMm < 1, `${name}: the left hand's own place is back (${c.handMm} mm off)`); }
    report.cases.push(c);
  }

  // the look during the leg's own movement (see the top)
  const rods = () => page.evaluate(() => { const L = window.__nsQA.inspect().limbs, o = {}; for (const k of Object.keys(L.ends || {})) o[k] = { root: L.ends[k].root, bend: L.ends[k].bend, end: L.ends[k].end }; return o; });
  const lookBy = async dy => {
    const y0 = dy < 0 ? park[1] : park[1] - dy;
    await page.mouse.move(park[0], y0, { steps: 2 }); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(park[0], y0 + dy * i / 10); await page.waitForTimeout(25); }
    await page.mouse.up();
  };
  const still = async () => { await page.waitForFunction(() => { const m = window.__nsQA.inspect().motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length === 0; }, null, { polling: 50, timeout: 10_000 }); await page.waitForTimeout(1500); };
  const resetBody = async (key, hand = null) => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Reset body', exact: true }).click(); await page.waitForTimeout(250);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing'); await page.waitForTimeout(500);
    await page.mouse.move(...park);
    // (the hand placed with a key on the left arm, which stays where the key puts it once the leg is chosen)
    if (hand) { await page.keyboard.press('1'); await page.waitForTimeout(1500); await page.keyboard.down(hand[0]); await page.waitForTimeout(hand[1]); await page.keyboard.up(hand[0]); await page.waitForTimeout(600); }
    await page.keyboard.press(key); await page.waitForTimeout(1500); await quiet();
  };
  // (every step of the hand's way back that was tested near another limb kept to the rule's bound, from state a to b)
  const nearKept = (c, name, a, b, when) => {
    assert.ok(Number.isFinite(a.push.nearOver) && Number.isFinite(b.push.nearOver), `${name}: the page counts the frames the hand's way back went too far near another limb (push.nearOver ${JSON.stringify(b.push.nearOver)})`);
    c.nearOver = b.push.nearOver - a.push.nearOver;
    assert.equal(c.nearOver, 0, `${name}: on ${c.nearOver} frames ${when} the hand's way back went further near another limb than PUSH_BACK handNearMmS allows`);
  };
  for (const [key, area, action, at0, other, mover, hand] of LOOK_CASES) {
    const at = spotOf(area, action, at0);
    const name = `${area}/${action} and the look (${mover} chosen)`;
    await resetBody(key, hand);
    const s0 = await state();
    assert.equal(s0.chosen, mover, `${name}: the chosen limb`);
    // the same look alone, at rest: how far it leaves the leg in the limb it pushes
    await lookBy(-80); await page.waitForTimeout(2500);
    let r = await rods();
    const alone = overlapMm(mover, r[mover], other, r[other]);
    await lookBy(80); await page.waitForTimeout(1500);
    // (the movement is made up to three times, until the hand's way back has come to the rule that slows it near the
    // leg: where the leg's push leaves the hand from one try to the next varies, and in 1 try of 8 its way back took no
    // step beside the leg. Every try is checked; with the rule gone no try comes to it)
    for (let tries = 1; ; tries++) {
      await resetBody(key, hand);
      const sm = await state();
      // the movement, and the look turned up during it
      await page.mouse.move(at[0], at[1], { steps: 4 });
      await page.waitForFunction(({ seq, area, action }) => { const t = window.__nsQA.inspect().state.trigger; return t.seq > seq && t.regionId === area && t.actionId === action; },
        { seq: sm.trigger.seq, area, action }, { polling: 30, timeout: 5_000 });
      await page.waitForTimeout(500);
      await lookBy(-80);
      await still();
      r = await rods();
      const s1 = await state();
      const c = { name, tries, aloneMm: +alone.toFixed(1), withMoveMm: +overlapMm(mover, r[mover], other, r[other]).toFixed(1), hipDeg: +s1.goal[mover === 'rightLeg' ? 'hip_flex_R' : 'hip_flex_L'].toFixed(1),
        pushes: s1.push.pushes - sm.push.pushes, nearCuts: (s1.push.nearCuts || 0) - (sm.push.nearCuts || 0) };
      report.cases.push(c);
      assert.ok(c.hipDeg > 90, `${name}: the look holds the leg up (hip ${c.hipDeg} degrees)`);
      assert.ok(c.pushes > 0 && s1.push.last && s1.push.last.mover === mover && s1.push.last.other === other, `${name}: the leg pushed the ${other} (${c.pushes} pushes, the last ${JSON.stringify(s1.push.last)}), else there is nothing to check`);
      nearKept(c, name, sm, s1, 'while the look holds the leg up');
      // (or than touching, LIMB_PUSH slackM, as the way back's own rule has it: where the look alone leaves the two
      // apart, the hand placed in toward the body comes back to rest beside the leg)
      assert.ok(c.withMoveMm <= Math.max(c.aloneMm, LIMB_PUSH.slackM * 1000) + 4, `${name}: the ${other} comes back no deeper into the leg than the look alone leaves it, or than touching (${c.withMoveMm} mm; alone ${c.aloneMm} mm)`);
      // the look turned back down: the leg goes down, and the pushed limb goes on home
      await lookBy(80);
      await quiet(); await page.waitForTimeout(1200); // (the limb as drawn catches up with its places, which are home)
      // (home is where the limbs stood just before the movement: a hand placed with a key lies a step of the key's pace
      // further or nearer from one placement to the next, up to 9 mm, so the places before the look alone do not count)
      const s2 = await state();
      nearKept(c, name, sm, s2, 'by the time the leg is down');
      c.otherEndMm = +mm(s2.ends[other], sm.ends[other]).toFixed(2);
      if (other === 'leftArm') c.handMm = +mm(s2.hand, sm.hand).toFixed(2); else c.otherDeg = +off(s2.goal, sm.goal, CHAIN[other]).toFixed(3);
      if (other === 'leftArm') assert.ok(c.handMm < 1, `${name}: the left hand's place is back (${c.handMm} mm off)`);
      else assert.ok(c.otherDeg < 0.1, `${name}: the ${other}'s places are back (${c.otherDeg} degrees off)`);
      assert.ok(c.otherEndMm < 1, `${name}: the ${other} is home once the leg is down (its end ${c.otherEndMm} mm off)`);
      if (other !== 'leftArm' || c.nearCuts > 0) break;
      assert.ok(tries < 3, `${name}: in ${tries} tries the hand's way back never ran beside the leg, where PUSH_BACK handNearMmS cuts its steps (the page reports ${JSON.stringify(s1.push.nearCuts)} frames cut)`);
    }
  }
  // (9 December 2026, ns-limb-pace PUSH_BACK keyBack; a play-test of update 86: with the right leg chosen, S held a second
  // drew the leg in and pushed the right arm 92 to 94 mm aside, and once W had brought the leg back the arm stayed off its
  // place for good, until its own keys or Reset body) a push made with the keys goes back too: while the leg stays drawn
  // in, the arm waits beside it, no deeper in it than the push left it or than touching; once W has brought the leg back,
  // the arm is home.
  {
    const name = 'S held on the right leg, then W (rightLeg chosen)';
    await resetBody('3');
    const s0 = await state();
    assert.equal(s0.chosen, 'rightLeg', `${name}: the chosen limb`);
    await page.keyboard.down('s'); await page.waitForTimeout(1000); await page.keyboard.up('s'); await page.waitForTimeout(400);
    const s1 = await state();
    let r = await rods();
    const c = { name, pushes: s1.push.pushes - s0.push.pushes, pushedMm: +mm(s1.ends.rightArm, s0.ends.rightArm).toFixed(1), afterPushMm: +overlapMm('rightLeg', r.rightLeg, 'rightArm', r.rightArm).toFixed(1) };
    report.cases.push(c);
    assert.ok(c.pushes > 0 && s1.push.last && s1.push.last.mover === 'rightLeg' && s1.push.last.other === 'rightArm', `${name}: the leg pushed the right arm (${c.pushes} pushes, the last ${JSON.stringify(s1.push.last)}), else there is nothing to check`);
    assert.ok(c.pushedMm > 20, `${name}: the right arm was pushed aside (${c.pushedMm} mm)`);
    await page.waitForTimeout(1500);
    r = await rods();
    const s2 = await state();
    c.waitMm = +mm(s2.ends.rightArm, s0.ends.rightArm).toFixed(1); c.waitInLegMm = +overlapMm('rightLeg', r.rightLeg, 'rightArm', r.rightArm).toFixed(1);
    assert.ok(c.waitInLegMm <= Math.max(c.afterPushMm, LIMB_PUSH.slackM * 1000) + 4, `${name}: while the leg stays drawn in, the arm waits beside it, never going back through it (${c.waitInLegMm} mm in the leg; ${c.afterPushMm} mm after the push)`);
    await page.keyboard.down('w'); await page.waitForTimeout(1000); await page.keyboard.up('w');
    await quiet(); await page.waitForTimeout(1200); // (the arm as drawn catches up with its places)
    const s3 = await state();
    c.otherEndMm = +mm(s3.ends.rightArm, s0.ends.rightArm).toFixed(2); c.otherDeg = +off(s3.goal, s0.goal, CHAIN.rightArm).toFixed(3);
    assert.ok(c.otherDeg < 0.1, `${name}: the right arm's places are back once the leg is back (${c.otherDeg} degrees off)`);
    assert.ok(c.otherEndMm < 1, `${name}: the right arm is home once the leg is back (its end ${c.otherEndMm} mm off)`);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.failure = String(error && error.stack ? error.stack.split('\n').slice(0, 3).join('\n') : error);
  console.log(JSON.stringify(report, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

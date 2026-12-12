// 25 November 2026 (FIX76; a second play-through of Body update 74, finding 7; the rule: no limb is ever left stuck),
// in Chromium at 1280x720. After a press on a thigh and a drag far up, the first S draws the foot in
// and the first A swings the leg (on update 76 each moved the foot 0.0 cm for as long as it was held); and on the right
// arm folded by a drag of the forearm, where S has nothing left to draw in (the elbow is at its end), W reaches out the
// whole time it is held (on update 76 it stopped beside the neck after 8 to 10 cm). And each leg lifted by the look,
// then swung outward into the arm on its side: the held key pushes the arm aside and the leg swings. And the right leg
// lifted by the view in stages: it ends at the stop, and the arm it carried goes home. And each leg held straight, back
// and across the other leg as far as it goes: S draws the foot in, and W stretches the leg out again.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const { LIMB_PUSH, rodsNearest } = await import(pathToFileURL(resolve(root, 'scene/src/ns-app.mjs')));
const { limbsOverlapM, LIMB_BLOCK } = await import(pathToFileURL(resolve(root, 'scene/src/ns-limb-pace.mjs')));
// how deep (mm) one limb lies in another as the game's push measures them (each limb two rods with a thickness,
// LIMB_PUSH), from the limbs' ends as the page gives them (rounded to the millimetre)
const rodsOf = (limb, e) => {
  const arm = /Arm$/.test(limb), v = [e.end[0] - e.bend[0], e.end[1] - e.bend[1], e.end[2] - e.bend[2]], k = arm ? LIMB_PUSH.handBeyondM / (Math.hypot(v[0], v[1], v[2]) || 1) : 0;
  return { root: e.root, bend: e.bend, tip: [e.end[0] + v[0] * k, e.end[1] + v[1] * k, e.end[2] + v[2] * k], r: LIMB_PUSH.radiusM[arm ? 'arm' : 'leg'] };
};
// the deepest a lifted leg may lie in the arm beside it: the stop (the two first touch at slackM, and the stop lies deepM
// past that), the push's tolerance (tolM) and 1 mm for the page's rounding of the ends
const DEEPEST_MM = Math.round((LIMB_PUSH.slackM + LIMB_BLOCK.deepM + LIMB_BLOCK.tolM) * 10000) / 10 + 1;
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const width = 1280, height = 720;
const errors = [];
const report = { errors, cases: [] };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  // a fresh page of the game, its tutorial skipped
  const open = async () => {
    const page = await browser.newPage({ viewport: { width, height } });
    // (3 December 2026: since dbdad5c the look follows the pointer by default, cursorLook. This check presses limbs found by hovering the free pointer, which must not turn the look, so it
    // turns cursorLook off in the stored settings, as the pause page's switch does.)
    await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
    page.setDefaultTimeout(45_000);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
    await page.waitForTimeout(1200);
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
    await page.waitForTimeout(600);
    return page;
  };
  let page = await open();
  const state = limb => page.evaluate(limb => { const s = window.__nsQA.inspect(), L = s.limbs; return { front: s.controlTargets?.front ?? null, arrow: s.controlTargets?.arrow === true, chosen: L.limb, end: L.ends[limb].end, drawn: s.bodyDrawnJoints, drag: s.controls.drag && s.controls.drag.binding ? s.controls.drag.binding : null, solve: L.lastSolve }; }, limb);
  const cm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;
  // a press on the wanted part of the limb, found by the game's own pick near where it lies at the start; the button stays down
  // (3 December 2026: since dbdad5c the start picture is closer and the limbs start turned inward, and at 1280x720 the
  // left thigh no longer lies within 48 px of its guess (the guess is on the brain's glass) nor the right forearm (it lies
  // 60 to 90 px lower). The places round the guess are now tried out to 120 px, each read two drawn frames after the
  // pointer came (a busy page draws few frames, and the pick follows the frame); where they find nothing, the lower
  // picture on the guess's side is searched on a grid for places the pick names as this limb, and a press there is kept
  // when it takes the wanted part. A place found is used again.)
  const found = new Map();
  const twoFrames = async () => { const f = await page.evaluate(() => window.__nsQA.inspect().frames); await page.waitForFunction(f => window.__nsQA.inspect().frames >= f + 2, f, { polling: 20 }); };
  const tryAt = async (limb, part, x, y) => {
    await page.mouse.move(x, y); await page.waitForTimeout(40); await twoFrames();
    const s = await state(limb);
    if (s.arrow || !new RegExp(`^own:[a-z]+:${limb}$`).test(s.front || '')) return false;
    await page.mouse.down(); await page.waitForTimeout(40); await twoFrames();
    const d = (await state(limb)).drag;
    if (d && d.limb === limb && part.test(String(d.segment || ''))) return true;
    await page.mouse.up(); await page.waitForTimeout(70);
    return false;
  };
  const pressOn = async (limb, part, guess) => {
    const key = `${limb}|${part}`;
    if (found.has(key) && await tryAt(limb, part, ...found.get(key))) return found.get(key);
    for (let r = 0; r <= 120; r += 12) for (const [ox, oy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
      if (r === 0 && (ox || oy)) continue;
      const x = guess[0] + ox, y = guess[1] + oy;
      if (await tryAt(limb, part, x, y)) { found.set(key, [x, y]); return [x, y]; }
    }
    // (on this side of the picture; the part nearer the eye, a thigh, lies lower in the picture, so those places first)
    const onLimb = [], side = guess[0] < width / 2 ? [16, width / 2] : [width / 2, width - 16];
    for (let y = Math.round(height * 0.35); y <= height - 16; y += 20) for (let x = side[0]; x <= side[1]; x += 20) {
      await page.mouse.move(x, y); await page.waitForTimeout(40);
      if (new RegExp(`^own:[a-z]+:${limb}$`).test((await state(limb)).front || '')) onLimb.push([x, y]);
    }
    onLimb.sort((p, q) => q[1] - p[1] || Math.abs(p[0] - guess[0]) - Math.abs(q[0] - guess[0]));
    for (const [x, y] of onLimb) if (await tryAt(limb, part, x, y)) { found.set(key, [x, y]); return [x, y]; }
    return null;
  };
  const dragFrom = async (at, dx, dy) => {
    for (let j = 1; j <= 24; j++) { await page.mouse.move(Math.max(4, Math.min(width - 4, at[0] + dx * j / 24)), Math.max(4, Math.min(height - 4, at[1] + dy * j / 24))); await page.waitForTimeout(22); }
    await page.waitForTimeout(350); await page.mouse.up(); await page.waitForTimeout(1200);
  };
  const hold = async (limb, key, ms = 520) => { const a = await state(limb); await page.keyboard.down(key); await page.waitForTimeout(ms); const held = await state(limb); await page.waitForTimeout(80); await page.keyboard.up(key); await page.waitForTimeout(450); return { cm: cm((await state(limb)).end, a.end), held }; };
  const resetBody = async () => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Reset body', exact: true }).click(); await page.waitForTimeout(250);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing'); await page.waitForTimeout(500);
  };

  // both legs: the thigh dragged up as far as it goes, then S; again, then A
  for (const [limb, guess, dx, hip] of [['leftLeg', [590, 360], -420, 'hip_flex_L'], ['rightLeg', [690, 360], 420, 'hip_flex_R']]) {
    for (const key of ['s', 'a']) {
      const at = await pressOn(limb, /thigh/, guess);
      assert.ok(at, `${limb}: a press on the thigh takes the leg`);
      await dragFrom(at, dx, -360);
      const lifted = await state(limb);
      assert.equal(lifted.chosen, limb, `${limb}: the dragged leg is the chosen limb`);
      assert.ok(lifted.drawn[hip] > 105, `${limb}: the drag lifted the thigh (${lifted.drawn[hip]} degrees)`);
      const r = await hold(limb, key);
      assert.ok(r.cm > 10, `${limb}: after the drag, ${key.toUpperCase()} held 0.6 s moves the foot (${r.cm.toFixed(1)} cm; 0.0 on update 76)`);
      report.cases.push({ limb, key, at, hipDeg: Math.round(lifted.drawn[hip]), movedCm: Math.round(r.cm * 10) / 10 });
      await resetBody();
    }
  }
  // the right arm: the forearm dragged up and across folds the elbow to its end; S has nothing to draw in, W reaches out
  {
    const limb = 'rightArm';
    const at = await pressOn(limb, /forearm|radius|ulna/, [736, 356]);
    assert.ok(at, 'rightArm: a press on the forearm takes the arm');
    await dragFrom(at, -420, -360);
    const folded = await state(limb);
    assert.ok(folded.drawn.r_elbow_flex >= 143, `rightArm: the drag folded the elbow to its end (${folded.drawn.r_elbow_flex} degrees)`);
    const s = await hold(limb, 's');
    assert.ok(s.cm < 1, `rightArm: S on the folded arm is at the end of its range (${s.cm.toFixed(1)} cm)`);
    const w = await hold(limb, 'w');
    assert.ok(w.cm > 25, `rightArm: W then reaches out for as long as it is held (${w.cm.toFixed(1)} cm; 8 to 10 on update 76)`);
    // (half a second into W: about 80 degrees here; on update 76 it stayed at 128, where the hand had stopped)
    assert.ok(w.held.drawn.r_elbow_flex < 115, `rightArm: the elbow opens (${w.held.drawn.r_elbow_flex} degrees while W is held)`);
    report.cases.push({ limb, at, elbowDeg: Math.round(folded.drawn.r_elbow_flex), sCm: Math.round(s.cm * 10) / 10, wCm: Math.round(w.cm * 10) / 10 });
  }
  // both legs lifted by the look (the leg's number, then the look raised with the up arrow), then the swing key that
  // takes the leg outward, into the arm on its own side. The lifted thigh leans on that arm; the arm can give way. The
  // right leg on D stayed where it was (its foot moved 0.0 cm in 3 s on 5 fresh pages of 5 at 1600x900, the arm 0.0 cm)
  // and only A freed it; the left leg on A is the mirror case (mostly free, but it stuck too on 1 run of this check in
  // 2, 0.9 cm). Now the held key pushes the arm aside and the leg swings. (A fresh page each, so that the look starts
  // level.)
  // (5 December 2026, ns-limb-pace LIMB_BLOCK pastStopAfterS: each press of the up arrow turns the hip about 18 degrees
  // in one frame, and the push of what lies past the stop acted only on that frame. After six presses the right leg lay
  // 23.5 mm in the right arm, on 4 fresh pages of 4 at 1600x900 and 1280x720, and 91 mm after the second press, past
  // the stop of 11 mm. Now the lifted leg lies no deeper in the arm than the stop, and nothing moves once it has come
  // to rest.)
  for (const [limb, digit, key, hip, arm] of [['leftLeg', '2', 'a', 'hip_flex_L', 'leftArm'], ['rightLeg', '3', 'd', 'hip_flex_R', 'rightArm']]) {
    await page.close(); page = await open();
    await page.keyboard.press(digit); await page.waitForTimeout(1500);
    for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200); }
    await page.waitForTimeout(1000);
    const lifted = await state(limb), armAt = (await state(arm)).end;
    assert.equal(lifted.chosen, limb, `${limb}: ${digit} chooses the leg`);
    assert.ok(lifted.drawn[hip] > 80, `${limb}: the look lifted the thigh (${lifted.drawn[hip]} degrees)`);
    const ends = () => page.evaluate(() => { const L = window.__nsQA.inspect().limbs, o = {}; for (const k of Object.keys(L.ends || {})) o[k] = L.ends[k] ? { root: L.ends[k].root, bend: L.ends[k].bend, end: L.ends[k].end } : null; return o; });
    const e1 = await ends();
    const liftMm = Math.round(limbsOverlapM(rodsOf(limb, e1[limb]), rodsOf(arm, e1[arm]), rodsNearest) * 10000) / 10;
    assert.ok(liftMm <= DEEPEST_MM, `${limb}: lifted by six presses of the up arrow, the leg lies no deeper in the ${arm} than the stop (${liftMm} mm, at most ${DEEPEST_MM}; 23.5 mm before on the right leg)`);
    await page.waitForTimeout(500);
    const e2 = await ends();
    const restMm = Math.max(...[limb, arm].map(k => Math.hypot(...e2[k].end.map((v, i) => v - e1[k].end[i])) * 1000));
    assert.ok(restMm < 1, `${limb}: nothing moves once the look's lift has come to rest (${restMm.toFixed(1)} mm in the next 0.5 s)`);
    const r = await hold(limb, key, 1500);
    const armCm = cm((await state(arm)).end, armAt);
    assert.ok(r.cm > 10, `${limb}: lifted by the look, ${key.toUpperCase()} held 1.6 s swings the leg (${r.cm.toFixed(1)} cm; 0.0 cm before on the right leg)`);
    const still = (await state(limb)).end;
    await page.waitForTimeout(1000);
    const after = cm((await state(limb)).end, still);
    assert.ok(after < 0.5, `${limb}: nothing moves once ${key.toUpperCase()} is let go (${after.toFixed(1)} cm in the next second)`);
    report.cases.push({ limb, key, lift: 'look', hipDeg: Math.round(lifted.drawn[hip]), liftMm, restMm: Math.round(restMm * 10) / 10, movedCm: Math.round(r.cm * 10) / 10, armCm: Math.round(armCm * 10) / 10, afterCm: Math.round(after * 10) / 10 });
  }
  // (5 December 2026) the right leg lifted by the view in stages, as a hand might: with the leg chosen, a drag of the view
  // up 150 px, 10 px at a time in five quick moves, each stage followed by a pause of 250 ms. The thigh lifts at each
  // stage and carries the right arm up with it; on the pauses the push of what lies past the stop acts (LIMB_BLOCK
  // pastStopRestS). On the game before that push the leg ended 93 mm inside the arm. The leg must end no deeper than the
  // stop and nothing may move once the lift has come to rest; then the arm goes home once another limb is chosen, or once
  // the view lowers the leg. And after D, which swings the leg out against the arm and leaves the leg where the keys put
  // it, nothing moves but the arm's way back, and the arm goes home once the view lowers the leg (it stayed about 696 mm
  // off its start until Reset body: D ended its way back, PUSH_BACK aimKept). Last, a key still moves the arm and the leg.
  {
    const limb = 'rightLeg', arm = 'rightArm';
    const ends = () => page.evaluate(() => { const s = window.__nsQA.inspect(), L = s.limbs, o = {}; for (const k of ['rightLeg', 'rightArm']) o[k] = L.ends[k] ? { root: L.ends[k].root, bend: L.ends[k].bend, end: L.ends[k].end } : null; return { e: o, hip: s.bodyDrawnJoints.hip_flex_R, elbow: s.bodyDrawnJoints.r_elbow_flex, chosen: L.limb }; });
    const deepMm = x => Math.round(limbsOverlapM(rodsOf(limb, x.e[limb]), rodsOf(arm, x.e[arm]), rodsNearest) * 10000) / 10;
    const offMm = (x, y, k) => Math.round(Math.hypot(...x.e[k].end.map((v, i) => v - y.e[k].end[i])) * 10000) / 10;
    // (polls up to `ms` for the arm, and the leg too with `leg`, within 3 mm of where it started)
    const home = async (e0, ms, leg = false) => { let x; for (let t = 0; t <= ms; t += 250) { x = await ends(); if (offMm(x, e0, arm) <= 3 && (!leg || offMm(x, e0, limb) <= 3)) break; await page.waitForTimeout(250); } return x; };
    const viewDown = async at => { await page.mouse.move(at[0], at[1] - 150); await page.mouse.down(); for (let j = 1; j <= 30; j++) { await page.mouse.move(at[0], at[1] - 150 + 5 * j); await page.waitForTimeout(20); } await page.waitForTimeout(300); await page.mouse.up(); };
    for (const then of ['another limb', 'the view down', 'D']) {
      await page.close(); page = await open();
      await page.keyboard.press('3'); await page.waitForTimeout(1500);
      // (a place on the picture with nothing under the pointer, so the drag turns the view)
      let at = null;
      for (const [x, y] of [[200, 560], [160, 450], [1100, 450], [1120, 560], [80, 600], [1200, 640]]) {
        await page.mouse.move(x, y); await page.waitForTimeout(160);
        if (!await page.evaluate(() => String(window.__nsQA.inspect().controlTargets?.front || ''))) { at = [x, y]; break; }
      }
      assert.ok(at, `staged lift, then ${then}: a place on the picture with nothing under the pointer`);
      const e0 = await ends();
      await page.mouse.down();
      for (let i = 1; i <= 15; i++) { for (let j = 1; j <= 5; j++) { await page.mouse.move(at[0], at[1] - 10 * (i - 1) - 2 * j); await page.waitForTimeout(16); } await page.waitForTimeout(250); }
      await page.waitForTimeout(300); await page.mouse.up(); await page.waitForTimeout(1500);
      const e1 = await ends();
      const c = { case: 'staged lift', then, at, hipDeg: Math.round(e1.hip), elbowDeg: Math.round(e1.elbow), armOffMm: offMm(e1, e0, arm), liftMm: deepMm(e1) };
      report.cases.push(c);
      assert.equal(e1.chosen, limb, `staged lift, then ${then}: the leg stays chosen`);
      assert.ok(e1.hip > 80, `staged lift, then ${then}: the view lifted the thigh (${Math.round(e1.hip)} degrees)`);
      assert.ok(c.liftMm <= DEEPEST_MM, `staged lift, then ${then}: the leg lies no deeper in the arm than the stop (${c.liftMm} mm, at most ${DEEPEST_MM}; 93 mm on the game before the push after the last move)`);
      await page.waitForTimeout(500);
      const e2 = await ends();
      c.restMm = Math.max(offMm(e2, e1, limb), offMm(e2, e1, arm));
      assert.ok(c.restMm < 1, `staged lift, then ${then}: nothing moves once the lift has come to rest (${c.restMm} mm in the next 0.5 s)`);
      if (then === 'another limb') {
        await page.keyboard.press('1');
        const x = await home(e0, 5000, true);
        c.backArmMm = offMm(x, e0, arm); c.backLegMm = offMm(x, e0, limb);
        assert.ok(c.backArmMm <= 3 && c.backLegMm <= 3, `staged lift, then another limb chosen: the leg and the arm go home (the arm ${c.backArmMm} mm, the leg ${c.backLegMm} mm off their starts)`);
      } else if (then === 'the view down') {
        await viewDown(at);
        const x = await home(e0, 5000);
        c.downHipDeg = Math.round(x.hip); c.backArmMm = offMm(x, e0, arm);
        assert.ok(x.hip < 10, `staged lift, then the view down: the leg goes down with the view (${c.downHipDeg} degrees)`);
        assert.ok(c.backArmMm <= 3, `staged lift, then the view down: the arm goes home (${c.backArmMm} mm off its start)`);
      } else {
        const r = await hold(limb, 'd', 1500), let0 = await ends();
        c.swingCm = Math.round(r.cm * 10) / 10;
        assert.ok(r.cm > 10, `staged lift, then D: D held 1.6 s swings the leg (${c.swingCm} cm)`);
        await page.waitForTimeout(1000);
        const x = await ends();
        c.afterLegMm = offMm(x, let0, limb); c.afterArmFromStartMm = [offMm(let0, e0, arm), offMm(x, e0, arm)];
        assert.ok(c.afterLegMm < 5, `staged lift, then D: the leg stays where D put it once D is let go (${c.afterLegMm} mm in the next second)`);
        assert.ok(c.afterArmFromStartMm[1] <= c.afterArmFromStartMm[0] + 2, `staged lift, then D: once D is let go the arm moves only on its way home (${c.afterArmFromStartMm.join(' then ')} mm off its start)`);
        await viewDown(at);
        const y = await home(e0, 5000);
        c.downHipDeg = Math.round(y.hip); c.backArmMm = offMm(y, e0, arm);
        assert.ok(c.backArmMm <= 3, `staged lift, then D, then the view down: the arm goes home (${c.backArmMm} mm off its start; about 696 mm before, D had ended its way back)`);
      }
      // nothing is stuck: the arm, chosen, draws in with S (from its start W has no further to reach), and the leg,
      // chosen again, swings with A
      await page.waitForTimeout(500);
      await page.keyboard.press('4'); await page.waitForTimeout(600);
      const sArm = await hold(arm, 's', 500);
      await page.keyboard.press('3'); await page.waitForTimeout(600);
      const a = await hold(limb, 'a', 500);
      c.sCm = Math.round(sArm.cm * 10) / 10; c.aCm = Math.round(a.cm * 10) / 10;
      assert.ok(sArm.cm > 3 && a.cm > 3, `staged lift, then ${then}: S still moves the arm (${c.sCm} cm) and A the leg (${c.aCm} cm)`);
    }
  }
  // (12 December 2026) each leg held straight, with the thigh as far back as it goes and as far across the other leg as
  // it goes: the leg's number, the down arrow nine times and W to straighten the knee, then the swing key that takes the
  // leg across (D for the left leg, A for the right) held to its end, the down arrow and W again. W and A or D have
  // nowhere further to go there, and S, which draws the foot toward the hip, must bend the knee: before ns-limb-pace
  // KEY_STRAIGHT_IN the hold's key step refused every frame's share of that bend and S moved the foot 0 mm (and W then
  // had nothing to stretch). Now S held 1 s draws the foot in and W held 1 s stretches the leg out again.
  for (const [limb, digit, across, s] of [['leftLeg', '2', 'd', 'L'], ['rightLeg', '3', 'a', 'R']]) {
    await page.close(); page = await open();
    await page.keyboard.press(digit); await page.waitForTimeout(1500);
    const backDown = async () => { for (let i = 0; i < 9; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(220); } await page.waitForTimeout(400); };
    await backDown();
    await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w'); await page.waitForTimeout(400);
    await page.keyboard.down(across); await page.waitForTimeout(3000); await page.keyboard.up(across); await page.waitForTimeout(500);
    await backDown();
    await page.keyboard.down('w'); await page.waitForTimeout(1000); await page.keyboard.up('w'); await page.waitForTimeout(500);
    const corner = await state(limb), d = corner.drawn;
    const c = { case: 'straight leg back and across', limb, flexDeg: Math.round(d['hip_flex_' + s]), abdDeg: Math.round(d['hip_abd_' + s]), kneeDeg: Math.round(d['knee_ext_' + s]) };
    report.cases.push(c);
    assert.equal(corner.chosen, limb, `${c.case}: ${digit} chooses the ${limb}`);
    assert.ok(c.flexDeg <= -20 && c.abdDeg <= -20 && c.kneeDeg >= -12, `${c.case}, ${limb}: the leg is held back (${c.flexDeg} degrees), across (${c.abdDeg}) and straight (knee ${c.kneeDeg})`);
    const sIn = await hold(limb, 's', 1000);
    c.sCm = Math.round(sIn.cm * 10) / 10; c.sKneeDeg = Math.round((await state(limb)).drawn['knee_ext_' + s]);
    assert.ok(sIn.cm > 5, `${c.case}, ${limb}: S held 1 s draws the foot in (${c.sCm} cm; 0.0 before)`);
    const wOut = await hold(limb, 'w', 1000);
    c.wCm = Math.round(wOut.cm * 10) / 10;
    assert.ok(wOut.cm > 2, `${c.case}, ${limb}: W held 1 s then stretches the leg out again (${c.wCm} cm)`);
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

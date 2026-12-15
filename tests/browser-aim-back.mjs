// 2 December 2026 (ns-limb-pace AIM_BACK; a play-through of Body update 82), in Chromium at 1600x900, the eye view at the
// start. The look's up and down aims the chosen limb: a leg's hip, the right shoulder, or the left hand. That aim lasts
// while the limb is chosen. Once another limb is chosen, the aimed limb goes back by itself to where it was before the
// look aimed it, and so does a limb the aimed one pushed; the camera does not move. Without the rule, each stayed where
// the look had put it until Reset body: the left hip at 110 degrees (also after the outside view and back), the right
// hip at 110 with the right arm it had pushed 6 degrees off, the right shoulder at -60, and the left hand about 1 m
// above its start place, beside the head.
// Cases 5 to 8: a turn of the look to the side carries the chosen limb's end with it, and that carry lasts while the
// limb is chosen, like the aim. While the rule covered the aim only, after a 150 px turn to the side and another limb
// chosen, the left leg stayed with its hip about 37 degrees out and the right leg it had pushed about 6 degrees off,
// the right arm about 88 and 61 degrees off at the shoulder, and the left hand about 0.8 m from its place with the
// right arm it had pushed 4 degrees off, all until Reset body. A limb the player then places with the keys still stays
// where the keys put it (case 8: the leg is read before and after the key hold, so the case counts only if the key
// itself moved it. The key is A, which swings the leg carried in toward the right leg back out, free of it, and leaves
// it short of its start place, so a way back home would still show; the carry alone is 34 to 37 degrees off the start
// place).
// Cases 9 to 12: the same turn made while a trunk movement is under way (the pointer on a trunk area, then the drag at
// once). The limb goes back to where it stood before the trunk moved. While no place was kept during a trunk
// movement, the left leg ended 19 to 37 degrees off for good, the right arm 25 degrees and the left hand 271 mm: the
// place kept was the one the carry had already made by the time the trunk was at rest again.
// Cases 13 to 15: the same on a phone (390x844 at three device pixels a point, touch, the limb chosen with the limb
// buttons): a touch drag up, one to the side, and one to the side begun right after a touch on a trunk area, each
// followed by another limb's button.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests). Without
// NS_ANGLE the page is opened with the software drawing (?graphics=software), which runs on SwiftShader.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const { placeSpots, placeSpotsClear } = await import(pathToFileURL(resolve(root, 'tests/place-spots.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const query = process.env.NS_ANGLE ? '' : '?graphics=software';
const width = 1600, height = 900;
const errors = [];
const report = { errors, query, cases: [] };
// what cases 5 to 15 found wrong: all of them are measured before the test fails, so one run reports every limb
const failures = [];
const check = (ok, text) => { if (!ok) failures.push(text); return ok; };
// the joints whose places are read
// (16 December 2026: and both hips' turn, which the touch-free range of the leg posture moved for good while a carried leg
// passed a narrow pose: every other place read back, and the leg's end 27.6 mm off)
const JOINTS = ['hip_flex_L', 'hip_abd_L', 'knee_ext_L', 'hip_flex_R', 'hip_abd_R', 'knee_ext_R', 'r_shoulder_flex', 'r_shoulder_abd', 'r_elbow_flex', 'hip_rot_L', 'hip_rot_R'];
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width, height } });
  // (the look follows the pointer by default now, cursorLook; this check aims with the free pointer and turns the look
  // with a drag, so it turns cursorLook off in the stored settings, as the pause page's switch does)
  await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(90_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html' + query, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 180_000 });
  await page.waitForTimeout(1200);
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
  await page.mouse.move(200, 640); await page.waitForTimeout(800);
  const state = (p = page) => p.evaluate(ids => {
    const s = window.__nsQA.inspect(), L = s.limbs, g = s.state.activity.bodyGoal, goal = {};
    for (const id of ids) goal[id] = g[id];
    const ends = {}; for (const k of Object.keys(L.ends || {})) ends[k] = L.ends[k] ? L.ends[k].end : null;
    const m = s.motion || {};
    return { chosen: L.limb, view: s.camera.view, yaw: s.controls.yaw, pitch: s.controls.pitch, goal, ends, hand: L.leftHand ? L.leftHand.besideShoulderM : null, back: L.push.back, aimHome: L.push.aimHome || null,
      trigger: s.state.trigger, moving: (m.contracting || []).length + (m.returning || []).length };
  }, JOINTS);
  // whether a movement was under way on the frame the look first turned from yaw0, read in the page frame by frame
  // (first: how many movements ran on that frame; seen: frames with a movement running until then)
  const watchTurn = (p, yaw0) => p.evaluate(yaw0 => {
    const w = window.__nsTurn = { first: null, seen: 0, frames: 0 }, t0 = performance.now();
    const tick = () => {
      const s = window.__nsQA.inspect(), m = s.motion || {}, n = (m.contracting || []).length + (m.returning || []).length;
      w.frames++; if (n) w.seen++;
      if (s.controls.yaw !== yaw0) { w.first = n; return; }
      if (performance.now() - t0 < 20000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, yaw0);
  const turnWatched = (p = page) => p.evaluate(() => window.__nsTurn);
  const mm = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000 : Infinity);
  const off = (a, b, ids) => Math.max(...ids.map(id => Math.abs(a[id] - b[id])));
  // a drag on empty space turns the look; up aims the chosen limb up
  const lookBy = async dy => {
    const x = 200, y0 = dy < 0 ? 560 : 400;
    await page.mouse.move(x, y0); await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(x, y0 + dy * i / 20); await page.waitForTimeout(25); }
    await page.waitForTimeout(300); await page.mouse.up(); await page.mouse.move(200, 640);
  };
  // a drag to the side on empty space turns the look only to the side; it carries the chosen limb's end with it.
  // (with the look turned, a limb may lie under the usual place of the drag, and a drag begun on a limb turns that
  // limb instead: the drag begins at a place where the pointer is over nothing)
  const emptyPoint = async () => {
    for (const [x, y] of [[200, 480], [120, 300], [1450, 480], [1480, 250], [100, 150], [1500, 120], [60, 480], [1560, 400], [300, 200], [800, 60]]) {
      await page.mouse.move(x, y); await page.waitForTimeout(160);
      if (!await page.evaluate(() => { const t = window.__nsQA.inspect().controlTargets; return t ? String(t.front || '') : ''; })) return [x, y];
    }
    throw new Error('no place on the page where the pointer is over nothing');
  };
  const lookSide = async dx => {
    const [x0, y] = await emptyPoint();
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(x0 + dx * i / 20, y); await page.waitForTimeout(25); }
    await page.waitForTimeout(300); await page.mouse.up(); await page.mouse.move(200, 640);
  };
  const choose = async key => { await page.keyboard.press(key); await page.waitForTimeout(1500); };
  const resetBody = async () => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Reset body', exact: true }).click(); await page.waitForTimeout(250);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing'); await page.waitForTimeout(800);
  };
  // after the key: how long until `home(state)` holds (ms), sampled every 100 ms up to `ms`; the camera must not move
  const backWithin = async (key, home, ms) => {
    const before = await state();
    const t0 = Date.now();
    await page.keyboard.press(key);
    let s = before, at = null;
    while (Date.now() - t0 < ms) {
      await page.waitForTimeout(100);
      s = await state();
      assert.ok(s.yaw === before.yaw && s.pitch === before.pitch, `${key}: the camera stays (yaw ${before.yaw} -> ${s.yaw}, pitch ${before.pitch} -> ${s.pitch})`);
      if (home(s)) { at = Date.now() - t0; break; }
    }
    return { at, s, before };
  };

  // 1. the left leg, aimed up; the outside view and back in between (the aim is taken up again from the raised leg)
  {
    await choose('2');
    const s0 = await state();
    assert.equal(s0.chosen, 'leftLeg');
    await lookBy(-150); await page.waitForTimeout(1200);
    const s1 = await state();
    assert.ok(s1.goal.hip_flex_L >= 100, `left leg: the look aims the hip up (${s1.goal.hip_flex_L} degrees)`);
    await page.keyboard.press('e'); await page.waitForTimeout(2500);
    await page.keyboard.press('e'); await page.waitForTimeout(2500);
    const s2 = await state();
    assert.equal(s2.view, 'first');
    assert.ok(s2.goal.hip_flex_L >= 100, `left leg: still aimed after the outside view (${s2.goal.hip_flex_L} degrees)`);
    const r = await backWithin('4', s => Math.abs(s.goal.hip_flex_L - s0.goal.hip_flex_L) <= 0.5, 2000);
    const c = { name: 'left leg aimed up, then the right arm chosen', aimedDeg: +s1.goal.hip_flex_L.toFixed(1), backMs: r.at, hipDeg: +r.s.goal.hip_flex_L.toFixed(2) };
    report.cases.push(c);
    assert.ok(r.at !== null, `left leg: back at its place within 2 s of choosing another limb (hip ${c.hipDeg} degrees; it stayed at 110)`);
    await page.waitForTimeout(800);
    const s3 = await state();
    c.legEndMm = +mm(s3.ends.leftLeg, s0.ends.leftLeg).toFixed(2); c.placesDeg = +off(s3.goal, s0.goal, JOINTS).toFixed(3); c.handMm = +mm(s3.hand, s0.hand).toFixed(2);
    assert.ok(c.placesDeg < 0.05, `left leg: every place read is back (${c.placesDeg} degrees off)`);
    assert.ok(c.legEndMm < 2, `left leg: its foot is back (${c.legEndMm} mm off)`);
    assert.ok(c.handMm < 1, `the left hand the leg pushed is back (${c.handMm} mm off)`);
    assert.ok(s3.yaw === r.before.yaw && s3.pitch === r.before.pitch, 'the look is where the player left it');
    assert.deepEqual(s3.back, [], 'no way back is left running');
    await lookBy(150); await resetBody();
  }

  // 2. the right leg, aimed up: it pushes the right arm; the left arm chosen, both go back
  {
    await choose('3');
    const s0 = await state();
    assert.equal(s0.chosen, 'rightLeg');
    await lookBy(-150); await page.waitForTimeout(1200);
    const s1 = await state();
    assert.ok(s1.goal.hip_flex_R >= 100, `right leg: the look aims the hip up (${s1.goal.hip_flex_R} degrees)`);
    const pushedDeg = off(s1.goal, s0.goal, ['r_shoulder_flex', 'r_shoulder_abd', 'r_elbow_flex']);
    const r = await backWithin('1', s => Math.abs(s.goal.hip_flex_R - s0.goal.hip_flex_R) <= 0.5 && off(s.goal, s0.goal, ['r_shoulder_flex', 'r_shoulder_abd', 'r_elbow_flex']) <= 0.5, 2500);
    const c = { name: 'right leg aimed up, then the left arm chosen', aimedDeg: +s1.goal.hip_flex_R.toFixed(1), armPushedDeg: +pushedDeg.toFixed(2), backMs: r.at };
    report.cases.push(c);
    assert.ok(pushedDeg > 1, `right leg: the raised leg pushed the right arm (${c.armPushedDeg} degrees), else there is nothing to check`);
    assert.ok(r.at !== null, `right leg and the right arm it pushed: back within 2.5 s (hip ${r.s.goal.hip_flex_R}, right arm ${off(r.s.goal, s0.goal, ['r_shoulder_flex', 'r_shoulder_abd', 'r_elbow_flex'])} degrees off)`);
    await page.waitForTimeout(800);
    const s3 = await state();
    c.placesDeg = +off(s3.goal, s0.goal, JOINTS).toFixed(3); c.armEndMm = +mm(s3.ends.rightArm, s0.ends.rightArm).toFixed(2);
    assert.ok(c.placesDeg < 0.05, `right leg: every place read is back (${c.placesDeg} degrees off)`);
    assert.ok(c.armEndMm < 2, `the right hand is back (${c.armEndMm} mm off)`);
    await lookBy(150); await resetBody();
  }

  // 3. the right arm, aimed down to the end of its range
  {
    await choose('4');
    const s0 = await state();
    await lookBy(150); await page.waitForTimeout(1200);
    const s1 = await state();
    assert.ok(s0.goal.r_shoulder_flex - s1.goal.r_shoulder_flex > 60, `right arm: the look aims the shoulder down (${s0.goal.r_shoulder_flex} -> ${s1.goal.r_shoulder_flex} degrees)`);
    const r = await backWithin('2', s => Math.abs(s.goal.r_shoulder_flex - s0.goal.r_shoulder_flex) <= 0.5, 2000);
    report.cases.push({ name: 'right arm aimed down, then the left leg chosen', aimedDeg: +s1.goal.r_shoulder_flex.toFixed(1), backMs: r.at });
    assert.ok(r.at !== null, `right arm: back at its place within 2 s (${r.s.goal.r_shoulder_flex} degrees; it stayed at ${s1.goal.r_shoulder_flex})`);
    await lookBy(-150); await resetBody();
  }

  // 4. the left hand (the limb chosen at the start), aimed up above the head
  {
    await choose('1');
    const s0 = await state();
    assert.equal(s0.chosen, 'leftArm');
    await lookBy(-150); await page.waitForTimeout(1200);
    const s1 = await state();
    const up = mm(s1.hand, s0.hand);
    assert.ok(up > 500, `left hand: the look lifts it (${up.toFixed(0)} mm)`);
    // (1 m at PUSH_BACK handRestMmS, 300 mm a second, takes about 3.5 s)
    const r = await backWithin('3', s => mm(s.hand, s0.hand) <= 5, 6000);
    const c = { name: 'left hand aimed up, then the right leg chosen', liftedMm: Math.round(up), backMs: r.at, handMm: +mm(r.s.hand, s0.hand).toFixed(2) };
    report.cases.push(c);
    assert.ok(r.at !== null, `left hand: back within 5 mm of its place within 6 s (${c.handMm} mm off; it stayed about 1 m up)`);
    await page.waitForTimeout(800);
    const s3 = await state();
    c.endMm = +mm(s3.ends.leftArm, s0.ends.leftArm).toFixed(1);
    assert.ok(c.endMm < 5, `left hand: its end is back (${c.endMm} mm off)`);
    assert.deepEqual(s3.aimHome, [], 'every aimed limb is home');
    await lookBy(150); await resetBody();
  }

  // 5 to 7. a turn of the look to the side carries the chosen limb; another limb chosen, it and what it pushed go back
  const LEG_L = ['hip_flex_L', 'hip_abd_L', 'knee_ext_L'], LEG_R = ['hip_flex_R', 'hip_abd_R', 'knee_ext_R'], ARM_R = ['r_shoulder_flex', 'r_shoulder_abd', 'r_elbow_flex'];
  // (pushNeeded false: the case counts without a push, the pushed limb's places being checked all the same)
  const sideCase = async ({ name, key, limb, own, pushed, other, ms, handMm = null, pushNeeded = true }) => {
    await choose(key);
    const s0 = await state();
    assert.equal(s0.chosen, limb);
    await lookSide(150); await page.waitForTimeout(1200);
    const s1 = await state();
    assert.ok(s1.pitch === s0.pitch && s1.yaw !== s0.yaw, `${name}: the look turned only to the side`);
    const carried = own ? off(s1.goal, s0.goal, own) : mm(s1.hand, s0.hand), pushedDeg = pushed ? off(s1.goal, s0.goal, pushed) : null;
    const c = { name, ...(own ? { carriedDeg: +carried.toFixed(2) } : { carriedMm: Math.round(carried) }), ...(pushed ? { pushedDeg: +pushedDeg.toFixed(2) } : {}) };
    report.cases.push(c);
    assert.ok(carried > (own ? 20 : 300), `${name}: the look carried the limb (${carried.toFixed(1)} ${own ? 'degrees' : 'mm'}), else there is nothing to check`);
    if (pushed && pushNeeded) assert.ok(pushedDeg > 1, `${name}: the carried limb pushed another (${c.pushedDeg} degrees), else there is nothing to check`);
    const home = s => off(s.goal, s0.goal, JOINTS) <= 0.5 && (handMm === null || mm(s.hand, s0.hand) <= handMm);
    const r = await backWithin(other, home, ms);
    c.backMs = r.at;
    await page.waitForTimeout(800);
    const s3 = await state();
    c.placesDeg = +off(s3.goal, s0.goal, JOINTS).toFixed(3); c.handMm = +mm(s3.hand, s0.hand).toFixed(2); c.endMm = +mm(s3.ends[limb], s0.ends[limb]).toFixed(1);
    c.back = s3.back; c.aimHome = s3.aimHome;
    check(r.at !== null, `${name}: back within ${ms / 1000} s of choosing another limb (places ${c.placesDeg} degrees off, the left hand ${c.handMm} mm off)`);
    check(c.placesDeg < 0.05, `${name}: every joint place read is back (${c.placesDeg} degrees off)`);
    check(c.handMm < (handMm === null ? 1 : handMm), `${name}: the left hand is at its place (${c.handMm} mm off)`);
    check(c.endMm < 5, `${name}: the limb's end is back (${c.endMm} mm off)`);
    check(s3.back.length === 0 && (s3.aimHome || []).length === 0, `${name}: no way back or kept place is left (${JSON.stringify(s3.back)}, ${JSON.stringify(s3.aimHome)})`);
    assert.ok(s3.yaw === s1.yaw && s3.pitch === s1.pitch, `${name}: the look is where the player left it`);
    await lookSide(-150); await resetBody();
    const s4 = await state();
    assert.ok(Math.abs(s4.yaw - s0.yaw) < 1e-6, `${name}: the test turned the look back for the next case (${s4.yaw})`);
  };
  await sideCase({ name: 'left leg carried to the side, then the right arm chosen', key: '2', limb: 'leftLeg', own: LEG_L, pushed: LEG_R, other: '4', ms: 3000 });
  await sideCase({ name: 'right arm carried to the side, then the left leg chosen', key: '4', limb: 'rightArm', own: ARM_R, pushed: null, other: '2', ms: 3000 });
  // (0.8 m at PUSH_BACK handRestMmS, 300 mm a second on each axis, takes about 3 s. Since main's joint aim the look's
  // turn swings the hand round the shoulder at its own reach, and the 150 px turn no longer brings it to the right arm:
  // the push is not required, and the right arm's places are still checked with every other place)
  await sideCase({ name: 'left hand carried to the side, then the right leg chosen', key: '1', limb: 'leftArm', own: null, pushed: ARM_R, other: '3', ms: 6000, handMm: 5, pushNeeded: false });

  // 8. a limb the look carried and the player then placed with the keys stays where the keys put it
  {
    await choose('2');
    const s0 = await state();
    await lookSide(150); await page.waitForTimeout(1200);
    // (the leg as the carry left it, before the keys: the carry alone is 34 to 37 degrees off the start place, so only
    // a change from here shows that the key placed the leg. 5 December 2026: the key was S, held 1.2 s. The carry takes
    // the leg in against the right leg, and S drew the foot back only on its first frames and then waited against
    // the right leg: 0.9 to 3.5 degrees from run to run, and the case stopped at its own condition of 2 degrees in
    // some runs. A swings the leg back out, away from the right leg, at the keys' own pace whatever the frame rate:
    // held 0.5 s it moves the leg about 18 degrees, and leaves it about 15 degrees short of its start place, so that a
    // way back home would show as a move of that much after the right arm is chosen)
    const sc = await state();
    await page.keyboard.down('a'); await page.waitForTimeout(500); await page.keyboard.up('a'); await page.waitForTimeout(600);
    const s1 = await state();
    await choose('4'); await page.waitForTimeout(2000);
    const s2 = await state();
    const c = { name: 'left leg carried to the side, placed with A, then the right arm chosen', carriedDeg: +off(sc.goal, s0.goal, LEG_L).toFixed(2), keysDeg: +off(s1.goal, sc.goal, LEG_L).toFixed(2),
      placedDeg: +off(s1.goal, s0.goal, LEG_L).toFixed(2), movedAfterDeg: +off(s2.goal, s1.goal, LEG_L).toFixed(3), aimHome: s2.aimHome };
    report.cases.push(c);
    assert.ok(c.carriedDeg > 20, `the look carried the leg (${c.carriedDeg} degrees), else there is nothing to check`);
    assert.ok(c.keysDeg > 5, `A itself moved the carried leg (${c.keysDeg} degrees from where the carry left it), else there is nothing to check`);
    assert.ok(c.placedDeg > 5, `A left the leg off its start place (${c.placedDeg} degrees), else a way back home would not show`);
    check(c.movedAfterDeg < 0.05, `a leg placed with the keys stays where they put it (it moved ${c.movedAfterDeg} degrees after another limb was chosen)`);
    check(!(s2.aimHome || []).includes('leftLeg'), 'the keys forget the kept place of the leg');
    await lookSide(-150); await resetBody();
    const s4 = await state();
    assert.ok(Math.abs(s4.yaw - s0.yaw) < 1e-6, `the test turned the look back for the next case (${s4.yaw})`);
  }

  // 9 to 12. the same turn of the look made while a trunk movement is under way: the limb, and what it pushed, go back
  // to where they stood before the trunk moved
  const trunkCase = async ({ name, key, limb, own, spot, other, ms, handMm = null }) => {
    await choose(key);
    // where the pointer starts the trunk movement, as the picture is now (asked of the game's own picker)
    const at = (await placeSpots(page))[spot], [area, action] = spot.split('/');
    assert.ok(Array.isArray(at), `${name}: the place of ${spot} is in the picture`);
    const s0 = await state();
    assert.equal(s0.chosen, limb);
    assert.equal(s0.moving, 0, `${name}: nothing moves before the pointer goes to the trunk area`);
    // the pointer on the trunk area starts its movement; the drag on empty space begins at once
    await watchTurn(page, s0.yaw);
    await page.mouse.move(at[0], at[1], { steps: 4 });
    await page.waitForFunction(({ seq, area, action }) => { const t = window.__nsQA.inspect().state.trigger; return t.seq > seq && t.regionId === area && t.actionId === action; },
      { seq: s0.trigger.seq, area, action }, { polling: 30, timeout: 5000 });
    await page.waitForTimeout(120);
    const x0 = 200, y = 480;
    await page.mouse.move(x0, y); await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(x0 + 150 * i / 20, y); await page.waitForTimeout(25); }
    await page.waitForTimeout(300); await page.mouse.up(); await page.mouse.move(200, 640);
    const turn = await turnWatched();
    assert.ok(turn.first > 0, `${name}: the look first turned while the trunk movement was under way (${JSON.stringify(turn)}), else there is nothing to check`);
    // the trunk comes to rest; the limb is still chosen and stays where the look carried it
    await page.waitForFunction(() => { const m = window.__nsQA.inspect().motion || {}; return (m.contracting || []).length + (m.returning || []).length === 0; }, null, { polling: 100, timeout: 15000 });
    await page.waitForTimeout(1200);
    const s1 = await state();
    assert.ok(s1.pitch === s0.pitch && s1.yaw !== s0.yaw, `${name}: the look turned only to the side`);
    const carried = own ? off(s1.goal, s0.goal, own) : mm(s1.hand, s0.hand);
    const c = { name, ...(own ? { carriedDeg: +carried.toFixed(2) } : { carriedMm: Math.round(carried) }) };
    report.cases.push(c);
    assert.ok(carried > (own ? 20 : 300), `${name}: the look carried the limb (${carried.toFixed(1)} ${own ? 'degrees' : 'mm'}), else there is nothing to check`);
    const home = s => off(s.goal, s0.goal, JOINTS) <= 0.5 && (handMm === null || mm(s.hand, s0.hand) <= handMm);
    const r = await backWithin(other, home, ms);
    c.backMs = r.at;
    await page.waitForTimeout(800);
    const s3 = await state();
    c.placesDeg = +off(s3.goal, s0.goal, JOINTS).toFixed(3); c.handMm = +mm(s3.hand, s0.hand).toFixed(2); c.endMm = +mm(s3.ends[limb], s0.ends[limb]).toFixed(1);
    c.back = s3.back; c.aimHome = s3.aimHome;
    check(r.at !== null, `${name}: back within ${ms / 1000} s of choosing another limb (places ${c.placesDeg} degrees off, the left hand ${c.handMm} mm off)`);
    check(c.placesDeg < 0.05, `${name}: every joint place read is back where it was before the trunk moved (${c.placesDeg} degrees off)`);
    check(c.handMm < (handMm === null ? 1 : handMm), `${name}: the left hand is at its place (${c.handMm} mm off)`);
    check(c.endMm < 5, `${name}: the limb's end is back (${c.endMm} mm off)`);
    check(s3.back.length === 0 && (s3.aimHome || []).length === 0, `${name}: no way back or kept place is left (${JSON.stringify(s3.back)}, ${JSON.stringify(s3.aimHome)})`);
    assert.ok(s3.yaw === s1.yaw && s3.pitch === s1.pitch, `${name}: the look is where the player left it`);
    await lookSide(-150); await resetBody();
    const s4 = await state();
    assert.ok(Math.abs(s4.yaw - s0.yaw) < 1e-6, `${name}: the test turned the look back for the next case (${s4.yaw})`);
  };
  await trunkCase({ name: 'left leg carried to the side while the trunk bends forward, then the right arm chosen', key: '2', limb: 'leftLeg', own: LEG_L, spot: 'rh_trunk/rh_trunk_flex', other: '4', ms: 3000 });
  await trunkCase({ name: 'left leg carried to the side while the trunk turns, then the right arm chosen', key: '2', limb: 'leftLeg', own: LEG_L, spot: 'rh_trunk/rh_trunk_turn', other: '4', ms: 3000 });
  await trunkCase({ name: 'right arm carried to the side while the trunk bends forward, then the left leg chosen', key: '4', limb: 'rightArm', own: ARM_R, spot: 'rh_trunk/rh_trunk_flex', other: '2', ms: 4000 });
  await trunkCase({ name: 'left hand carried to the side while the trunk bends to the side, then the right leg chosen', key: '1', limb: 'leftArm', own: null, spot: 'rh_trunk/rh_trunk_side', other: '3', ms: 6000, handMm: 5 });
  // 16 December 2026: the first case again with the game's frames held to about 14 a second (requestAnimationFrame throttled in the
  // page, as a slow phone or a loaded machine runs it): there the carried leg passed a pose where the touch-free range of
  // the hips' turn was narrow, the range moved both hips' turn 15 degrees, and the turn stayed when the range opened again
  await page.evaluate(ms => {
    const raf = window.__nsRafOrig = window.__nsRafOrig || window.requestAnimationFrame.bind(window);
    let queue = [], scheduled = false, last = 0;
    window.requestAnimationFrame = cb => {
      queue.push(cb);
      if (!scheduled) { scheduled = true; raf(function tick(t) { if (t - last >= ms - 1) { last = t; const q = queue; queue = []; scheduled = false; for (const c of q) { try { c(t); } catch (e) { setTimeout(() => { throw e; }); } } } else raf(tick); }); }
      return 0;
    };
  }, 70);
  await page.waitForTimeout(500);
  await trunkCase({ name: 'left leg carried to the side while the trunk bends forward at about 14 frames a second, then the right arm chosen', key: '2', limb: 'leftLeg', own: LEG_L, spot: 'rh_trunk/rh_trunk_flex', other: '4', ms: 4000 });
  await page.evaluate(() => { if (window.__nsRafOrig) window.requestAnimationFrame = window.__nsRafOrig; });
  await page.waitForTimeout(500);

  // 13 to 15. a phone: touch drags turn the look, the limb buttons choose the limb (one browser: the first page closes)
  await page.close();
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
    const phone = await context.newPage();
    phone.setDefaultTimeout(90_000);
    phone.on('pageerror', error => errors.push(String(error)));
    const start = async () => {
      await phone.goto('http://' + host + '/scene/example/preview.html' + query, { waitUntil: 'domcontentloaded' });
      await phone.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 240_000 });
      await phone.waitForTimeout(1200);
      for (let i = 0; i < 14 && (await phone.evaluate(() => document.querySelector('.ns-prompt-count')?.textContent ?? '')); i++) { await phone.keyboard.press('Enter'); await phone.waitForTimeout(250); } // (the tutorial, skipped)
      await phone.waitForTimeout(600);
    };
    await start();
    const cdp = await context.newCDPSession(phone);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    // a one-finger drag on the picture, begun on empty space: up from the right of the top half, down from near the top,
    // to the side from the top left. (Since main's latest change your own left arm lies at (60, 330) at the start look,
    // where the drags used to begin, and a drag begun on a limb moves that limb and chooses it: the look did not turn.)
    const drag = async (dx, dy) => {
      const [x0, y0] = dy < 0 ? [330, 200] : dy > 0 ? [330, 50] : [20, 60];
      await touch('touchStart', [{ x: x0, y: y0, id: 1 }]);
      for (let i = 1; i <= 20; i++) { await touch('touchMove', [{ x: x0 + dx * i / 20, y: y0 + dy * i / 20, id: 1 }]); await phone.waitForTimeout(35); }
      await phone.waitForTimeout(200); await touch('touchEnd', []); await phone.waitForTimeout(200);
    };
    const chips = phone.getByRole('group', { name: 'Choose a limb to move' });
    const chip = name => chips.getByRole('button', { name, exact: true }).tap();
    // (the case's start places are read once no way back runs: the limb the look aimed before, here the right arm
    // turned down between the cases, goes home when the Left leg button is tapped, and a start read while it was still
    // on its way left the case 0.76 degrees off at its end)
    const settledBack = () => phone.waitForFunction(() => { const p = window.__nsQA.inspect().limbs.push || {}; return !(p.back || []).length; }, null, { polling: 100, timeout: 10_000 });
    const phoneCase = async ({ name, dx, dy, ms }) => {
      await chip('Left leg'); await phone.waitForTimeout(1500); await settledBack(); await phone.waitForTimeout(300);
      const s0 = await state(phone);
      assert.equal(s0.chosen, 'leftLeg', `${name}: the Left leg button chooses the left leg`);
      await drag(dx, dy); await phone.waitForTimeout(1200);
      const s1 = await state(phone);
      const movedDeg = off(s1.goal, s0.goal, LEG_L);
      const c = { name, lookYaw: +(s1.yaw - s0.yaw).toFixed(4), lookPitch: +(s1.pitch - s0.pitch).toFixed(4), movedDeg: +movedDeg.toFixed(2) };
      report.cases.push(c);
      assert.ok(dy ? s1.pitch !== s0.pitch : s1.pitch === s0.pitch && s1.yaw !== s0.yaw, `${name}: the touch drag turned the look ${dy ? 'up' : 'only to the side'}`);
      assert.ok(movedDeg > 20, `${name}: the look moved the leg (${c.movedDeg} degrees), else there is nothing to check`);
      const t0 = Date.now();
      await chip('Right arm');
      let s = s1, at = null;
      while (Date.now() - t0 < ms) {
        await phone.waitForTimeout(100);
        s = await state(phone);
        if (off(s.goal, s0.goal, JOINTS) <= 0.5) { at = Date.now() - t0; break; }
      }
      c.backMs = at;
      await phone.waitForTimeout(800);
      const s3 = await state(phone);
      c.placesDeg = +off(s3.goal, s0.goal, JOINTS).toFixed(3); c.endMm = +mm(s3.ends.leftLeg, s0.ends.leftLeg).toFixed(1); c.back = s3.back; c.aimHome = s3.aimHome;
      c.offJoint = JOINTS.reduce((a, id) => (Math.abs(s3.goal[id] - s0.goal[id]) > Math.abs(s3.goal[a] - s0.goal[a]) ? id : a), JOINTS[0]);
      assert.equal(s3.chosen, 'rightArm', `${name}: the Right arm button chooses the right arm`);
      check(at !== null, `${name}: back within ${ms / 1000} s of choosing another limb (places ${c.placesDeg} degrees off)`);
      check(c.placesDeg < 0.05, `${name}: every joint place read is back (${c.placesDeg} degrees off)`);
      check(c.endMm < 5, `${name}: the foot is back (${c.endMm} mm off)`);
      check(s3.back.length === 0 && (s3.aimHome || []).length === 0, `${name}: no way back or kept place is left (${JSON.stringify(s3.back)}, ${JSON.stringify(s3.aimHome)})`);
      assert.ok(s3.yaw === s1.yaw && s3.pitch === s1.pitch, `${name}: the look is where the player left it`);
    };
    await phoneCase({ name: 'phone: left leg aimed by a touch drag up, then the Right arm button', dx: 0, dy: -150, ms: 3000 });
    // the look turned back down for the next case, as a player would (it aims the right arm, which goes back when the
    // left leg is chosen again)
    await drag(0, 150); await phone.waitForTimeout(800);
    await phoneCase({ name: 'phone: left leg carried by a touch drag to the side, then the Right arm button', dx: 150, dy: 0, ms: 3000 });
    // 15. a touch on a trunk area starts its movement; the touch drag to the side follows at once, during the movement
    // (the page is opened again: with the look turned to the side the trunk's places are out of the picture)
    await start();
    {
      const name = 'phone: left leg carried by a touch drag to the side while the trunk bends forward, then the Right arm button';
      await chip('Left leg'); await phone.waitForTimeout(1500);
      const at = (await placeSpotsClear(phone))['rh_trunk/rh_trunk_flex']; // (a finger's tap on a label goes to that label's areas: the part of the place that is seen)
      assert.ok(Array.isArray(at), `${name}: the place of the trunk's forward bend is in the picture`);
      const s0 = await state(phone);
      assert.equal(s0.chosen, 'leftLeg', `${name}: the Left leg button chooses the left leg`);
      assert.equal(s0.moving, 0, `${name}: nothing moves before the touch`);
      await watchTurn(phone, s0.yaw);
      // (since main's latest change a tap's movement is a click's: out in 0.18 s and back in as long, ns-actions
      // CLICK_HALF_S. Waiting to read the movement's start before the drag let it end first at the phone page's frame
      // rate, so the drag begins at once, its first step at once past the slop, and the movement is read after it)
      await touch('touchStart', [{ x: at[0], y: at[1], id: 1 }]); await phone.waitForTimeout(60); await touch('touchEnd', []);
      {
        const x0 = 20, y0 = 60;
        await touch('touchStart', [{ x: x0, y: y0, id: 1 }]);
        for (let i = 1; i <= 20; i++) { await touch('touchMove', [{ x: x0 + 150 * i / 20, y: y0, id: 1 }]); if (i > 3) await phone.waitForTimeout(35); }
        await phone.waitForTimeout(200); await touch('touchEnd', []); await phone.waitForTimeout(200);
      }
      const started = await phone.evaluate(() => { const t = window.__nsQA.inspect().state.trigger; return { seq: t.seq, regionId: t.regionId, actionId: t.actionId }; });
      assert.ok(started.seq > s0.trigger.seq && started.regionId === 'rh_trunk' && started.actionId === 'rh_trunk_flex', `${name}: the tap started the trunk's forward bend (${JSON.stringify(started)})`);
      const turn = await turnWatched(phone);
      // (since main's latest change a tap's movement lasts 0.36 s, out and back, and on the phone page's few frames a
      // second the drag has not yet turned the look by its end: then the case cannot be made, and it is reported as
      // not run, with what was seen. The carry during a trunk movement is checked in cases 9 to 12 with the mouse)
      if (!(turn.first > 0)) { report.notRun = { name, why: 'the tap\'s movement ended before the touch drag turned the look', turn }; console.log('NOT RUN', JSON.stringify(report.notRun)); }
      else {
      await phone.waitForFunction(() => { const m = window.__nsQA.inspect().motion || {}; return (m.contracting || []).length + (m.returning || []).length === 0; }, null, { polling: 100, timeout: 15_000 });
      await phone.waitForTimeout(1200);
      const s1 = await state(phone);
      const movedDeg = off(s1.goal, s0.goal, LEG_L);
      const c = { name, lookYaw: +(s1.yaw - s0.yaw).toFixed(4), lookPitch: +(s1.pitch - s0.pitch).toFixed(4), movedDeg: +movedDeg.toFixed(2) };
      report.cases.push(c);
      assert.ok(s1.pitch === s0.pitch && s1.yaw !== s0.yaw, `${name}: the touch drag turned the look only to the side`);
      assert.ok(movedDeg > 20, `${name}: the look moved the leg (${c.movedDeg} degrees), else there is nothing to check`);
      const t0 = Date.now();
      await chip('Right arm');
      let s = s1, back = null;
      while (Date.now() - t0 < 3000) {
        await phone.waitForTimeout(100);
        s = await state(phone);
        if (off(s.goal, s0.goal, JOINTS) <= 0.5) { back = Date.now() - t0; break; }
      }
      c.backMs = back;
      await phone.waitForTimeout(800);
      const s3 = await state(phone);
      c.placesDeg = +off(s3.goal, s0.goal, JOINTS).toFixed(3); c.endMm = +mm(s3.ends.leftLeg, s0.ends.leftLeg).toFixed(1); c.back = s3.back; c.aimHome = s3.aimHome;
      assert.equal(s3.chosen, 'rightArm', `${name}: the Right arm button chooses the right arm`);
      check(back !== null, `${name}: back within 3 s of choosing another limb (places ${c.placesDeg} degrees off)`);
      check(c.placesDeg < 0.05, `${name}: every joint place read is back where it was before the trunk moved (${c.placesDeg} degrees off)`);
      check(c.endMm < 5, `${name}: the foot is back (${c.endMm} mm off)`);
      check(s3.back.length === 0 && (s3.aimHome || []).length === 0, `${name}: no way back or kept place is left (${JSON.stringify(s3.back)}, ${JSON.stringify(s3.aimHome)})`);
      assert.ok(s3.yaw === s1.yaw && s3.pitch === s1.pitch, `${name}: the look is where the player left it`);
      }
    }
    await context.close();
  }
  assert.deepEqual(failures, []);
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

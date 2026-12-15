// 13 December 2026 (ns-limb-pace KEY_HIP_TURN; the rule: a limb is never stuck), in Chromium at 1600x900, with real key
// events. The left leg chosen with 2 and turned inward by the limb turn (a double tap of Space, until the leg's turn is
// at its inward end); S held 2.5 s and once more 1.5 s folds the knee to its end, and A held 2.5 s takes the raised,
// bent leg out to the side: about 69 degrees of lift, 43 out, the knee at 120. There the hip's lift and its sideways
// joint move the foot along one line, and D moved nothing for as long as it was held (0 mm in 2 s on 3 fresh pages of
// 3 before this rule), nor A, until W. Now D held 2 s brings the leg back in, the hip's own turn taking a few degrees
// outward. A page on which the keys do not bring the leg to that pose (the body's own timing decides where S stops)
// is tried again fresh, at most three times.
// Later the same day (KEY_HIP_TURN back; no movement is permanent): the turn the keys added goes back where it was,
// here while D is still held once the leg is free, and it stays only while the leg stands where its hip's columns
// would meet again: a tap of D at the stall leaves it there, and W then takes the leg away and the turn goes back; and
// while it goes back with no key held, the leg's other joints stand still.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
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
const report = { errors, tries: [] };
const J = ['hip_flex_L', 'hip_abd_L', 'knee_ext_L', 'hip_rot_L', 'leg_turn_L'];
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  let stalled = null;
  for (let attempt = 0; attempt < 3 && !stalled; attempt++) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(45_000);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
    await page.waitForTimeout(1200);
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
    await page.waitForTimeout(600);
    // the left leg's end (m) and its joints as the game holds them (degrees)
    const leg = () => page.evaluate(J => { const s = window.__nsQA.inspect(), g = s.bodyJointTargets || {}; return { chosen: s.limbs.limb, end: s.limbs.ends.leftLeg.end, q: Object.fromEntries(J.map(id => [id, g[id]])) }; }, J);
    const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(500); return leg(); };
    // the leg's joints on every drawn frame while `on`
    await page.evaluate(J => { const R = window.__legRows = { on: false, rows: [] }; const tick = () => { if (R.on) { const g = window.__nsQA.inspect().bodyJointTargets || {}; R.rows.push(J.map(id => g[id])); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, J);
    const track = on => page.evaluate(on => { const R = window.__legRows; if (on) { R.rows = []; R.on = true; return null; } R.on = false; return R.rows; }, on);
    await page.keyboard.press('2'); await page.waitForTimeout(1500);
    let turned = await leg();
    for (let i = 0; i < 3 && !(turned.q.leg_turn_L < -60); i++) { await page.keyboard.press('Space'); await page.waitForTimeout(110); await page.keyboard.press('Space'); await page.waitForTimeout(2300); turned = await leg(); }
    assert.equal(turned.chosen, 'leftLeg', '2 chooses the left leg');
    assert.ok(turned.q.leg_turn_L < -60, `the limb turn turns the left leg inward (${turned.q.leg_turn_L})`);
    await hold('s', 2500); await hold('s', 1500);
    const out = await hold('a', 2500), q = out.q;
    const t = { attempt, legTurn: Math.round(q.leg_turn_L), lift: +q.hip_flex_L.toFixed(1), side: +q.hip_abd_L.toFixed(1), knee: +q.knee_ext_L.toFixed(1), hipTurn: +q.hip_rot_L.toFixed(1) };
    report.tries.push(t);
    if (q.hip_flex_L > 60 && q.hip_flex_L < 80 && q.hip_abd_L > 40 && q.knee_ext_L <= -118) stalled = { page, out, leg, hold, track, t };
    else await page.close();
  }
  assert.ok(stalled, `S, S and A brought the left leg to the raised, bent pose out to the side on one of three fresh pages (${JSON.stringify(report.tries)})`);
  const { page, out, leg, hold, track, t } = stalled;
  const hip0 = out.q.hip_rot_L;
  await track(true);
  const inn = await hold('d', 2000);
  const rowsD = await track(false), turns = rowsD.map(r => r[3]);
  t.dMm = Math.round(Math.hypot(...inn.end.map((v, i) => v - out.end[i])) * 1000);
  t.hipTurnMostInD = +Math.max(...turns).toFixed(2); t.hipTurnLeastInD = +Math.min(...turns).toFixed(2);
  t.hipTurnAfterD = +inn.q.hip_rot_L.toFixed(2);
  assert.ok(t.dMm > 100, `from there D held 2 s brings the left leg back in (${t.dMm} mm; 0 before)`);
  assert.ok(t.hipTurnMostInD > hip0 + 0.05 && t.hipTurnMostInD - hip0 <= 16.05 && t.hipTurnLeastInD >= hip0 - 0.05, `the hip's own turn goes a little outward, never inward (${hip0} -> at most ${t.hipTurnMostInD} degrees)`);
  assert.ok(Math.abs(t.hipTurnAfterD - hip0) <= 0.05, `and is back where it was once the leg is free (${t.hipTurnAfterD}; it stayed before)`);
  const back = await hold('a', 1500);
  t.aMm = Math.round(Math.hypot(...back.end.map((v, i) => v - inn.end[i])) * 1000);
  assert.ok(t.aMm > 100, `and A takes it out again (${t.aMm} mm)`);
  // from the stall again, D held a little longer than a tap brings the leg free, and the turn goes back partly after D is
  // let go: on those frames (no key held) the leg's other joints stand still while it does (the hold keeps its place
  // where the foot is drawn, not where it was before the turn went back). How much is left to go back when D is let go
  // depends on the frames, so up to three lengths of D are tried, A taking the leg back out between them.
  t.free = [];
  let free = null;
  for (const ms of [300, 250, 350]) {
    await track(true);
    await page.keyboard.down('d'); await page.waitForTimeout(ms); await page.keyboard.up('d');
    const upAt = await page.evaluate(() => window.__legRows.rows.length);
    await page.waitForTimeout(1500);
    const rows = await track(false), end = rows[rows.length - 1];
    let back = 0, frames = 0, others = 0;
    for (let i = upAt + 2; i < rows.length; i++) { const d = rows[i - 1][3] - rows[i][3]; if (d > 1e-6) { back += d; frames++; for (const k of [0, 1, 2]) others = Math.max(others, Math.abs(rows[i][k] - rows[i - 1][k])); } }
    const f = { dMs: ms, hipTurnEnd: +end[3].toFixed(2), backWithNoKey: +back.toFixed(2), frames, othersMovedDeg: +others.toFixed(3) };
    t.free.push(f);
    assert.ok(Math.abs(end[3] - hip0) <= 0.05, `D held ${ms} ms from the stall: the hip's turn goes back where it was (${f.hipTurnEnd})`);
    await hold('a', 1500); // (back out to the stall)
    if (frames >= 2) { free = f; break; }
  }
  assert.ok(free, `the turn went on back after D was let go on two frames or more for one of the lengths of D (${JSON.stringify(t.free)})`);
  assert.ok(free.othersMovedDeg <= 0.05, `while it goes back with no key held, the leg's other joints stand still (${free.othersMovedDeg} degrees at most a frame, ${free.frames} frames)`);
  // a tap of D at the stall: the turn it adds is held while the leg stays in the corner where the hip's two columns lie
  // within 20 degrees of one line (going back there would bring the stall back)
  const tap = await hold('d', 100);
  await page.waitForTimeout(1000);
  const still = await leg();
  t.tap = { hipTurn: +tap.q.hip_rot_L.toFixed(2), after1s: +still.q.hip_rot_L.toFixed(2), lift: +still.q.hip_flex_L.toFixed(1), side: +still.q.hip_abd_L.toFixed(1) };
  assert.ok(t.tap.hipTurn > hip0 + 0.5 && Math.abs(t.tap.after1s - t.tap.hipTurn) <= 0.05, `a tap of D at the stall: the turn it added is held there (${hip0} -> ${t.tap.hipTurn}, ${t.tap.after1s} a second later)`);
  // and W, straightening the knee, takes the leg out of that corner: the turn goes back
  await hold('w', 400);
  await page.waitForTimeout(1000);
  t.tap.afterW = +(await leg()).q.hip_rot_L.toFixed(2);
  assert.ok(Math.abs(t.tap.afterW - hip0) <= 0.05, `W then takes the leg out of that corner and the turn goes back (${t.tap.afterW})`);
  await page.close();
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

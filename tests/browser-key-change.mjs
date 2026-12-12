// 9 December 2026 (ns-limb-pace KEY_LINE_KEYS; the rule: a limb is never stuck), in Chromium at 1280x720, with real key
// events. S held, then W pressed and S let go between two frames of the game: W reaches out at once. Before, the keys'
// line of S stayed on for W, and where S had drawn the limb in along an arc that left that line, W moved nothing for as
// long as it was held. A frame that replays the keys' timing (the body otherwise still) has a moment with both keys or
// none between S and W, which ended the line; so the change is made while a movement of the left hand, started by the
// pointer on its place, is under way, and the frame then takes its keys as they stand at its end, as in play while
// anything else moves. The two key events are sent together (through the browser's DevTools protocol, as Playwright's
// keyboard sends its own), so that both fall between the same two frames; each frame's keys are logged in the page,
// and an attempt in which a frame saw both keys or neither, or no movement was under way at the change, is made again
// on a fresh page (at most three times).
// Cases (a fresh page each): the right leg chosen with 3 and lifted by six presses of the up arrow; S held 1 s draws
// the foot in, 33 degrees off the line it began on; W was then refused on every frame (0 mm in 4 s before the rule).
// The right arm chosen with 4, D held 3 s and W held 2 s take it out to the side and back, straight; S held 1 s folds it,
// the hand 56 degrees off the line; W then moved nothing (0 mm in 2 s).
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
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
const CODES = { w: ['KeyW', 87], s: ['KeyS', 83] };
const keyEvent = (type, key) => ({ type, key, code: CODES[key][0], windowsVirtualKeyCode: CODES[key][1], nativeVirtualKeyCode: CODES[key][1], ...(type === 'keyDown' ? { text: key } : {}) });
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  // a fresh page of the game, its tutorial skipped; the look does not follow the pointer (the stored setting, as the pause
  // page's switch sets it), since the pointer is put on a place of the brain
  const open = async () => {
    const page = await browser.newPage({ viewport: { width, height } });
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
  for (const C of [
    { limb: 'rightLeg', digit: '3', ups: 6, before: [] },
    { limb: 'rightArm', digit: '4', ups: 0, before: [['d', 3000], ['w', 2000]] }
  ]) {
    let done = null;
    const tries = [];
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      const page = await open();
      const now = () => page.evaluate(limb => { const s = window.__nsQA.inspect(); return { f: s.frames, chosen: s.limbs.limb, end: s.limbs.ends[limb].end, seq: s.state.trigger.seq }; }, C.limb);
      await page.keyboard.press(C.digit); await page.waitForTimeout(1500);
      assert.equal((await now()).chosen, C.limb, `${C.limb}: ${C.digit} chooses it`);
      for (let i = 0; i < C.ups; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200); }
      await page.waitForTimeout(1000);
      for (const [key, ms] of C.before) { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(400); }
      // each frame's keys and whether a movement is under way, logged in the page
      await page.evaluate(() => {
        window.__keyLog = [];
        const f = () => {
          const s = window.__nsQA.inspect(), k = (s.controls && s.controls.keys) || {}, m = s.motion || {};
          const busy = (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length;
          window.__keyLog.push({ f: s.frames, w: k.KeyW === true, s: k.KeyS === true, busy });
          if (window.__keyLog.length < 5000) requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
      const s0 = await now();
      await page.keyboard.down('s'); await page.waitForTimeout(1000);
      // (S still held) a movement of the left hand, started by the pointer on its place
      const spots = await placeSpots(page);
      const spotKey = Object.keys(spots).find(k => /^rh_hand\//.test(k));
      assert.ok(spotKey, `${C.limb}: a place of the left hand's movements is found`);
      const seq0 = (await now()).seq;
      await page.mouse.move(spots[spotKey][0], spots[spotKey][1], { steps: 2 });
      const fired = await page.waitForFunction(seq => window.__nsQA.inspect().state.trigger.seq > seq, seq0, { polling: 10, timeout: 3000 }).then(() => true, () => false);
      await page.waitForTimeout(120);
      const before = await now();
      // W down and S up, sent together
      const cdp = await page.context().newCDPSession(page);
      await Promise.all([cdp.send('Input.dispatchKeyEvent', keyEvent('keyDown', 'w')), cdp.send('Input.dispatchKeyEvent', keyEvent('keyUp', 's'))]);
      const at = await now();
      await page.waitForTimeout(1500);
      const after = await now();
      await page.keyboard.up('w'); await page.keyboard.up('s'); await page.waitForTimeout(300);
      const log = await page.evaluate(() => window.__keyLog);
      await page.close();
      // the frame W was first seen on, and the frame before it: S alone, then W alone (no frame with both or neither)
      const i = log.findIndex(r => r.w);
      const clean = i > 0 && log[i - 1].s && !log[i - 1].w && !log[i].s && log.slice(i, i + 3).every(r => r.w && !r.s);
      const t = { attempt, spot: spotKey, fired, clean, busyAtChange: i >= 0 ? log[i].busy : null, frames: after.f - at.f, movedMm: Math.round(mm(after.end, at.end)), sMm: Math.round(mm(before.end, s0.end)) };
      tries.push(t);
      if (fired && clean && t.busyAtChange > 0) done = t;
    }
    report.cases.push({ limb: C.limb, done, tries });
  }
  // (each case is played before any is judged, so that a failure shows every case)
  for (const { limb, done, tries } of report.cases) {
    assert.ok(done, `${limb}: the change of keys fell between two frames while the hand's movement was under way (${JSON.stringify(tries)})`);
    assert.ok(done.movedMm > 100, `${limb}: S held 1 s, then W pressed and S let go between two frames: W held 1.5 s reaches out (${done.movedMm} mm in ${done.frames} frames; 0 before)`);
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

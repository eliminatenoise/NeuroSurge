// 13 December 2026 (ns-limb-pace KEY_LINE_GIVES; the rule: a limb is never stuck), in Chromium at 1600x900 with real key
// events and the game's frames held to 20 a second (requestAnimationFrame throttled in the page, as a slow phone or a
// busy computer plays; at that rate the keys below take the same path on every run). The right arm raised overhead and
// then drawn in by S: from the start, 4 chooses the right arm; D 3 s, S 2.5 s, W 2.5 s and S 2.5 s; three presses of the
// up arrow; S 2.5 s, W 2.5 s and A 2 s raise the straight arm overhead; then S is held 2.5 s, let go, and held 1.5 s
// again. Before, the held S drew the arm in and then stopped with the elbow at about 91 degrees, and stood still for
// 1.7 s for as long as it was held, though pressed again it took the arm on 190 mm at once: each step of S from the
// place on the keys' line would have gone deeper into the head's keep-out, so the place was put on the hand itself, the
// hold had nothing to solve, and the keys' line put the place back where it was. Now such a frame counts as a frame on
// which S moved nothing, and from the second in a row the line starts again from the hand, as S pressed again does.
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
const width = 1600, height = 900, FRAME_MS = 50;
const errors = [];
const report = { errors };
const mm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 120_000 });
  await page.waitForTimeout(1200);
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
  await page.waitForTimeout(600);
  // the frames held to one every FRAME_MS: each frame's callbacks run on the first browser frame at least FRAME_MS after
  // the last
  await page.evaluate(ms => {
    const raf = window.requestAnimationFrame.bind(window);
    let queue = [], scheduled = false, last = 0;
    window.requestAnimationFrame = cb => {
      queue.push(cb);
      if (!scheduled) {
        scheduled = true;
        raf(function tick(t) {
          if (t - last >= ms - 1) { last = t; const q = queue; queue = []; scheduled = false; for (const c of q) { try { c(t); } catch (e) { setTimeout(() => { throw e; }); } } } else raf(tick);
        });
      }
      return 0;
    };
  }, FRAME_MS);
  await page.keyboard.press('4'); await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__nsQA.inspect().limbs.limb), 'rightArm', '4 chooses the right arm');
  // each frame: the keys, the hand, the elbow and the arm's sideways raise, logged in the page
  await page.evaluate(() => {
    window.__armLog = [];
    const f = () => {
      const s = window.__nsQA.inspect(), k = (s.controls && s.controls.keys) || {}, e = s.limbs && s.limbs.ends && s.limbs.ends.rightArm, q = s.bodyJointTargets || {};
      window.__armLog.push({ t: performance.now(), s: k.KeyS === true, keys: Object.keys(k).filter(x => k[x] === true).join(''), end: e ? e.end : null, elbow: q.r_elbow_flex, abd: q.r_shoulder_abd, flex: q.r_shoulder_flex });
      if (window.__armLog.length < 4000) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(300); };
  for (const [key, ms] of [['d', 3000], ['s', 2500], ['w', 2500], ['s', 2500]]) await hold(key, ms);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(450); }
  await page.waitForTimeout(300);
  for (const [key, ms] of [['s', 2500], ['w', 2500], ['a', 2000]]) await hold(key, ms);
  const mark = await page.evaluate(() => window.__armLog.length);
  await hold('s', 2500);
  const mark2 = await page.evaluate(() => window.__armLog.length);
  await hold('s', 1500);
  const log = await page.evaluate(() => window.__armLog);
  await page.close();
  // the arm before the last S: raised overhead (else the case was not reached)
  const pre = log[mark - 1];
  report.before = { abd: pre.abd, flex: pre.flex, elbow: pre.elbow };
  // the first S held after the raise: the longest stretch over which the hand moved under 1 mm in all while S was held
  // and the elbow was still 10 degrees or more short of its full bend (145)
  const held = log.slice(mark, mark2).filter(r => r.s && r.keys === 'KeyS' && Array.isArray(r.end));
  let still = 0, best = 0, from = null;
  for (let i = 1; i < held.length; i++) {
    if (!(held[i].elbow <= 135)) { from = null; continue; }
    if (from === null) from = i - 1;
    if (mm(held[i].end, held[from].end) < 1) { still = (held[i].t - held[from].t) / 1000; best = Math.max(best, still); }
    else from = i;
  }
  const last = held[held.length - 1], again = log.slice(mark2).filter(r => r.s && Array.isArray(r.end));
  report.firstS = { frames: held.length, travelMm: Math.round(mm(last.end, held[0].end)), elbowEnd: Math.round(last.elbow * 10) / 10, stillShortS: Math.round(best * 100) / 100 };
  report.againS = again.length ? { movedMm: Math.round(mm(again[again.length - 1].end, again[0].end)), elbowEnd: Math.round(again[again.length - 1].elbow * 10) / 10 } : null;
  assert.ok(pre.abd >= 170, `the straight arm is raised overhead before the last S (sideways raise ${pre.abd}), else there is nothing to check`);
  assert.ok(held.length >= 40, `S was held for 2.5 s at about 20 frames a second (${held.length} frames)`);
  assert.ok(best < 0.5, `S held on the arm raised overhead did not stand still with the elbow short of its full bend (${best.toFixed(2)} s still with the elbow at ${last.elbow.toFixed(1)} degrees; S pressed again then moved ${report.againS && report.againS.movedMm} mm)`);
  assert.ok(last.elbow > 135, `S held 2.5 s folds the arm raised overhead (the elbow at ${last.elbow.toFixed(1)} degrees; 91 before)`);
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

// 25 November 2026 (section 219, point 3; a browser hunt of Body update 78, finding 5; the rule: every area of the brain
// shows a clear movement), in Chromium at 1600x900, the eye view at the start.
// "Straighten left knee" and "Straighten right knee" moved the foot 5 px and "Straighten right elbow" the hand 8 px: the
// soft bend (ns-body EXTENSION_SOFT_BEND) drew the knee's 6 degrees of straightening as 1.7 and the elbow's 8
// as 2.4. While such a movement drives the joint to full extension half the soft bend now fades with it (ns-body
// softBendRelease, drawn in ns-app), so the joint is still drawn slightly bent at the movement's end (an extended limb
// is never drawn quite straight). Checked for the three, normal and reduced motion, from the game's own drawn joints
// and bones (inspect({ bonePx })), projected with the game's own view-projection:
//   - at rest the joint is drawn with its soft bend (the knee at 11.7, the elbow at 14.4);
//   - its own movement starts, and the drawn joint first goes toward straight and is never drawn more bent than at rest;
//   - at the movement's end it is drawn within 0.5 degrees of half its soft bend (the knee 5, the elbow 6), never
//     straighter;
//   - the foot's or hand's tip travels 8 px or more on your own body and on the mirror body;
//   - once the movement has returned nothing is lit or moving and the joint is drawn at its rest again (0.1 degrees).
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
const width = 1600, height = 900;
const errors = [];
const report = { errors, moves: [] };
const park = [1480, 420];
// where each movement lies on the strip in the eye view at the start (1600x900; the middle of its place's largest
// square, ns-bodymap ACTION_PLACES); the joint; its drawn rest; its drawn
// bend at the movement's end; the tip read
const MOVES = [
  { key: 'rh_knee/rh_knee_extend', at: [725, 68], joint: 'knee_ext_L', rest: -Math.hypot(6, 10), end: 5, tip: 'FJ3182' },
  { key: 'lh_knee/lh_knee_extend', at: [875, 63], joint: 'knee_ext_R', rest: -Math.hypot(6, 10), end: 5, tip: 'FJ3192' },
  { key: 'lh_elbow/lh_r_elbow_extend', at: [960, 125], joint: 'r_elbow_flex', rest: Math.hypot(8, 12), end: 6, tip: 'FJ3196' }
];
const px = (vp, p) => { const [x, y, z] = p; const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13], cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; return [(cx / cw * 0.5 + 0.5) * width, (0.5 - cy / cw * 0.5) * height]; };
const r1 = v => Math.round(v * 10) / 10;
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const reduced of [false, true]) {
    const page = await browser.newPage({ viewport: { width, height } });
    // (3 December 2026: since dbdad5c the look follows the pointer by default, cursorLook. This check rests the free pointer on an area to start its movement, which only the free-pointer mode does, so it
    // turns cursorLook off in the stored settings, as the pause page's switch does.)
    await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
    page.setDefaultTimeout(45_000);
    page.on('pageerror', error => errors.push(String(error)));
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
    await page.waitForTimeout(1200);
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
    await page.mouse.move(...park); await page.waitForTimeout(900);
    // (27 November 2026: the places are fitted to the view in the game, ns-brain VIEW_PLACES: the look spots are asked
    // for, tests/place-spots.mjs; the ones in MOVES are those of 26 November, used only if one is missing)
    const SPOTS = await placeSpots(page);
    await page.evaluate(tips => {
      window.__straightRun = (ms, joint) => new Promise(res => {
        const rows = [], t0 = performance.now();
        const f = () => {
          const s = window.__nsQA.inspect({ bonePx: true }), bp = s.bonePx || {}, m = s.motion || {};
          const pick = w => { const o = {}; for (const k of tips) if (bp[w] && bp[w][k]) o[k] = bp[w][k]; return o; };
          rows.push({ t: performance.now() - t0, vp: bp.vp, own: pick('own'), mirror: pick('mirror'), deg: (s.bodyDrawnJoints || {})[joint], seq: s.state.trigger.seq, act: s.state.trigger.actionId,
            busy: (m.contracting || []).length + (m.returning || []).length, lit: m.lit ?? null });
          if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(rows);
        };
        requestAnimationFrame(f);
      });
    }, MOVES.map(m => m.tip));
    const settle = async () => { await page.waitForFunction(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length === 0 && !m.lit && Object.values(s.areasShown || {}).every(v => !(v > 0.02)); }, null, { polling: 60, timeout: 10_000 }); await page.waitForTimeout(400); };
    for (const M of MOVES) {
      const tag = `${M.key}${reduced ? ' (reduced motion)' : ''}`;
      await page.mouse.move(...park, { steps: 3 }); await page.waitForTimeout(300); await settle();
      const pre = await page.evaluate(j => window.__straightRun(100, j), M.joint), P = pre[pre.length - 1];
      assert.ok(Math.abs(P.deg - M.rest) < 0.1, `${tag}: drawn at ${r1(P.deg)} at rest (want ${r1(M.rest)})`);
      const run = page.evaluate(j => window.__straightRun(1600, j), M.joint);
      await page.waitForTimeout(30);
      await page.mouse.move(...(SPOTS[M.key] || M.at), { steps: 4 });
      const rows = await run;
      const i0 = rows.findIndex(r => r.seq > P.seq);
      assert.ok(i0 > 0, `${tag}: the movement starts`);
      assert.equal(rows[i0].act, M.key.split('/')[1], `${tag}: its own movement starts`);
      const bend = rows.slice(i0).map(r => Math.abs(r.deg)), rest = Math.abs(M.rest);
      const first = bend.find(b => Math.abs(b - rest) > 0.05);
      assert.ok(first !== undefined && first < rest, `${tag}: the joint first goes toward straight`);
      assert.ok(Math.max(...bend) <= rest + 0.05, `${tag}: never drawn more bent than at rest (${r1(Math.max(...bend))})`);
      const least = Math.min(...bend);
      assert.ok(Math.abs(least - M.end) <= 0.5, `${tag}: drawn ${r1(least)} degrees bent at its end, at its straightest (want ${M.end}, within 0.5)`);
      // the tip's largest travel, seen with the camera of the frame before the movement
      const vp = rows[i0 - 1].vp, from = rows[i0 - 1], row = { move: tag, leastDeg: r1(least) };
      for (const who of ['own', 'mirror']) {
        const a = from[who][M.tip];
        assert.ok(a, `${tag}: the ${who} tip is read`);
        const pa = px(vp, a);
        row[who] = r1(Math.max(...rows.slice(i0).map(r => { const pb = px(vp, r[who][M.tip]); return Math.hypot(pb[0] - pa[0], pb[1] - pa[1]); })));
        assert.ok(row[who] >= 8, `${tag}: the ${who} tip travels ${row[who]} px (8 or more)`);
      }
      await settle();
      const after = await page.evaluate(j => window.__straightRun(200, j), M.joint);
      row.backDeg = r1(after[after.length - 1].deg);
      assert.ok(after.every(r => !r.lit && r.busy === 0), `${tag}: nothing lit or moving once it has returned`);
      assert.ok(Math.abs(after[after.length - 1].deg - M.rest) < 0.1, `${tag}: drawn at ${row.backDeg} after it returned (its rest ${r1(M.rest)})`);
      report.moves.push(row);
    }
    await page.close();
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

// 2 December 2026 (section 219, point 7: a check of update 81 joined with points 1 to 6): at 1600x900, with the pointer
// resting on the place of "Swing left arm in across the body" and a click there, the tip beside the pointer went to the
// other side of it and back during the movement in 18 of 84 visits (1 in 54 on update 81). The tip kept off a box of
// your own left hand worked out from the eye, while the eye view's camera stands half a metre behind and above the eye:
// as the hand swung in front of the eye that box lay over the tip for many frames, or spread to x -6991..145049 px. The
// tip now keeps off your hand as drawn (scene handScreenBox), which passes over the tip's place in two frames each way:
// while a movement runs a hand that only passes over the tip leaves it where it is (ns-quiet TIP_HAND_PASS_MS).
// Checked here, at 1600x900 after the tutorial: 30 visits to that movement's place (the pointer rests 0.6 s, then a
// click); from 0.25 s after the pointer stops until the movement has ended the tip keeps its place (corner, left, top),
// and the hand's box the tip keeps off is finite, no larger than the picture and holds your hand's bones as drawn.
// NS_TIP_VISITS sets the number of visits (30).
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
const { CLICK_HALF_S } = await import(pathToFileURL(resolve(root, 'scene/src/ns-actions.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const width = 1600, height = 900, park = [width - 30, height - 130], KEY = 'rh_shoulder/shoulder_adduction';
const VISITS = Number(process.env.NS_TIP_VISITS || 30);
const errors = [];
const report = { errors };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width, height } });
  // (3 December 2026: since dbdad5c the look follows the pointer by default, cursorLook. This check rests the free pointer on an area to start its movement, which only the free-pointer mode does, so it
  // turns cursorLook off in the stored settings, as the pause page's switch does.)
  await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(45_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
  await page.waitForTimeout(1200);
  for (let i = 0; i < 14 && (await page.evaluate(() => document.querySelector('.ns-prompt-count')?.textContent ?? '')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(260); }
  await page.mouse.move(...park); await page.waitForTimeout(1500);
  const at = (await placeSpots(page))[KEY];
  assert.ok(Array.isArray(at), `the place of ${KEY} is in the picture`);
  const [x, y] = at.map(Math.round);
  report.at = [x, y];
  // every drawn frame: the tip's place and words, whether a movement runs, the hand's box the tip keeps off (inspect labels
  // tipHand, CSS px) and your own hand's bones as drawn (inspect bonePx, projected with the game's camera)
  await page.evaluate(([W, H]) => {
    const HAND = /^arm:(hand|thumb_|index_|middle_|ring_|little_)/;
    window.__tipRec = ms => new Promise(res => {
      const rows = [], t0 = performance.now();
      const f = () => {
        const s = window.__nsQA.inspect({ labels: true, bonePx: true }), m = s.motion || {}, tip = document.querySelector('.ns-tip');
        const runs = (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length;
        const shown = Boolean(tip && !tip.hidden && tip.getClientRects().length);
        const hand = s.scene && s.scene.labels ? s.scene.labels.tipHand : undefined;
        let bones = 0, out = 0;
        const B = s.bonePx;
        if (hand && B && B.vp) {
          const v = B.vp;
          for (const [id, b] of Object.entries(B.own)) {
            if (!HAND.test(id) || !b[4]) continue;
            const w = v[3] * b[0] + v[7] * b[1] + v[11] * b[2] + v[15];
            if (!(w > 0.3)) continue;
            const px = ((v[0] * b[0] + v[4] * b[1] + v[8] * b[2] + v[12]) / w + 1) / 2 * B.w, py = (1 - (v[1] * b[0] + v[5] * b[1] + v[9] * b[2] + v[13]) / w) / 2 * B.h;
            bones++;
            if (px < hand[0] - 2 || px > hand[2] + 2 || py < hand[1] - 2 || py > hand[3] + 2) out++;
          }
        }
        rows.push({ t: Math.round(performance.now() - t0), runs, place: shown ? `${tip.style.left}|${tip.style.top}|${tip.style.transform}` : null, words: shown ? tip.innerText.replace(/\s+/g, ' ').slice(0, 60) : null, hand, bones, out });
        if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(rows);
      };
      requestAnimationFrame(f);
    });
  }, [width, height]);
  const visits = [];
  for (let i = 0; i < VISITS; i++) {
    await page.mouse.move(...park, { steps: 2 }); await page.waitForTimeout(800);
    const run = page.evaluate(() => window.__tipRec(4200));
    const t0 = await page.evaluate(() => performance.now());
    await page.mouse.move(x, y, { steps: 3 });
    const tArrive = await page.evaluate(t => performance.now() - t, t0);
    await page.waitForTimeout(600);
    await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up();
    const rows = await run;
    // from 0.25 s after the pointer stopped to the end of the movement started by the click
    const from = rows.findIndex(r => r.t >= tArrive + 250);
    let last = -1;
    for (let k = rows.length - 1; k >= 0; k--) if (rows[k].runs) { last = k; break; }
    const span = from >= 0 && last >= from ? rows.slice(from, last + 1) : [];
    const places = [...new Set(span.map(r => r.place))];
    const badHand = span.filter(r => r.hand && !(r.hand.every(Number.isFinite) && r.hand[2] - r.hand[0] <= width && r.hand[3] - r.hand[1] <= height));
    const handOff = span.filter(r => r.hand && r.out > 0);
    const run1 = span.filter(r => r.runs), runMs = run1.length ? run1[run1.length - 1].t - run1[0].t : 0;
    visits.push({ frames: span.length, moving: run1.length, runMs, places, words: span.length ? span[0].words : null, badHand: badHand.length, handOff: handOff.length, handFrames: span.filter(r => r.hand).length, bones: Math.max(0, ...span.map(r => r.bones)) });
  }
  report.visits = visits.map((v, i) => ({ i, frames: v.frames, moving: v.moving, runMs: v.runMs, places: v.places.length, handFrames: v.handFrames, bones: v.bones, badHand: v.badHand, handOff: v.handOff }));
  report.words = visits[0] && visits[0].words;
  for (const [i, v] of visits.entries()) {
    // (3 December 2026: since dbdad5c the click's movement lasts 2 CLICK_HALF_S, 0.36 s out and back, which is 8 frames
    // at this page's rate where the check asked for more than 10: it is now asked by time, within a frame or two)
    assert.ok(v.moving >= 4 && v.runMs >= 2 * CLICK_HALF_S * 1000 - 120, `visit ${i}: the movement ran (${v.moving} frames, ${v.runMs} ms)`);
    assert.ok(v.words && /Swing left arm in across the body/.test(v.words), `visit ${i}: the tip names the movement (${v.words})`);
    assert.equal(v.places.length, 1, `visit ${i}: the tip keeps its place while the pointer rests and the movement runs (${v.places.join(' ; ')})`);
    assert.equal(v.badHand, 0, `visit ${i}: the hand's box is finite and no larger than the picture`);
    assert.equal(v.handOff, 0, `visit ${i}: the hand's box holds your hand's bones as drawn`);
  }
  assert.ok(visits.some(v => v.handFrames > 0 && v.bones > 0), 'the hand\'s box was read');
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

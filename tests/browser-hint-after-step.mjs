// 17 December 2026 (DESIGN-DECISIONS section 243): in a window taller than wide the hint stands over the highest card
// of the lower part, and its place is read every 0.2 s (ns-app portraitHintSpot, PORTRAIT_HINT.everyMs). When an arrow
// key's step brings a taller information card, the card's top rises in the next frame or two, and the hint lay on the
// card's top lines for up to 11 frames (update 105, with a graphics card); when E brings the view back from behind, the
// hint lay on the card for up to 6 frames at the short level and, at 600x900 at the full level, on the colour key for
// up to 12. For PORTRAIT_HINT.fastMs after the card takes another subject or the view changes the hint's place is now
// read every frame, as after a change of reading level (section 242). At 600x900 and 640x960, a limb chosen: at the
// short level six arrow steps 1.2 s apart and E four times, then at the full level E eight times: the hint moves during
// the walk, and it lies on the information card or the colour key for at most 3 frames at a time. No page error.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; NS_TEST_ROOT
// for another tree).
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
server.listen(0, HOST); await once(server, 'listening');
const host = HOST + ':' + server.address().port; allowedHosts.add(host);
const browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args: ['--disable-background-networking', ...(process.env.NS_ANGLE ? ['--use-angle=' + process.env.NS_ANGLE] : [])] });
const rows = [], allErrs = [];
const STEPS = 6, VIEWS = 8, EVERY_MS = 1200;
for (const sz of ['600x900', '640x960']) {
  const [W, H] = sz.split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  await page.keyboard.press('3'); await page.waitForTimeout(1200);
  const read = await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead);
  // each frame: the hint's top, and how far the hint's box reaches into the information card's or the colour key's box
  // (px, 0 = clear)
  const watch = ms => page.evaluate(ms => { window.__f = []; const t0 = performance.now(); const tick = () => {
    const h = document.querySelector('.ns-shell-toast'), hr = h && h.getClientRects().length ? h.getBoundingClientRect() : null;
    const box = sel => { const e = document.querySelector(sel); return e && !e.hidden && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' ? e.getBoundingClientRect() : null; };
    const pr = box('.ns-infopanel'), kr = box('.ns-hud .ns-panel-legend');
    const into = r => { if (!hr || !r) return 0; const ix = Math.min(hr.right, r.right) - Math.max(hr.left, r.left), iy = Math.min(hr.bottom, r.bottom) - Math.max(hr.top, r.top); return ix > 0 && iy > 2 ? Math.round(iy) : 0; };
    window.__f.push([Math.round(performance.now() - t0), hr ? Math.round(hr.top) : null, Math.max(into(pr), into(kr)), pr ? Math.round(pr.top) : null]);
    if (performance.now() - t0 < ms) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, ms);
  // runs of frames in a row with the hint on the card or the key
  const runsOf = f => { const runs = []; let run = 0; for (const r of f) { if (r[2] > 0) run++; else { if (run) runs.push(run); run = 0; } } if (run) runs.push(run); return runs; };
  await watch(STEPS * EVERY_MS + 1000);
  for (let i = 0; i < STEPS; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(EVERY_MS); }
  await page.waitForTimeout(1200);
  const f = await page.evaluate(() => window.__f);
  const runs = runsOf(f);
  const hintTops = new Set(f.map(r => r[1]).filter(v => v != null)), cardTops = new Set(f.map(r => r[3]).filter(v => v != null));
  // E to the view from behind and back, twice at the short level, then four times at the full level
  await watch(4 * EVERY_MS + 1000);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('e'); await page.waitForTimeout(EVERY_MS); }
  await page.waitForTimeout(1200);
  const gs = await page.evaluate(() => window.__f);
  await page.keyboard.press('r'); await page.waitForTimeout(1500);
  const readFull = await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead);
  await watch(VIEWS * EVERY_MS + 1000);
  for (let i = 0; i < VIEWS; i++) { await page.keyboard.press('e'); await page.waitForTimeout(EVERY_MS); }
  await page.waitForTimeout(1200);
  const g = await page.evaluate(() => window.__f);
  const viewRuns = [...runsOf(gs), ...runsOf(g)];
  const row = { sz, read, frames: f.length, hintPlaces: hintTops.size, cardTops: cardTops.size, runs, longest: runs.length ? Math.max(...runs) : 0,
    readFull, viewFrames: gs.length + g.length, viewRuns, viewLongest: viewRuns.length ? Math.max(...viewRuns) : 0 };
  console.log(JSON.stringify(row), 'errors', errs.length);
  rows.push(row); allErrs.push(...errs);
  await ctx.close();
}
await browser.close(); server.close();
for (const r of rows) {
  assert.equal(r.read, 'read', `${r.sz}: the short reading level`);
  assert.ok(r.frames > 60, `${r.sz}: frames were read (${r.frames})`);
  assert.ok(r.cardTops >= 2 && r.hintPlaces >= 2, `${r.sz}: the walk brought cards of different heights and the hint moved (${r.cardTops} card tops, ${r.hintPlaces} hint places)`);
  assert.ok(r.longest <= 3, `${r.sz}: after a step the hint lies on the information card for at most 3 frames at a time (runs ${JSON.stringify(r.runs)})`);
  assert.equal(r.readFull, 'more', `${r.sz}: the full reading level`);
  assert.ok(r.viewFrames > 60, `${r.sz}: frames were read through the changes of view (${r.viewFrames})`);
  assert.ok(r.viewLongest <= 3, `${r.sz}: after E the hint lies on the colour key or the card for at most 3 frames at a time (runs ${JSON.stringify(r.viewRuns)})`);
}
assert.deepEqual(allErrs, []);

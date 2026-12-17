// 17 December 2026 (DESIGN-DECISIONS section 244): in a window taller than wide the hint's place is read every 0.2 s and,
// since sections 242 and 243, every frame for 0.4 s after the reading level, the information card's subject or the view
// changes. A look that moves the colour key is none of those: at 600x900 at the full level a sideways look of 200 px
// moved the key, and the hint lay on it for up to 9 frames (update 106, with a graphics card). The cards the hint follows
// are now watched (ns-app watchHintCards: their sizes, and their, the HUD's and the app root's attributes), and any
// change they report starts the fast reading. At 600x900, a limb chosen, at the full level: a sideways look and back,
// six times, 1.2 s apart; the colour key moves during the looks, and the hint lies on the colour key or the information
// card for at most 3 frames at a time. No page error.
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
const W = 600, H = 900, LOOKS = 12, EVERY_MS = 1200;
let row; const errs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  await page.keyboard.press('3'); await page.waitForTimeout(1200);
  await page.keyboard.press('r'); await page.waitForTimeout(1500);
  const read = await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead);
  // each frame: the colour key's top, and how far the hint's box reaches into the key's or the information card's box
  await page.evaluate(ms => { window.__f = []; const t0 = performance.now(); const tick = () => {
    const h = document.querySelector('.ns-shell-toast'), hr = h && h.getClientRects().length ? h.getBoundingClientRect() : null;
    const box = sel => { const e = document.querySelector(sel); return e && !e.hidden && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' ? e.getBoundingClientRect() : null; };
    const pr = box('.ns-infopanel'), kr = box('.ns-hud .ns-panel-legend');
    const into = r => { if (!hr || !r) return 0; const ix = Math.min(hr.right, r.right) - Math.max(hr.left, r.left), iy = Math.min(hr.bottom, r.bottom) - Math.max(hr.top, r.top); return ix > 0 && iy > 2 ? Math.round(iy) : 0; };
    window.__f.push([Math.round(performance.now() - t0), kr ? Math.round(kr.top) : null, Math.max(into(pr), into(kr)), hr ? Math.round(hr.top) : null]);
    if (performance.now() - t0 < ms) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, LOOKS * EVERY_MS + 1000);
  const x = Math.round(W / 2), y = Math.round(H * 0.4);
  for (let i = 0; i < LOOKS; i++) { const dx = i % 2 === 0 ? 200 : -200; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 14 }); await page.mouse.up(); await page.waitForTimeout(EVERY_MS); }
  await page.waitForTimeout(1200);
  const f = await page.evaluate(() => window.__f);
  const runs = []; let run = 0; for (const r of f) { if (r[2] > 0) run++; else { if (run) runs.push(run); run = 0; } } if (run) runs.push(run);
  const keyTops = new Set(f.map(r => r[1]).filter(v => v != null)), hintTops = new Set(f.map(r => r[3]).filter(v => v != null));
  row = { read, frames: f.length, keyTops: keyTops.size, hintPlaces: hintTops.size, runs, longest: runs.length ? Math.max(...runs) : 0 };
  await ctx.close();
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(row), 'errors', errs.length);
assert.equal(row.read, 'more', 'the full reading level');
assert.ok(row.frames > 120, `frames were read (${row.frames})`);
assert.ok(row.keyTops >= 2 && row.hintPlaces >= 2, `the looks moved the colour key and the hint followed (${row.keyTops} key tops, ${row.hintPlaces} hint places)`);
assert.ok(row.longest <= 3, `after a look the hint lies on the colour key or the card for at most 3 frames at a time (runs ${JSON.stringify(row.runs)})`);
assert.deepEqual(errs, []);

// 17 December 2026 (DESIGN-DECISIONS section 242): in a window taller than wide the hint's place is read every 0.2 s
// (ns-app portraitHintSpot, PORTRAIT_HINT.everyMs). After R the colour key and the cards take their new places in the next
// frame or two, and the hint lay on the key's last lines for 4 to 11 frames (up to about 0.2 s with a graphics card; with
// software drawing over a second). For PORTRAIT_HINT.fastMs after a change of reading level its place is now read every
// frame. At 960x1080, 800x1000 and 640x960, a limb chosen, then R: the hint's foot lies under the key's top for at most
// 3 frames, and at no frame after the first 0.4 s. No page error.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; NS_TEST_ROOT
// for another tree).
import assert from 'node:assert/strict';
// After R (the full level) in an upright desktop window: the hint's top and the key's top, every frame for 3 s.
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
for (const sz of ['960x1080', '800x1000', '640x960']) {
  const [W, H] = sz.split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  await page.keyboard.press(process.env.FIRST || '3'); await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__lag = []; const t0 = performance.now(); const tick = () => { const h = document.querySelector('.ns-shell-toast'), k = document.querySelector('.ns-hud .ns-panel-legend'); const hr = h && h.getClientRects().length ? h.getBoundingClientRect() : null, kr = k && k.getClientRects().length ? k.getBoundingClientRect() : null; window.__lag.push([Math.round(performance.now() - t0), hr ? Math.round(hr.bottom) : null, kr ? Math.round(kr.top) : null]); if (performance.now() - t0 < 3000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await page.keyboard.press('r'); await page.waitForTimeout(3200);
  const lag = await page.evaluate(() => window.__lag);
  // print the frames where the hint's foot or the key's top changes, and when the hint first lies on the key / last does
  const ch = lag.filter((r, i) => i === 0 || r[1] !== lag[i - 1][1] || r[2] !== lag[i - 1][2]);
  const over = lag.filter(r => r[1] != null && r[2] != null && r[1] > r[2] + 2);
  console.log(sz, 'frames', lag.length, 'changes', JSON.stringify(ch.slice(0, 14)), 'over', over.length ? `${over[0][0]}..${over[over.length - 1][0]} ms (${over.length} frames)` : 'none', 'errors', errs.length);
  rows.push({ sz, frames: lag.length, over: over.length, last: over.length ? over[over.length - 1][0] : null }); allErrs.push(...errs);
  await ctx.close();
}
await browser.close(); server.close();
for (const r of rows) {
  assert.ok(r.frames > 30, `${r.sz}: frames were read (${r.frames})`);
  assert.ok(r.over <= 3, `${r.sz}: after R the hint lies on the colour key for at most 3 frames (${r.over})`);
  assert.ok(r.last === null || r.last <= 400, `${r.sz}: and not after the first 0.4 s (last ${r.last} ms)`);
}
assert.deepEqual(allErrs, []);

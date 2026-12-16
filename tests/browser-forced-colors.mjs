// 17 December 2026 (DESIGN-DECISIONS section 239): with forced colours (a high-contrast theme) the browser paints
// backgrounds in the theme's colours, and the marks whose colour is their meaning went blank or black: the colour key's
// group chips, its scale and its two swatches, the dot on each area's name, and the finger on the pause page's trackpad
// (white on the plate, both painted the theme's background). quiet.css now keeps their own colours there
// (forced-color-adjust: none), and the finger takes the theme's text colour. At 1280x720, in a dark and a light theme:
// the area names' dots at the start, the key at the full reading level and the finger on the pause page are left as
// drawn, and the finger is the theme's text colour; without forced colours the finger is white as before. No page error.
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
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
const errors = [], rows = [];
try {
  for (const c of [{ name: 'forced, dark', forcedColors: 'active', colorScheme: 'dark' }, { name: 'forced, light', forcedColors: 'active', colorScheme: 'light' }, { name: 'not forced', forcedColors: 'none', colorScheme: 'dark' }]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, forcedColors: c.forcedColors, colorScheme: c.colorScheme });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${c.name}: ${e}`));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const rec = { name: c.name, forced: await page.evaluate(() => matchMedia('(forced-colors: active)').matches) };
    rec.dots = await page.evaluate(() => [...document.querySelectorAll('.ns-region-label.ns-chunk-label')].filter(e => e.offsetWidth > 0).map(e => getComputedStyle(e, '::before').forcedColorAdjust));
    await page.keyboard.press('3'); await page.waitForTimeout(800); await page.keyboard.press('r'); await page.waitForTimeout(1500);
    rec.key = await page.evaluate(() => [...document.querySelectorAll('.ns-hud .ns-legend-bar, .ns-hud .ns-legend-chip, .ns-hud .ns-legend-swatch')].filter(e => e.offsetWidth > 0).map(e => `${String(e.className).split(' ')[0]}:${getComputedStyle(e).forcedColorAdjust}`));
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    rec.finger = await page.evaluate(() => {
      const f = document.querySelector('.ns-menu-finger'); if (!f || !f.offsetWidth) return null;
      const probe = document.createElement('span'); probe.style.color = 'CanvasText'; document.body.appendChild(probe);
      const text = getComputedStyle(probe).color; probe.remove();
      const cs = getComputedStyle(f);
      return { adjust: cs.forcedColorAdjust, background: cs.backgroundColor, canvasText: text };
    });
    rows.push(rec);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const r of rows) console.log(JSON.stringify(r));
for (const r of rows) {
  assert.equal(r.forced, r.name !== 'not forced', `${r.name}: the forced colours as asked`);
  assert.ok(r.dots.length >= 4, `${r.name}: the area names show at the start (${r.dots.length})`);
  assert.ok(r.key.length >= 6, `${r.name}: the colour key's scale, chips and swatches show at the full level (${r.key.length})`);
  assert.ok(r.finger, `${r.name}: the pause page shows the trackpad's finger`);
  if (r.forced) {
    assert.ok(r.dots.every(v => v === 'none'), `${r.name}: each area name's dot keeps its colour (${JSON.stringify(r.dots)})`);
    assert.ok(r.key.every(v => v.endsWith(':none')), `${r.name}: the colour key's scale, chips and swatches keep their colours (${JSON.stringify(r.key)})`);
    assert.ok(r.finger.adjust === 'none' && r.finger.background === r.finger.canvasText, `${r.name}: the finger is drawn in the theme's text colour (${JSON.stringify(r.finger)})`);
  } else assert.equal(r.finger.background, 'rgb(255, 255, 255)', 'without forced colours the finger is white as before');
}
assert.deepEqual(errors, []);

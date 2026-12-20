// 20 December 2026 (DESIGN-DECISIONS section 252): on a phone held sideways at 568x320 with the touch set, at the full
// reading level while the tutorial runs, the floating "Try this" chip stood at the top right under View and Pause
// (44x29 and 70x29 px), which are drawn over it: the first step lost the end of its words. The chip kept off the status
// card and the colour key only. Now it also keeps off the touch buttons and the touch list of movements
// (GUIDE_KEEP_OFF); with no clear place the step's short words go into the status card, as before. Checked: at 568x320
// and 600x340, the full level, the tutorial's first step, after a look to the right and then to the left: the step's words are shown whole,
// in the chip or in the status card, and the chip, when drawn, meets no touch button; at 667x375 the chip floats at the
// top as before and meets no touch button either. No page error. On update 114 it fails at 568x320 (the chip under
// View and Pause).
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
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const STEP = 'Tap a coloured area on the brain';
const read = step => {
  const vis = e => e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05;
  const g = document.querySelector('.ns-hud .ns-guide-float');
  const chip = vis(g) ? g.getBoundingClientRect() : null;
  const meet = (a, r) => { const ox = Math.min(a.right, r.right) - Math.max(a.left, r.left), oy = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top); return ox > 0 && oy > 0; };
  const buttons = [...document.querySelectorAll('#ns-device-touch:not([hidden]) button')].filter(vis);
  // (where the step's words are drawn: the element holding them, which must be the top thing at its middle and corners)
  const holder = [...document.querySelectorAll('.ns-hud .ns-panel-info *, .ns-hud .ns-guide-float')].filter(vis).find(e => e.children.length === 0 && (e.textContent || '').includes(step))
    || [...document.querySelectorAll('.ns-hud .ns-panel-info, .ns-hud .ns-guide-float')].filter(vis).find(e => (e.textContent || '').includes(step));
  let whole = false;
  if (holder) { const r = holder.getBoundingClientRect(), i = 3; whole = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + i, r.top + i], [r.right - i, r.top + i], [r.left + i, r.bottom - i], [r.right - i, r.bottom - i]].every(([x, y]) => { const t = document.elementFromPoint(x, y); return t && (t === holder || holder.contains(t) || t.contains(holder)); }); }
  return { read: document.querySelector('#ns-app').dataset.nsRead, chip: chip ? [chip.left, chip.top, chip.right, chip.bottom].map(Math.round) : null,
    onButtons: chip ? buttons.filter(b => meet(chip, b.getBoundingClientRect())).map(b => (b.getAttribute('aria-label') || b.innerText).trim()) : [],
    shown: Boolean(holder), inChip: Boolean(holder && holder.closest('.ns-guide-float')), whole };
};
const rows = [], allErrs = [];
try {
  for (const [W, H] of [[568, 320], [600, 340], [667, 375]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: IPHONE });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const slide = async (x0, y0, dx, dy) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 2 }] }); for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx * i / 10, y: y0 + dy * i / 10, id: 2 }] }); await page.waitForTimeout(25); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const btn = name => page.evaluate(n => { const e = [...document.querySelectorAll('button, [role="button"], a')].find(x => ((x.getAttribute('aria-label') || x.innerText || '').trim().replace(/\s+/g, ' ')) === n && x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
    for (let k = 0; k < 3; k++) { if ((await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead)) === 'more') break; const info = await btn('Info'); assert.ok(info, `${W}x${H}: the touch set's Info button`); await tap(...info); await page.waitForTimeout(1000); }
    // (a look to the right, then to the left past the start: the slides of the probe that found it)
    await page.waitForTimeout(1500);
    await slide(W * 0.45, H * 0.5, -120, 0); await page.waitForTimeout(1500);
    await slide(W * 0.45, H * 0.5, 240, 0); await page.waitForTimeout(1500);
    const m = await page.evaluate(read, STEP);
    rows.push({ W, H, m }); allErrs.push(...errs);
    console.log(`${W}x${H}: ${JSON.stringify(m)}`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const { W, H, m } of rows) {
  const where = `${W}x${H}`;
  assert.equal(m.read, 'more', `${where}: the full reading level`);
  assert.ok(m.shown, `${where}: the tutorial's first step is shown`);
  assert.ok(m.whole, `${where}: and nothing lies on its words (${m.inChip ? 'in the chip' : 'in the status card'})`);
  assert.deepEqual(m.onButtons, [], `${where}: the chip meets no touch button`);
  if (W === 667) assert.ok(m.chip && m.inChip, `${where}: the chip floats at the top as before`);
}
assert.deepEqual(allErrs, []);
console.log('browser-guide-chip-touch: ok');

// 20 December 2026 (DESIGN-DECISIONS section 253): at the full reading level, in a window wider than tall, the touch
// screen's list of an area's movements starts under the limits line where the line runs into the column at the right
// edge (section 245). At 915x412 the line ends at x = 793, 2 px short of that column, and on a tablet held sideways at
// 1024x768 at x = 848: there the list started at the top and lay on the line's right end (11 px down it: the neck's
// four names 40x11 px, the hip's six 122x11 px), and at 915x412 the neck's list also came 6 px onto the touch buttons.
// Now an arrangement that, started at the top, still lies on the line is started under it. Checked at the full level
// with the touch set: at 915x412 taps on the neck (four names) and the right hip (six), at 1024x768 on the right hip:
// each list lies off the limits line, meets no touch button, stays inside the window, and every name is the top thing
// at its middle and near its four corners. No page error. On update 115 it fails (the lists on the line's end).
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
const { placeSpotsClear } = await import(pathToFileURL(resolve(root, 'tests/place-spots.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST); await once(server, 'listening');
const host = HOST + ':' + server.address().port; allowedHosts.add(host);
const browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args: ['--disable-background-networking', ...(process.env.NS_ANGLE ? ['--use-angle=' + process.env.NS_ANGLE] : [])] });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const read = () => {
  const vis = e => e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const c = document.querySelector('.ns-move-chooser');
  const out = { open: Boolean(vis(c)), read: document.querySelector('#ns-app').dataset.nsRead };
  if (!out.open) return out;
  const a = c.getBoundingClientRect();
  const meet = r => { const ox = Math.min(a.right, r.right) - Math.max(a.left, r.left), oy = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top); return ox > 0 && oy > 0 ? [Math.round(ox), Math.round(oy)] : null; };
  const line = document.querySelector('.ns-essential');
  const names = [...c.querySelectorAll('button')];
  const top = (b, x, y) => { const t = document.elementFromPoint(x, y); return t === b || b.contains(t); };
  return { ...out, region: c.dataset.region, names: names.length, list: [a.left, a.top, a.right, a.bottom].map(Math.round),
    line: vis(line) ? (r => [r.left, r.top, r.right, r.bottom].map(Math.round))(line.getBoundingClientRect()) : null, onLine: vis(line) ? meet(line.getBoundingClientRect()) : null,
    buttons: [...document.querySelectorAll('#ns-device-touch:not([hidden]) button')].filter(vis).filter(b => meet(b.getBoundingClientRect())).length,
    inside: a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight,
    covered: names.filter(b => { const r = b.getBoundingClientRect(), i = 3;
      return ![[r.left + r.width / 2, r.top + r.height / 2], [r.left + i, r.top + i], [r.right - i, r.top + i], [r.left + i, r.bottom - i], [r.right - i, r.bottom - i]].every(([x, y]) => top(b, x, y)); }).map(b => b.textContent.trim()) };
};
const CASES = [[915, 412, 'lh_neck', 4], [915, 412, 'lh_hip', 6], [1024, 768, 'lh_hip', 6]];
const rows = [], allErrs = [];
try {
  for (const [W, H, area, count] of CASES) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: IPHONE });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const btn = name => page.evaluate(n => { const e = [...document.querySelectorAll('button, [role="button"], a')].find(x => ((x.getAttribute('aria-label') || x.innerText || '').trim().replace(/\s+/g, ' ')) === n && x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
    const info = await btn('Info'); assert.ok(info, `${W}x${H}: the touch set's Info button`); await tap(...info); await page.waitForTimeout(1200);
    // (one area on each page; should a first tap only put something away, the area is tapped again)
    let m = null;
    for (let k = 0; k < 2; k++) {
      const spots = await placeSpotsClear(page, { drop: true });
      const c = (Object.entries(spots).find(([key]) => key.split('/')[0] === area) || [])[1];
      assert.ok(c, `${W}x${H}: ${area} has a place to tap`);
      await tap(...c); await page.waitForTimeout(1500);
      m = await page.evaluate(read);
      if (m.open && m.region === area) break;
    }
    rows.push({ W, H, area, count, m }); allErrs.push(...errs);
    console.log(`${W}x${H} ${area}: ${JSON.stringify(m)}`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const { W, H, area, count, m } of rows) {
  const where = `${W}x${H} ${area}`;
  assert.equal(m.read, 'more', `${where}: the full reading level`);
  assert.ok(m.open && m.region === area && m.names === count, `${where}: the tap lists its ${count} movements`);
  assert.ok(m.line, `${where}: the limits line is shown`);
  assert.equal(m.onLine, null, `${where}: the list lies off the limits line (${JSON.stringify(m.list)}, line ${JSON.stringify(m.line)})`);
  assert.equal(m.buttons, 0, `${where}: the list meets no touch button`);
  assert.ok(m.inside, `${where}: the list stays inside the window`);
  assert.deepEqual(m.covered, [], `${where}: every name is the top thing at its middle and near its corners`);
}
assert.deepEqual(allErrs, []);
console.log('browser-chooser-line-end: ok');

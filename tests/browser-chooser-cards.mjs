// 17 December 2026 (DESIGN-DECISIONS section 245): on a touch screen the area the aim is on lists its movements by name
// (ns-app TOUCH_CHOOSER, CHOOSER_FIT). The list kept off the touch buttons, the tutorial's card and the brain, but knew
// nothing of the limits line or the status card: at the full reading level it lay on the limits line (11 px of it on a
// phone held sideways, 26 px where the line takes two rows) and, on a tablet held upright, on the status card too
// (196x106 px of it; update 107). Now, in a window wider than tall the list starts under the limits line, and in a window
// taller than wide it stands under the status card where it then lies on no card. Checked at the full level, after a
// tap on the right hip (six names): phones held sideways (844x390 and 667x375) with the touch set, and 844x390 with the
// touch set switched off: the list lies off the limits line, meets no touch button, stays inside the window, and every
// name is the top thing at its own middle; a tablet held upright (768x1024): the list lies on no card (status card,
// colour key, information card) and off the limits line. At the short level on a phone held sideways the list starts
// where it did, 8 px from the top. No page error.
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
const rows = [], allErrs = [];
try {
  for (const [W, H, touchOn, level] of [[844, 390, true, 'more'], [667, 375, true, 'more'], [844, 390, false, 'more'], [768, 1024, true, 'more'], [844, 390, true, 'read']]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: IPHONE });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const btn = name => page.evaluate(n => { const e = [...document.querySelectorAll('button, [role="button"], a')].find(x => ((x.getAttribute('aria-label') || x.innerText || '').trim().replace(/\s+/g, ' ')) === n && x.getClientRects().length); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }, name);
    if (level === 'more') { const b = await btn('Info'); assert.ok(b, `${W}x${H}: the touch set's Info button is shown`); await tap(...b); await page.waitForTimeout(900); }
    if (!touchOn) { const b = await btn('Touch controls'); assert.ok(b, `${W}x${H}: the bottom line's "Touch controls" is shown`); await tap(...b); await page.waitForTimeout(900); }
    const st = await page.evaluate(() => ({ read: document.querySelector('#ns-app').dataset.nsRead, touchShown: Boolean(document.querySelector('#ns-device-touch:not([hidden])')) }));
    const spots = await placeSpotsClear(page, { drop: true });
    const c = spots['lh_hip/lh_hip_flex'] || (Object.entries(spots).find(([k]) => k.split('/')[0] === 'lh_hip') || [])[1];
    assert.ok(c, `${W}x${H}: the right hip has a place to tap`);
    await tap(...c); await page.waitForTimeout(1200);
    const list = await page.evaluate(() => { const vis = e => e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05; const c = document.querySelector('.ns-move-chooser'); if (!vis(c)) return null;
      const a = c.getBoundingClientRect(); const on = {}, shown = {};
      const meet = q => { const ox = Math.min(a.right, q.right) - Math.max(a.left, q.left), oy = Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top); return ox > 1 && oy > 1 ? `${Math.round(ox)}x${Math.round(oy)}` : null; };
      for (const [name, sel] of Object.entries({ card: '.ns-infopanel', limits: '.ns-hud .ns-essential, .ns-essential', status: '.ns-hud .ns-panel-info', key: '.ns-hud .ns-panel-legend' })) { const e = document.querySelector(sel); shown[name] = Boolean(vis(e)); on[name] = vis(e) ? meet(e.getBoundingClientRect()) : null; }
      const buttons = [...document.querySelectorAll('#ns-device-touch:not([hidden]) button')].filter(vis).map(b => meet(b.getBoundingClientRect())).filter(Boolean).length;
      const names = [...c.querySelectorAll('button')];
      const covered = names.filter(b => { const q = b.getBoundingClientRect(); const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !(top === b || b.contains(top)); }).length;
      return { region: c.dataset.region, names: names.length, box: [Math.round(a.left), Math.round(a.top), Math.round(a.right), Math.round(a.bottom)], cols: c.dataset.cols, rows: c.dataset.rows, on, shown, buttons, covered, inside: a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight }; });
    const row = { size: `${W}x${H}`, wide: W > H, touchOn, level, read: st.read, touchShown: st.touchShown, list };
    rows.push(row); allErrs.push(...errs);
    console.log(`${row.size} touch set ${touchOn ? 'on' : 'off'} level ${st.read}:`, JSON.stringify(list));
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const r of rows) {
  const where = `${r.size}, the touch set ${r.touchOn ? 'on' : 'off'}, level ${r.level}`, l = r.list;
  assert.equal(r.read, r.level, `${where}: the reading level`);
  assert.equal(r.touchShown, r.touchOn, `${where}: the touch set is ${r.touchOn ? 'shown' : 'switched off'}`);
  assert.ok(l && l.region === 'lh_hip' && l.names === 6, `${where}: a tap on the right hip lists its six movements (${l && l.region}, ${l && l.names})`);
  assert.equal(l.buttons, 0, `${where}: the list meets no touch button`);
  assert.ok(l.inside, `${where}: the list stays inside the window (${l.box.join(',')})`);
  assert.equal(l.covered, 0, `${where}: every name is the top thing at its own middle`);
  if (r.level === 'more') {
    assert.ok(l.shown.limits, `${where}: the limits line is shown at the full level`);
    assert.equal(l.on.limits, null, `${where}: the list lies off the limits line (${l.on.limits})`);
  } else assert.equal(l.box[1], 8, `${where}: at the short level the list starts where it did, 8 px from the top (${l.box[1]})`);
  if (!r.wide) {
    assert.ok(l.shown.status, `${where}: the status card is shown`);
    for (const k of ['status', 'key', 'card']) assert.equal(l.on[k], null, `${where}: the list lies off the ${k === 'card' ? 'information card' : k === 'key' ? 'colour key' : 'status card'} (${l.on[k]})`);
  }
}
assert.deepEqual(allErrs, []);

// 19 December 2026 (DESIGN-DECISIONS section 251): on a phone held sideways at 600 px or less, with the touch set, the
// look-around hint stands between the two groups of touch buttons. At the full reading level the touch screen's list of
// an area's movements starts under the limits line, and a list of six names (the right hip, the left shoulder) lay on
// all of the hint: 200x40 px at 568x320 and 600x340, the hint's words under the list; four names (the right wrist)
// 200x6 px at 568x320. There every arrangement on the right lies on the touch buttons and the one beside them on the
// hint, so the list stays and the hint is drawn with nothing while the list is open over it; it stays in the page for a
// screen reader. Where an arrangement lies clear of the hint, the list takes it. Checked: at 568x320 and 600x340, the
// full level, a tap on the right hip: the list is open, meets no touch button, every name is the top thing at its own
// middle, and the hint under it is drawn with nothing but keeps its words; once the list no longer stands over it (the
// touch set switched off) the hint is drawn again. At 640x360 the list lies clear of the hint and the hint is drawn. No page
// error. On update 113 it fails at 568x320 (the hint drawn under the list). 20 December 2026 (section 252): two
// columns of small names beside the touch buttons are tried too, and at 600x340, where the hint stands lower (from
// y = 184), they lie clear of it: there the list now takes them and the hint is drawn; at 568x320 no place is clear.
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
const read = () => {
  const vis = e => e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const c = document.querySelector('.ns-move-chooser'), h = document.querySelector('.ns-shell-toast');
  const open = Boolean(vis(c)), q = h && vis(h) ? h.getBoundingClientRect() : null;
  const out = { open, hint: q ? [q.left, q.top, q.right, q.bottom].map(Math.round) : null, hintOpacity: h ? Number(getComputedStyle(h).opacity) : null, hintWords: h ? (h.textContent || '').trim().length : 0, read: document.querySelector('#ns-app').dataset.nsRead };
  if (!open) return out;
  const a = c.getBoundingClientRect();
  const meet = r => { const ox = Math.min(a.right, r.right) - Math.max(a.left, r.left), oy = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top); return ox > 2 && oy > 2 ? [Math.round(ox), Math.round(oy)] : null; };
  const names = [...c.querySelectorAll('button')];
  return { ...out, region: c.dataset.region, names: names.length, list: [a.left, a.top, a.right, a.bottom].map(Math.round), onHint: q ? meet(q) : null,
    buttons: [...document.querySelectorAll('#ns-device-touch:not([hidden]) button')].filter(vis).filter(b => meet(b.getBoundingClientRect())).length,
    covered: names.filter(b => { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(t === b || b.contains(t)); }).length };
};
try {
  for (const [W, H] of [[568, 320], [600, 340], [640, 360]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: IPHONE });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const btn = name => page.evaluate(n => { const e = [...document.querySelectorAll('button, [role="button"], a')].find(x => ((x.getAttribute('aria-label') || x.innerText || '').trim().replace(/\s+/g, ' ')) === n && x.getClientRects().length); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }, name);
    const info = await btn('Info'); assert.ok(info, `${W}x${H}: the touch set's Info button is shown`); await tap(...info); await page.waitForTimeout(1200);
    const spots = await placeSpotsClear(page, { drop: true });
    const c = spots['lh_hip/lh_hip_flex'] || (Object.entries(spots).find(([k]) => k.split('/')[0] === 'lh_hip') || [])[1];
    assert.ok(c, `${W}x${H}: the right hip has a place to tap`);
    await tap(...c); await page.waitForTimeout(1500);
    const withList = await page.evaluate(read);
    // (and once the list no longer stands over it the hint is drawn again: the touch set switched off with "Touch
    // controls", which puts the hint back at the foot and the list beside nothing)
    let closed = null;
    const tc = await btn('Touch controls');
    if (tc) { await tap(...tc); await page.waitForTimeout(1500); closed = await page.evaluate(read); }
    rows.push({ W, H, withList, closed }); allErrs.push(...errs);
    console.log(`${W}x${H}: with the list ${JSON.stringify(withList)}; with the touch set off ${JSON.stringify(closed)}`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const { W, H, withList: m, closed } of rows) {
  const where = `${W}x${H}`;
  assert.equal(m.read, 'more', `${where}: the full reading level`);
  assert.ok(m.open && m.region === 'lh_hip' && m.names === 6, `${where}: a tap on the right hip lists its six movements`);
  assert.equal(m.buttons, 0, `${where}: the list meets no touch button`);
  assert.equal(m.covered, 0, `${where}: every name is the top thing at its own middle`);
  assert.ok(m.hint, `${where}: the hint is laid out`);
  assert.ok(m.hintWords > 10, `${where}: the hint keeps its words for a screen reader`);
  if (W <= 568) {
    assert.ok(m.onHint, `${where}: the list stands over the hint (there is no clear place: the case this is about)`);
    assert.ok(m.hintOpacity < 0.05, `${where}: the hint under the list is drawn with nothing (opacity ${m.hintOpacity})`);
  } else {
    assert.equal(m.onHint, null, `${where}: the list lies clear of the hint`);
    assert.ok(m.hintOpacity > 0.5, `${where}: the hint is drawn (opacity ${m.hintOpacity})`);
  }
  assert.ok(closed, `${where}: the touch set can be switched off`);
  assert.equal(closed.onHint, null, `${where}: with the touch set off the list no longer stands over the hint (${closed.onHint})`);
  assert.ok(closed.hintOpacity > 0.5, `${where}: and the hint is drawn again (opacity ${closed.hintOpacity})`);
}
assert.deepEqual(allErrs, []);
console.log('browser-chooser-hint: ok');

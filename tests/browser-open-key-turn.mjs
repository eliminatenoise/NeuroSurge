// 17 December 2026 (DESIGN-DECISIONS section 246): on a tablet held upright, the colour key's "Sources and rights"
// list, open, is as tall as the room between the status card and the information card leaves it (section 227: a
// height cap written on the list). The cap stayed when the tablet was turned sideways: the list then stood 60 px tall
// in a key with room for 45 % of the height (346 px at 1024x768), until it was closed and opened again upright. The cap
// is now taken off wherever the window is not the upright one.
// At two tablet sizes with the touch set, at the full reading level: the list opened upright, the tablet turned
// sideways, and turned back.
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
const errors = [], all = [];
const measure = () => {
  const shown = e => e && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
  const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  const key = document.querySelector('.ns-hud .ns-panel-legend'), list = key.querySelector('.ns-details-body');
  const status = document.querySelector('.ns-hud .ns-panel-info'), card = document.querySelector('.ns-infopanel');
  const hits = [];
  const on = (m, b) => { if (!shown(b)) return; const a = key.getBoundingClientRect(), q = b.getBoundingClientRect(); const w = Math.min(a.right, q.right) - Math.max(a.left, q.left), h = Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top); if (w > 2 && h > 2) hits.push(`the colour key on ${m} ${Math.round(w)}x${Math.round(h)}`); };
  if (shown(key)) { on('the status card', status); on('the information card', card); for (const b of document.querySelectorAll('#ns-device-touch:not([hidden]) button, .ns-limbs button')) on(b.innerText.trim(), b); }
  return { win: `${innerWidth}x${innerHeight}`, read: document.querySelector('#ns-app').dataset.nsRead, open: Boolean(key.querySelector('details[open]')), docked: key.getAttribute('data-ns-docked'), key: shown(key) ? box(key) : null,
    cap: list.style.maxHeight, sheet: (() => { const was = list.style.maxHeight; list.style.maxHeight = ''; const v = parseFloat(getComputedStyle(list).maxHeight); list.style.maxHeight = was; return v; })(),
    listH: list.offsetHeight, wordsH: list.scrollHeight, hits };
};
try {
  for (const [W, H] of [[768, 1024], [820, 1180]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    const tapAt = async (find, what) => {
      const b = await page.evaluate(find);
      assert.ok(b, `${W}x${H}: ${what} is there`);
      await page.touchscreen.tap(b[0], b[1]);
      await page.waitForTimeout(1500);
    };
    const info = () => { const e = [...document.querySelectorAll('#ns-device-touch button')].find(x => x.innerText.trim() === 'Info'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const sources = () => { const e = document.querySelector('.ns-hud .ns-panel-legend details > summary'); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.left + Math.min(40, r.width / 2), r.top + r.height / 2]; };
    await tapAt(info, 'the Info button');
    await tapAt(sources, '"Sources and rights"');
    all.push({ size: `${W}x${H}`, state: 'upright', ...(await page.evaluate(measure)) });
    await page.setViewportSize({ width: H, height: W });
    await page.waitForTimeout(2000);
    all.push({ size: `${W}x${H}`, state: 'sideways', ...(await page.evaluate(measure)) });
    await page.setViewportSize({ width: W, height: H });
    await page.waitForTimeout(2000);
    all.push({ size: `${W}x${H}`, state: 'upright again', ...(await page.evaluate(measure)) });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state} (${a.win}, ${a.read}, open ${a.open}, docked ${a.docked}): key ${JSON.stringify(a.key)} list ${a.listH} px of ${a.wordsH}, cap "${a.cap}", the style sheet's ${a.sheet} px, hits ${JSON.stringify(a.hits)}`);
for (const a of all) {
  assert.equal(a.read, 'more', `${a.size}, ${a.state}: the full reading level`);
  assert.equal(a.open, true, `${a.size}, ${a.state}: "Sources and rights" is open`);
  assert.ok(a.key, `${a.size}, ${a.state}: the colour key shows`);
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: the colour key lies on no card and on no button`);
  if (a.state === 'sideways') {
    assert.equal(a.cap, '', `${a.size}, sideways: the list has no cap of the upright window left`);
    assert.ok(Math.abs(a.listH - Math.min(a.wordsH, a.sheet)) <= 1, `${a.size}, sideways: the list is as tall as the style sheet gives it (${a.listH} px against ${Math.min(a.wordsH, a.sheet)})`);
    assert.ok(a.listH >= 200, `${a.size}, sideways: the list shows more than a line or two (${a.listH} px)`);
  } else {
    assert.match(a.cap, /^\d+(\.\d+)?px$/, `${a.size}, ${a.state}: the list has its cap`);
    assert.equal(a.docked, 'band', `${a.size}, ${a.state}: the colour key is docked`);
    assert.ok(a.listH >= 60, `${a.size}, ${a.state}: the list is at least 60 px tall (${a.listH})`);
  }
}
const up = s => all.find(a => a.size === s && a.state === 'upright'), again = s => all.find(a => a.size === s && a.state === 'upright again');
for (const s of ['768x1024', '820x1180']) assert.deepEqual(again(s).key, up(s).key, `${s}: turned back, the colour key stands where it did`);
assert.deepEqual(errors, []);
console.log('browser-open-key-turn: ok');

// 16 December 2026 (DESIGN-DECISIONS section 234): on a tablet held upright with the touch set, at the full reading
// level the colour key docks at the top of the bottom band and the information card stands under it. The key's dock
// reckoned the card's foot from the limb buttons' room (102 px), while the card, standing over the touch buttons, ends
// 206 px up: the key was not lifted and the card grew up over its lower part (768x1024: the key's last four lines under
// the card's heading and title, 74 px; 820x1180: "Sources and rights" under the card's top). ns-scene-three now docks
// the key for the card's own foot (cardReservePx), and quiet.css ends the card under a docked key.
// (Section 235: on a phone the key docked right, but the card was not capped under it: at 430x932 its top lay 10 px on
// the key's last line, "Sources and rights". The cap now holds on a phone too.)
// At five upright tablet sizes and five phone sizes, a limb chosen and the full reading level, then with the card's
// More detail open and with the key's "Sources and rights" open: the key and the card both show and lie on no part
// of each other, the card lies on no touch button, and the key on no touch button or limb button.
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
  const meet = (a, b) => [Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))];
  const card = document.querySelector('.ns-infopanel'), key = document.querySelector('.ns-hud .ns-panel-legend');
  const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  const hits = [];
  const on = (n, e, list) => { for (const [m, b] of list) { const [w, h] = meet(e.getBoundingClientRect(), b.getBoundingClientRect()); if (w > 0 && h > 0) hits.push(`${n} on ${m} ${Math.round(w)}x${Math.round(h)}`); } };
  const touch = [...document.querySelectorAll('#ns-device-touch:not([hidden]) button')].filter(shown).map(b => [b.innerText.trim(), b]);
  const limbs = [...document.querySelectorAll('.ns-limbs button')].filter(shown).map(b => [b.innerText.trim(), b]);
  if (shown(card) && shown(key)) on('the card', card, [['the colour key', key]]);
  if (shown(card)) on('the card', card, touch);
  if (shown(key)) on('the colour key', key, [...touch, ...limbs]);
  return { read: document.querySelector('#ns-app').dataset.nsRead, docked: key ? key.getAttribute('data-ns-docked') : null, card: shown(card) ? box(card) : null, key: shown(key) ? box(key) : null, buttons: touch.length, hits };
};
try {
  for (const [W, H] of [[768, 1024], [820, 1180], [810, 1080], [834, 1194], [744, 1133], [430, 932], [412, 915], [414, 896], [390, 844], [360, 640]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    const tap = async label => {
      const b = await page.evaluate(l => { const e = [...document.querySelectorAll('#ns-device-touch button, .ns-limbs button')].find(x => x.innerText.trim() === l); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, label);
      assert.ok(b, `${W}x${H}: the ${label} button is there`);
      await page.touchscreen.tap(b[0], b[1]);
      await page.waitForTimeout(1500);
    };
    await tap('Right leg');
    await tap('Info');
    all.push({ size: `${W}x${H}`, state: 'the full reading level', ...(await page.evaluate(measure)) });
    await page.evaluate(() => { const d = document.querySelector('.ns-infopanel-detail'); if (d && d.tagName === 'DETAILS') d.open = true; });
    await page.waitForTimeout(1200);
    all.push({ size: `${W}x${H}`, state: 'More detail open', ...(await page.evaluate(measure)) });
    await page.evaluate(() => { const d = document.querySelector('.ns-infopanel-detail'); if (d && d.tagName === 'DETAILS') d.open = false; const s = document.querySelector('.ns-hud .ns-panel-legend details'); if (s) s.open = true; });
    await page.waitForTimeout(1500);
    all.push({ size: `${W}x${H}`, state: 'Sources and rights open', ...(await page.evaluate(measure)) });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state} (${a.read}, ${a.docked}): card ${JSON.stringify(a.card)} key ${JSON.stringify(a.key)} hits ${JSON.stringify(a.hits)}`);
for (const a of all) {
  assert.ok(a.buttons >= 8, `${a.size}: the touch set shows`);
  assert.equal(a.read, 'more', `${a.size}: the full reading level`);
  assert.ok(a.card && a.card[3] - a.card[1] >= 36, `${a.size}, ${a.state}: the card shows`);
  assert.ok(a.key, `${a.size}, ${a.state}: the colour key shows`);
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: the card and the colour key lie on no part of each other, and neither on a button`);
}
assert.deepEqual(errors, []);

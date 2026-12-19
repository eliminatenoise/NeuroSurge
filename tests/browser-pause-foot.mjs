// 18 December 2026 (DESIGN-DECISIONS section 250): the Esc page and the page's foot line of links. In a window wider
// than tall the page's card ended 28 px over the foot, a one-row line's height (hunt H20, 21 November). Under about 680
// px wide the line takes two rows, its top 44 px over the foot, and its first row lay on the card's last 9 to 14 px: at
// 620x420 "Game editions", "Lightweight graphics", "Software drawing", "Touch controls" and "Notes and credits" across
// the card's last line of words. The card now ends over the line's top as measured (quiet.css, --ns-foot-line-top).
// At 620x420, 600x400, 640x480 and 568x320, paused with Esc: no link of the foot line lies on the card, and the card
// can still be scrolled to its end. At 683x384, 800x600 and 1280x720, where the line has one row, the card ends 28 px
// over the foot as before. On update 112 it fails at 620x420 (seven links on the card, 9 to 14 px).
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
  const shown = e => { if (!e || e.closest('[hidden]')) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false; const q = e.getBoundingClientRect(); return q.width > 1 && q.height > 1; };
  const card = document.querySelector('.ns-shell:not([hidden]) .ns-shell-card');
  if (!shown(card)) return { card: null };
  const q = card.getBoundingClientRect();
  // (a link that wraps is read line by line)
  const links = [...document.querySelectorAll('.preview-note > *')].filter(shown).flatMap(e => [...e.getClientRects()].map(r => [(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 20), r]));
  const on = links.map(([n, r]) => [n, Math.min(q.right, r.right) - Math.max(q.left, r.left), Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top)]).filter(x => x[1] > 2 && x[2] > 2).map(x => `"${x[0]}" ${Math.round(x[2])} px`);
  const tops = links.map(l => l[1].top).sort((a, b) => a - b);
  // (scrolled to its end, the card's last words stand inside it)
  card.scrollTop = card.scrollHeight;
  const last = [...card.querySelectorAll('*')].filter(e => shown(e) && e.children.length === 0 && (e.innerText || '').trim()).pop();
  const lr = last ? last.getBoundingClientRect() : null;
  const end = { scrolls: card.scrollHeight > card.clientHeight + 1, lastInside: lr ? lr.bottom <= q.bottom + 1 && lr.top >= q.top - 1 : false };
  card.scrollTop = 0;
  return { card: [q.left, q.top, q.right, q.bottom].map(Math.round), on, links: links.length, footRows: tops.reduce((n, t, i) => n + (i === 0 || t - tops[i - 1] > 10 ? 1 : 0), 0), footTop: Math.round(tops[0]), end };
};
try {
  for (const [W, H] of [[620, 420], [600, 400], [640, 480], [568, 320], [683, 384], [800, 600], [1280, 720]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => ['ready', 'playing'].includes(window.__nsQA?.inspect?.().shell.mode), null, { timeout: 120000 });
    await page.keyboard.press('Enter').catch(() => {});
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'paused', null, { timeout: 20000 });
    await page.waitForTimeout(900);
    all.push({ size: `${W}x${H}`, W, H, ...(await page.evaluate(measure)) });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} paused: the card ${JSON.stringify(a.card)}, the foot line in ${a.footRows} row(s) from ${a.footTop}; ${a.on && a.on.length ? 'on the card: ' + a.on.join(', ') : 'no link on the card'}; ${JSON.stringify(a.end)}`);
for (const a of all) {
  assert.ok(a.card && a.links >= 5, `${a.size}: the Esc page's card and the foot line show`);
  assert.deepEqual(a.on, [], `${a.size}: no link of the foot line lies on the Esc page's card`);
  assert.ok(a.end.scrolls && a.end.lastInside, `${a.size}: the card scrolls to its last words (${JSON.stringify(a.end)})`);
  if (a.footRows === 1) assert.equal(a.H - a.card[3], 28, `${a.size}: with a one-row line the card ends 28 px over the foot`);
  else assert.ok(a.card[3] <= a.footTop, `${a.size}: the card ends over the line's first row (${a.card[3]} <= ${a.footTop})`);
}
// (the sizes this is about have a two-row line; the others one row)
assert.deepEqual(all.map(a => a.footRows), [2, 2, 2, 2, 1, 1, 1]);
assert.deepEqual(errors, []);
console.log('browser-pause-foot: ok');

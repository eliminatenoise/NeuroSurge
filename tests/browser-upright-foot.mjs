// 17 December 2026 (DESIGN-DECISIONS section 238): in a desktop window taller than wide and under about 690 px wide the
// page's bottom line of links takes two rows (with the cards off also at 720x960), and the limb buttons' row, 34 px over
// the foot, lay on its first row: at 600x900 3 to 8 px of six links at every reading level, at 400x800 7 to 12 px. The
// app now writes the line's measured top (ns-app footLineTop, --ns-foot-line-top) and, without the touch set, the row
// stands 4 px over it (quiet.css), the room kept for it over the foot growing as much. At 400x800, 600x900, 640x960 and
// 720x960, a limb chosen, at the short level, the full level and with the cards off: no link of the bottom line lies
// under the row, and at the full level the colour key and the information card lie on neither each other nor the row.
// At 960x1080, where the line has one row, the row keeps its place, 34 px over the foot; and on a phone held upright
// with the touch set it keeps its own, 58 px over the foot.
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
  const shown = e => e && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
  const meet = (a, b) => [Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))];
  const bar = document.querySelector('.ns-limbs'), hits = [];
  if (shown(bar)) {
    const b = bar.getBoundingClientRect();
    for (const l of document.querySelectorAll('.preview-note > a, .preview-note > button, .preview-note > span')) {
      if (!shown(l)) continue;
      for (const r of l.getClientRects()) { const [w, h] = meet(r, b); if (w > 0 && h > 0) hits.push(`${l.textContent.trim().slice(0, 18)} under the limb buttons ${Math.round(w)}x${Math.round(h)}`); }
    }
  }
  const key = document.querySelector('.ns-hud .ns-panel-legend'), card = document.querySelector('.ns-infopanel');
  const pairs = [['the colour key', key, 'the information card', card], ['the colour key', key, 'the limb buttons', bar], ['the information card', card, 'the limb buttons', bar]];
  for (const [na, a, nb, b] of pairs) if (shown(a) && shown(b)) { const [w, h] = meet(a.getBoundingClientRect(), b.getBoundingClientRect()); if (w > 1 && h > 1) hits.push(`${na} on ${nb} ${Math.round(w)}x${Math.round(h)}`); }
  const fromFoot = shown(bar) ? Math.round(innerHeight - bar.getBoundingClientRect().bottom) : null;
  return { read: document.querySelector('#ns-app').dataset.nsRead, fromFoot, keyShown: shown(key), cardShown: shown(card), hits };
};
try {
  for (const c of [{ W: 400, H: 800 }, { W: 600, H: 900 }, { W: 640, H: 960 }, { W: 720, H: 960 }, { W: 960, H: 1080, keep: 34 }, { W: 390, H: 844, phone: true, keep: 58 }]) {
    const ctx = await browser.newContext({ viewport: { width: c.W, height: c.H }, ...(c.phone ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    const size = `${c.W}x${c.H}`;
    if (c.phone) {
      all.push({ size, state: 'the start, the touch set showing', keep: c.keep, ...(await page.evaluate(measure)) });
      await ctx.close();
      continue;
    }
    await page.keyboard.press('3'); await page.waitForTimeout(1200);
    all.push({ size, state: 'a limb chosen, the short level', keep: c.keep, ...(await page.evaluate(measure)) });
    await page.keyboard.press('r'); await page.waitForTimeout(1500);
    all.push({ size, state: 'the full level', keep: c.keep, ...(await page.evaluate(measure)) });
    await page.keyboard.press('r'); await page.waitForTimeout(1500);
    all.push({ size, state: 'the cards off', keep: c.keep, ...(await page.evaluate(measure)) });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state} (${a.read}): row ${a.fromFoot} px over the foot; key ${a.keyShown}, card ${a.cardShown}; hits ${JSON.stringify(a.hits)}`);
for (const a of all) {
  assert.ok(Number.isFinite(a.fromFoot), `${a.size}, ${a.state}: the limb buttons show`);
  if (/full level/.test(a.state)) assert.ok(a.read === 'more' && a.keyShown && a.cardShown, `${a.size}: the full level shows the colour key and the information card`);
  if (/cards off/.test(a.state)) assert.equal(a.read, 'off', `${a.size}: the cards are off`);
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: no link of the bottom line lies under the limb buttons, and the colour key, the information card and the limb buttons lie on none of each other`);
  if (a.keep) assert.equal(a.fromFoot, a.keep, `${a.size}, ${a.state}: the limb buttons keep their place, ${a.keep} px over the foot`);
}
assert.deepEqual(errors, []);

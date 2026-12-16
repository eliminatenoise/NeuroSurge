// 16 December 2026 (DESIGN-DECISIONS section 236): in a desktop window wider than tall and up to about 836 px wide (800x600,
// and a laptop's window at twice the zoom: 683x384, 720x450, 640x360), the page's bottom line of links reaches the
// column of the information card in the bottom right corner, and at the full reading level the card's foot lay on the
// line's end: its words on "Notes and credits" and "Command box" (683x384: 86x11 px; 640x360: 114x25 px). Under about
// 680 px wide the line takes two rows, and the status card in the bottom left corner reached its first row too
// (640x360: 11 px). The card now stands a few px above the line where the line reaches its column (ns-app
// cardOverFoot), and the corner stack takes the line as a keep-out where it stands higher than its allowance
// (ns-scene-three footRowsPx). At five such sizes and at 1280x720 (where nothing meets), a limb chosen, at the short
// reading level with an area looked at (its card is drawn only then), at the full level and in the view from behind: no
// link of the bottom line lies on the information card or the status card. And the limb buttons' row lies on neither
// card (up to 710 px wide each button takes two lines; at 683x384 the one-line row touched both cards).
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
  const cards = [['the information card', document.querySelector('.ns-infopanel')], ['the status card', document.querySelector('.ns-hud .ns-panel-info')]].filter(([, e]) => shown(e));
  const hits = [];
  for (const l of document.querySelectorAll('.preview-note > a, .preview-note > button, .preview-note > span')) {
    if (!shown(l)) continue;
    for (const r of l.getClientRects()) for (const [n, e] of cards) { const [w, h] = meet(r, e.getBoundingClientRect()); if (w > 0 && h > 0) hits.push(`${l.textContent.trim().slice(0, 18)} under ${n} ${Math.round(w)}x${Math.round(h)}`); }
  }
  // and the limb buttons' row off both corner cards (at 683x384 it touched both, 1 px each)
  const bar = document.querySelector('.ns-limbs');
  if (shown(bar)) for (const [n, e] of cards) { const [w, h] = meet(bar.getBoundingClientRect(), e.getBoundingClientRect()); if (w > 0 && h > 0) hits.push(`the limb buttons on ${n} ${Math.round(w)}x${Math.round(h)}`); }
  const box = e => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); };
  return { read: document.querySelector('#ns-app').dataset.nsRead, card: cards.find(c => c[0] === 'the information card') ? box(document.querySelector('.ns-infopanel')) : null, foot: box(document.querySelector('.preview-note')), hits };
};
try {
  for (const [W, H] of [[683, 384], [640, 360], [720, 450], [768, 432], [800, 600], [1280, 720]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    await page.keyboard.press('3'); await page.waitForTimeout(1200);
    // the short level's card, drawn once an area is looked at (the arrow key walks to the next area)
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(2000);
    all.push({ size: `${W}x${H}`, state: 'the short reading level, an area looked at', ...(await page.evaluate(measure)) });
    await page.keyboard.press('r'); await page.waitForTimeout(2000);
    all.push({ size: `${W}x${H}`, state: 'the full reading level', ...(await page.evaluate(measure)) });
    await page.keyboard.press('e');
    await page.waitForFunction(() => window.__nsQA.inspect().camera.pose.thirdPerson === true, null, { timeout: 20000 });
    await page.waitForTimeout(2000);
    all.push({ size: `${W}x${H}`, state: 'the view from behind', ...(await page.evaluate(measure)) });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state} (${a.read}): card ${JSON.stringify(a.card)} foot ${JSON.stringify(a.foot)} hits ${JSON.stringify(a.hits)}`);
for (const a of all) {
  assert.equal(a.read, /short/.test(a.state) ? 'read' : 'more', `${a.size}: the ${/short/.test(a.state) ? 'short' : 'full'} reading level`);
  assert.ok(a.card, `${a.size}, ${a.state}: the information card shows`);
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: no link of the bottom line lies under the information card or the status card, and the limb buttons lie on neither`);
}
assert.deepEqual(errors, []);

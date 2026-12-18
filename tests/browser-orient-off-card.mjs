// 17 December 2026 (DESIGN-DECISIONS section 248): the orientation labels ("Brain's left half", "Front (anterior)" ...)
// keep off the status card, the colour key, the hint, the limb buttons and the touch buttons as drawn, but of the
// information card they knew only its planned box. At the full reading level with "More detail" open the card stands
// taller than that: at 1024x768 in the view from behind, with the left leg's areas walked, "Brain's left half" ran
// 25x18 px under the card's edge, its last letters cut, in 3 of the walk's 28 states. The card as drawn is now among
// the boxes those labels keep off (ns-scene-three hands it over, ns-app passes it on).
// At 1024x768: the view from behind, the full level, the left leg chosen, its areas walked there and back; in every
// state no orientation label lies on the information card, and the labels still show.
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
  const card = document.querySelector('.ns-infopanel'), c = shown(card) ? card.getBoundingClientRect() : null;
  const labels = [...document.querySelectorAll('.ns-hud .ns-orient')].filter(shown).map(e => [(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 24), e.getBoundingClientRect()]);
  const hits = [];
  // (more than 2 px both ways: boxes that only touch are not on each other)
  if (c) for (const [n, a] of labels) { const w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (w > 2 && h > 2) hits.push(`"${n}" on the information card ${Math.round(w)}x${Math.round(h)}`); }
  const s = window.__nsQA.inspect();
  return { read: document.querySelector('#ns-app').dataset.nsRead, outside: s.camera.pose.thirdPerson === true, labels: labels.length, card: c ? [c.left, c.top, c.right, c.bottom].map(Math.round) : null, title: (document.querySelector('.ns-infopanel-title')?.innerText || '').trim().slice(0, 24), hits };
};
try {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => ['ready', 'playing'].includes(window.__nsQA?.inspect?.().shell.mode), null, { timeout: 120000 });
  await page.keyboard.press('Enter').catch(() => {});
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  await page.keyboard.press('e');
  await page.waitForFunction(() => { const p = window.__nsQA.inspect().camera.pose; return !p.moving && p.thirdPerson; }, null, { timeout: 20000, polling: 60 });
  for (let i = 0; i < 3 && (await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead)) !== 'more'; i++) { await page.keyboard.press('r'); await page.waitForTimeout(900); }
  await page.keyboard.press('2'); await page.waitForTimeout(800);
  for (const key of [...Array(14).fill('ArrowRight'), ...Array(14).fill('ArrowLeft')]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(700);
    all.push({ key, ...(await page.evaluate(measure)) });
  }
  await ctx.close();
} finally { await browser.close(); server.close(); }
for (const [i, a] of all.entries()) console.log(`${String(i + 1).padStart(2)} ${a.key} (${a.read}, ${a.outside ? 'from behind' : 'eye view'}) "${a.title}": card ${JSON.stringify(a.card)}, ${a.labels} orientation labels; ${a.hits.length ? a.hits.join('; ') : 'none on the card'}`);
assert.equal(all.length, 28);
for (const [i, a] of all.entries()) {
  assert.equal(a.read, 'more', `state ${i + 1}: the full reading level`);
  assert.equal(a.outside, true, `state ${i + 1}: the view from behind`);
  assert.ok(a.card, `state ${i + 1}: the information card shows`);
  assert.deepEqual(a.hits, [], `state ${i + 1} (${a.key}, "${a.title}"): no orientation label lies on the information card`);
}
// (the card of the walk stands taller than its planned box, 48 % of the height: the states this check is about)
assert.ok(all.some(a => a.card[3] - a.card[1] > 0.5 * 768), `the card stands taller than half the window in some state (${Math.max(...all.map(a => a.card[3] - a.card[1]))} px)`);
// (the repair does not pass by hiding the labels: two or more show in most states)
assert.ok(all.filter(a => a.labels >= 2).length >= 20, `orientation labels still show (${all.map(a => a.labels).join(' ')})`);
assert.deepEqual(errors, []);
console.log('browser-orient-off-card: ok');

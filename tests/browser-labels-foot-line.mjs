// 17 December 2026 (DESIGN-DECISIONS section 247): the area labels on the picture keep off the cards, the limb
// buttons, the hint and the touch buttons (readHudRectsNow in ns-scene-three), but they did not know the page's foot
// line of links ("Simulated activity", "Game editions", ... "Notes and credits"). With the look on the brain, which
// then fills the picture, the labels of the areas low in the picture were placed on the line: at 800x600 "Face and
// neck" lay on "Simulated activity" and "Game editions" (86x12 and 24x12 px), at 640x480 "Right arm" on "Notes and
// credits" (93x25 px). The line's words are now boxes the labels keep off, like the limb buttons.
// At 800x600 and 640x480, keyboard and mouse: the look is brought onto the brain by a walk of the areas in the view
// from behind (E, Right, Right, E), then a limb is chosen and the areas are walked; in every state no label lies on
// a word of the foot line, and through the left arm's walk the labels still show (the repair does not pass by hiding
// them all). On update 109 it fails at 800x600 ("Face and neck" on the line's first two words) and, run on, at 640x480
// ("Right arm" on "Command box" and "Notes and credits").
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
  const words = [...document.querySelectorAll('.preview-note > *')].filter(shown).map(e => [(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 20), e.getBoundingClientRect()]);
  const labels = [...document.querySelectorAll('.ns-region-label, .ns-orient')].filter(shown).map(e => [(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 20), e.getBoundingClientRect()]);
  const hits = [];
  // (more than 2 px both ways: boxes that only touch are not on each other)
  for (const [n, a] of labels) for (const [m, b] of words) { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 2 && h > 2) hits.push(`"${n}" on "${m}" ${Math.round(w)}x${Math.round(h)}`); }
  const s = window.__nsQA.inspect();
  return { labels: labels.length, words: words.length, look: [s.controls.yaw, s.controls.pitch].map(v => Number(Number(v).toFixed(2))), hits };
};
try {
  for (const [W, H] of [[800, 600], [640, 480]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => ['ready', 'playing'].includes(window.__nsQA?.inspect?.().shell.mode), null, { timeout: 120000 });
    await page.keyboard.press('Enter').catch(() => {});
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    const press = async (key, state) => {
      await page.keyboard.press(key);
      await page.waitForTimeout(1200);
      if (state) all.push({ size: `${W}x${H}`, state, ...(await page.evaluate(measure)) });
    };
    // (the look onto the brain: two steps of the walk in the view from behind, and back to the eye view)
    for (const k of ['e', 'ArrowRight', 'ArrowRight', 'e']) await press(k, null);
    all.push({ size: `${W}x${H}`, state: 'the look on the brain', ...(await page.evaluate(measure)) });
    for (const limb of ['1', '3']) {
      await press(limb, `limb ${limb}`);
      for (const k of ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await press(k, `limb ${limb}, ${k}`);
    }
    // (and at the full reading level, where the cards take room from the labels)
    await press('r', 'the full level');
    for (const k of ['ArrowLeft', 'ArrowRight']) await press(k, `the full level, ${k}`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state}: look ${JSON.stringify(a.look)}, ${a.labels} labels, ${a.words} words of the foot line; ${a.hits.length ? a.hits.join('; ') : 'no label on the line'}`);
for (const a of all) {
  assert.ok(a.words >= 5, `${a.size}, ${a.state}: the foot line's words show (${a.words})`);
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: no label lies on a word of the foot line`);
}
for (const size of ['800x600', '640x480']) {
  const mine = all.filter(a => a.size === size), walk1 = mine.filter(a => /^limb 1, /.test(a.state));
  // (the repair does not pass by hiding the labels: through the left arm's walk two or more show in every state; on
  // update 109 the same states show the same labels and, at 800x600, the two on the line besides)
  assert.equal(walk1.length, 5);
  for (const a of walk1) assert.ok(a.labels >= 2, `${size}, ${a.state}: labels still show (${a.labels})`);
  // (the walk brings the look up onto the brain, which then fills the picture: the states this check is about)
  assert.ok(mine.some(a => a.look[1] > 0.5), `${size}: the walk turns the look up at the brain (${mine.map(a => a.look[1]).join(' ')})`);
}
assert.deepEqual(errors, []);
console.log('browser-labels-foot-line: ok');

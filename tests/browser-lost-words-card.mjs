// 20 December 2026 (DESIGN-DECISIONS section 254): the words of a lost view ("You have turned away from the brain"),
// said at every reading level (section 213), stand where the tip's rules put them. At the full level on a phone held
// sideways no place round the middle is clear, and they stood on the status card (187x81 px at 667x375, 176x98 at
// 568x320, 124x76 at 844x390), whose words showed through the tip's 0.94 background. Now, while it says them, the tip is
// a card of its own (data-ns-lost) with an opaque background, drawn whole over what it stands on: the picture is empty
// then. Checked: at 667x375 and 568x320 at the full level, and on a desktop window at 1280x720 at the start level, the
// look turned up until the words show: the tip is marked and its background is opaque (the quiet layer, z-index 6, is
// drawn over the cards); the look turned back: the words go and the tip is no longer marked; and the tip of an area at
// the start level, read before, is not marked and keeps its see-through background. No page error. On update 116 it
// fails (not marked; the background 0.94 through which the status card's words showed).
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
const browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args: ['--disable-background-networking', ...(process.env.NS_ANGLE ? ['--use-angle=' + process.env.NS_ANGLE] : [])] });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const read = () => {
  const t = document.querySelector('.ns-tip');
  const shown = Boolean(t && !t.hidden && t.getClientRects().length);
  const words = shown ? t.innerText.replace(/\s+/g, ' ').trim() : '';
  const bg = shown ? getComputedStyle(t).backgroundColor : '';
  const alpha = (m => m ? (m[4] === undefined ? 1 : Number(m[4])) : NaN)(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?\s*\)/.exec(bg));
  const parts = shown ? [...t.querySelectorAll('.ns-tip-title, .ns-tip-hint')].filter(e => e.getClientRects().length && (e.textContent || '').trim()).length : 0;
  return { read: document.querySelector('#ns-app').dataset.nsRead, shown, lost: /turned away from the brain/.test(words), marked: Boolean(t && t.hasAttribute('data-ns-lost')), alpha, parts, words: words.slice(0, 30) };
};
const rows = [], allErrs = [];
try {
  for (const [kind, W, H, level] of [['phone', 667, 375, 'more'], ['phone', 568, 320, 'more'], ['desk', 1280, 720, 'start']]) {
    const touch = kind === 'phone';
    const ctx = await browser.newContext(touch ? { viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: IPHONE } : { viewport: { width: W, height: H } });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.mouse.move(W / 2, H / 2); await page.waitForTimeout(2500);
    if (level === 'more') {
      const cdp = await ctx.newCDPSession(page);
      for (let k = 0; k < 3 && (await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead)) !== 'more'; k++) {
        const p = await page.evaluate(() => { const e = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || x.innerText || '').trim() === 'Info' && x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        assert.ok(p, `${W}x${H}: the touch set's Info button`);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p[0], y: p[1], id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(900);
      }
    }
    // (the tip before: at the start level the area under the aim)
    const before = await page.evaluate(read);
    // (the look turned up until the picture is empty, as browser-keyboard-only does)
    let m = await page.evaluate(read), ups = 0;
    for (; ups < 45 && !m.lost; ups++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(160); m = await page.evaluate(read); }
    await page.waitForTimeout(800); m = await page.evaluate(read);
    // (turned back down, and at the start level an area under the aim)
    let back = m, downs = 0;
    for (; downs < 50 && back.lost; downs++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250); back = await page.evaluate(read); }
    await page.waitForTimeout(1500); back = await page.evaluate(read);
    rows.push({ W, H, level, before, m, back }); allErrs.push(...errs);
    console.log(`${W}x${H} ${level}: before ${JSON.stringify(before)}; lost ${JSON.stringify(m)}; back ${JSON.stringify(back)}`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const { W, H, level, before, m, back } of rows) {
  const where = `${W}x${H} (${level} level)`;
  if (level === 'more') assert.equal(m.read, 'more', `${where}: the full reading level`);
  assert.ok(m.shown && m.lost, `${where}: the words of a lost view are shown`);
  assert.ok(m.marked, `${where}: the tip is marked as the lost view's card`);
  assert.equal(m.alpha, 1, `${where}: its background is opaque`);
  assert.ok(m.parts >= 2, `${where}: its title and its words`);
  assert.ok(!back.lost, `${where}: turned back, the words go`);
  assert.ok(!back.marked, `${where}: and the tip is no longer marked`);
  if (before.shown) assert.ok(!before.marked && before.alpha < 1, `${where}: a tip of an area is not marked and keeps its see-through background (${before.alpha})`);
}
assert.ok(rows.some(r => r.before.shown && !r.before.lost), 'at the start level the tip of an area was read');
assert.deepEqual(allErrs, []);
console.log('browser-lost-words-card: ok');

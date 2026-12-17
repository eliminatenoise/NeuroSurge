// 17 December 2026 (DESIGN-DECISIONS section 244): the pause page of the touch set draws its Move picture with words
// (Out, Left, In, Right) in key caps made for one letter, 40 px wide (36 px on a small phone), and "Right", 43 px wide,
// stood 1.7 px (3.7 px) out of its cap on each side (update 106). A word's cap is now 52 px wide with 15 px letters
// (quiet.css, .ns-menu-key-word; ns-app buildShellMenu). On phones of 360x640, 390x844 and 320x568 and one held sideways
// (844x390), with the touch set, paused: every key cap of the page's pictures holds its text inside its box with at
// least 2 px to spare on each side and stays inside its group's card, and the four caps of the Move picture are equally
// wide. On a desktop (1280x720, keyboard) the letter caps W, A, S, D keep their own width. No page error.
// Section 246: every row of key caps stands in the middle of its group's card (as much room at its left as at its
// right, within 1 px); the touch menu's row of View, Info and Pause stood 9 px right of the middle (update 108).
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
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const rows = [], allErrs = [];
try {
  for (const [name, W, H, phone] of [['phone 360x640', 360, 640, true], ['phone 390x844', 390, 844, true], ['phone 320x568', 320, 568, true], ['phone 844x390', 844, 390, true], ['desktop 1280x720', 1280, 720, false]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA } : {}) });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    if (phone) { const b = await page.evaluate(() => { const e = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || x.innerText).trim() === 'Pause' && x.getClientRects().length); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); assert.ok(b, `${name}: the touch set's Pause button is shown`); await page.touchscreen.tap(b[0], b[1]); }
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused', null, { timeout: 10000 });
    await page.waitForTimeout(600);
    const caps = await page.evaluate(() => [...document.querySelectorAll('.ns-shell-card kbd.ns-menu-key')].filter(e => e.getClientRects().length).map(e => {
      const q = e.getBoundingClientRect(), cs = getComputedStyle(e); const rg = document.createRange(); rg.selectNodeContents(e); const t = rg.getBoundingClientRect();
      const inL = q.left + parseFloat(cs.borderLeftWidth), inR = q.right - parseFloat(cs.borderRightWidth);
      const card = e.closest('.ns-menu-group') || e.closest('.ns-menu-pic').parentElement; const cq = card.getBoundingClientRect();
      return { text: e.textContent.trim(), w: Math.round(q.width * 10) / 10, spare: Math.round(Math.min(t.left - inL, inR - t.right) * 10) / 10, word: e.classList.contains('ns-menu-key-word'), rowPast: Math.round(Math.max(cq.left - q.left, q.right - cq.right) * 10) / 10 }; }));
    // (section 246) each row of key caps against its group's card: the free room left and right of the row
    const keyRows = await page.evaluate(() => [...document.querySelectorAll('.ns-shell-card .ns-menu-keyrow')].filter(r => r.getClientRects().length).map(r => { const keys = [...r.querySelectorAll('kbd.ns-menu-key')].filter(k => k.getClientRects().length); if (!keys.length) return null; const g = (r.closest('.ns-menu-group') || r.parentElement).getBoundingClientRect(); const a = keys[0].getBoundingClientRect(), b = keys[keys.length - 1].getBoundingClientRect(); return { keys: keys.map(k => k.textContent.trim()).join(' '), left: Math.round((a.left - g.left) * 10) / 10, right: Math.round((g.right - b.right) * 10) / 10 }; }).filter(Boolean));
    rows.push({ name, phone, caps, keyRows }); allErrs.push(...errs);
    console.log(name, 'rows', JSON.stringify(keyRows.map(k => `${k.keys}: ${k.left}/${k.right}`)));
    console.log(name, JSON.stringify(caps.map(c => `${c.text}:${c.w}w spare ${c.spare}${c.word ? ' word' : ''}${c.rowPast > 0 ? ' PAST THE CARD ' + c.rowPast : ''}`)));
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const r of rows) {
  assert.ok(r.caps.length >= 4, `${r.name}: the pause page shows its key caps (${r.caps.length})`);
  for (const c of r.caps) {
    assert.ok(c.spare >= 2, `${r.name}: the cap "${c.text}" holds its text with 2 px to spare on each side (${c.spare} px)`);
    assert.ok(c.rowPast <= 0, `${r.name}: the cap "${c.text}" stays inside its group's card (${c.rowPast} px past)`);
  }
  assert.ok(r.keyRows.length >= 2, `${r.name}: the page's pictures hold rows of key caps (${r.keyRows.length})`);
  for (const k of r.keyRows) assert.ok(Math.abs(k.left - k.right) <= 1, `${r.name}: the row "${k.keys}" stands in the middle of its card (${k.left} px free at the left, ${k.right} px at the right)`);
  if (r.phone) {
    const move = ['Out', 'Left', 'In', 'Right'].map(t => r.caps.find(c => c.text === t));
    assert.ok(move.every(Boolean), `${r.name}: the Move picture names Out, Left, In and Right`);
    assert.ok(move.every(c => c.w === move[0].w), `${r.name}: its four caps are equally wide (${move.map(c => c.w).join(', ')})`);
  } else {
    const letters = ['W', 'A', 'S', 'D'].map(t => r.caps.find(c => c.text === t));
    assert.ok(letters.every(Boolean), `${r.name}: the Move picture shows W, A, S and D`);
    assert.ok(letters.every(c => c.w === letters[0].w && c.w <= 40 && !c.word), `${r.name}: the letter caps keep their own width, 40 px or 36 px in a low window (${letters.map(c => c.w).join(', ')})`);
  }
}
assert.deepEqual(allErrs, []);

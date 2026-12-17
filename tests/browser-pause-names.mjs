// 17 December 2026 (DESIGN-DECISIONS section 246): on the pause page the tutorial's row is a word ("Tutorial") and a
// button that says "Show" or "Hide"; the word was a span, not a label, so a screen reader heard the button as "Show"
// alone (update 108). Its name now holds the row's word too (aria-labelledby). At 1280x720 and on a 390x844 phone,
// paused: every control of the pause page that can take the focus (buttons, inputs, menus, summaries of what is
// open) has a name, no name is a bare "Show", "Hide", "On" or "Off", and the tutorial's button is named with its row's
// word and its own word, before and after it is pressed. No page error.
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
// the name a screen reader gives a control: aria-labelledby, aria-label, its labels, then its own text
const namesNow = page => page.evaluate(() => {
  const text = e => (e ? (e.innerText || e.textContent || '').trim().replace(/\s+/g, ' ') : '');
  const nameOf = e => { const by = e.getAttribute('aria-labelledby'); if (by) return by.split(/\s+/).map(i => text(document.getElementById(i))).filter(Boolean).join(' ');
    const al = e.getAttribute('aria-label'); if (al && al.trim()) return al.trim();
    if (e.labels && e.labels.length) return [...e.labels].map(text).filter(Boolean).join(' ');
    return e.tagName === 'INPUT' ? (e.title || '') : text(e) || e.title || ''; };
  const card = document.querySelector('.ns-shell-card');
  return [...card.querySelectorAll('button, input, select, summary, a[href]')].filter(e => { if (!e.getClientRects().length || e.disabled) return false; const cs = getComputedStyle(e); if (cs.visibility === 'hidden') return false; const d = e.closest('details'); return !(d && !d.open && e.tagName !== 'SUMMARY') && !(d && d.parentElement.closest('details:not([open])')); })
    .map(e => ({ tag: e.tagName.toLowerCase(), name: nameOf(e), toggle: e.classList.contains('ns-shell-guide-toggle'), word: text(e) })); });
const rows = [], allErrs = [];
try {
  for (const [label, W, H, phone] of [['desktop 1280x720', 1280, 720, false], ['phone 390x844', 390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA } : {}) });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    if (phone) { const b = await page.evaluate(() => { const e = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || x.innerText).trim() === 'Pause' && x.getClientRects().length); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); assert.ok(b, `${label}: the touch set's Pause button is shown`); await page.touchscreen.tap(b[0], b[1]); }
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused', null, { timeout: 10000 });
    await page.waitForTimeout(600);
    const before = await namesNow(page);
    // press the tutorial's button (it does not resume the game) and read its name again
    await page.evaluate(() => document.querySelector('.ns-shell-card .ns-shell-guide-toggle').click()); await page.waitForTimeout(400);
    const after = await namesNow(page);
    const mode = await page.evaluate(() => window.__nsQA.inspect().shell.mode);
    rows.push({ label, before, after, mode }); allErrs.push(...errs);
    console.log(label, JSON.stringify(before.map(c => `${c.tag}:${c.name.slice(0, 34)}`)), '| toggle after:', JSON.stringify(after.filter(c => c.toggle).map(c => c.name)));
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const r of rows) {
  assert.ok(r.before.length >= 8, `${r.label}: the pause page's controls were read (${r.before.length})`);
  for (const c of [...r.before, ...r.after]) {
    assert.ok(c.name.length > 0, `${r.label}: a ${c.tag} of the pause page has no name`);
    assert.ok(!/^(show|hide|on|off)$/i.test(c.name), `${r.label}: a ${c.tag} of the pause page is named "${c.name}" alone`);
  }
  const t0 = r.before.find(c => c.toggle), t1 = r.after.find(c => c.toggle);
  assert.ok(t0 && t1, `${r.label}: the tutorial's button is on the pause page`);
  assert.ok(/tutorial/i.test(t0.name) && t0.name.includes(t0.word), `${r.label}: the tutorial's button is named with its row's word and its own ("${t0.name}", word "${t0.word}")`);
  assert.ok(/tutorial/i.test(t1.name) && t1.name.includes(t1.word) && t1.word !== t0.word, `${r.label}: and after a press with its new word ("${t1.name}", word "${t1.word}")`);
  assert.equal(r.mode, 'paused', `${r.label}: the press leaves the game paused`);
}
assert.deepEqual(allErrs, []);

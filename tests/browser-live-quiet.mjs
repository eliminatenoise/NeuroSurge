// 17 December 2026 (DESIGN-DECISIONS section 242): the information card is a polite live region (ns-scene-three), and
// its activity number ("Simulated signal 0.55 of 1 (no units)") is rewritten each time its value changes during an area's
// pulse: 10 times in the 2 s after an arrow key's step, every one announced to a screen reader. The number is now
// aria-live="off"; the card's other words, which change when the area or the level changes, still are announced. At
// 1280x720, at the full level (R; at the short level the number is not shown): over 2 s from an arrow key's step to the
// next area, which plays that area's short pulse, the number is written at least 3 times and none of those writes is
// announced (on update 104: all of them), while the card's new title is. No page error.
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
const errors = [];
let r;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  await page.keyboard.press('r'); await page.waitForTimeout(800);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1500);
  const titleBefore = await page.evaluate(() => document.querySelector('.ns-infopanel-title')?.textContent || '');
  await page.evaluate(() => {
    // a text change a screen reader is told about: inside a polite live region, not inside an aria-live="off" part, and
    // not in a hidden element
    window.__numberLoud = 0; window.__numberWrites = 0; window.__titleLoud = 0;
    const loud = e => { if (!e || e.closest('[hidden]')) return false; const off = e.closest('[aria-live="off"]'), live = e.closest('[aria-live="polite"], [aria-live="assertive"], [role="status"], [role="alert"]'); return Boolean(live) && !(off && live.contains(off)); };
    new MutationObserver(recs => { for (const m of recs) { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (!e) continue;
      if (e.closest('.ns-infopanel-activity-text')) { window.__numberWrites++; if (loud(e)) window.__numberLoud++; }
      if (e.closest('.ns-infopanel-title') && loud(e)) window.__titleLoud++; } }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  // the arrow key's step plays the area's short pulse (the joint out and back), and the card's number follows it
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(2000);
  const said = await page.evaluate(() => ({ numberWrites: window.__numberWrites, numberLoud: window.__numberLoud, titleLoud: window.__titleLoud }));
  const titleAfter = await page.evaluate(() => document.querySelector('.ns-infopanel-title')?.textContent || '');
  const live = await page.evaluate(() => ({ panel: document.querySelector('.ns-infopanel')?.getAttribute('aria-live'), number: document.querySelector('.ns-infopanel-activity-text')?.getAttribute('aria-live') }));
  const read = await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead);
  r = { ...said, titleBefore, titleAfter, live, read };
  await ctx.close();
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(r));
assert.equal(r.read, 'more', 'the full reading level');
assert.equal(r.live.panel, 'polite', 'the information card is a polite live region');
assert.ok(r.numberWrites >= 3, `the card's number followed the step's pulse (${r.numberWrites} writes)`);
assert.equal(r.numberLoud, 0, `none of the number's ${r.numberWrites} writes is announced`);
assert.ok(r.titleLoud >= 1, `the card's new title is announced (${r.titleLoud})`);
assert.ok(r.titleBefore && r.titleAfter && r.titleBefore !== r.titleAfter, `the card still changes with the area (${r.titleBefore} -> ${r.titleAfter})`);
assert.deepEqual(errors, []);

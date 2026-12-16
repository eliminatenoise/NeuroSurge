// 16 December 2026: the command box moves the body. The box (F, the bottom line's "Command box", or the touch set's
// Command button) takes one named movement and plays it as a click on its area does: the area's short pulse, the joint
// out and back. The checks before this one asked only that the box opens and closes (browser-phone-card). Here, at a
// desktop window (F), a small desktop window at twice the zoom (the bottom line's button) and a phone (the touch
// set's button): "Bend my left knee" closes the box, play goes on, and the left knee's goal bends by at least 40
// degrees within 1.5 s and comes back; a phrase that names no movement keeps the box open with the hint of what to
// type; Escape closes it; and no page error is raised.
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
const errors = [], rows = [];
try {
  for (const c of [{ name: '1280x720', W: 1280, H: 720, way: 'F' }, { name: '683x384', W: 683, H: 384, way: 'line' }, { name: '390x844', W: 390, H: 844, way: 'touch' }]) {
    const touch = c.way === 'touch';
    const ctx = await browser.newContext({ viewport: { width: c.W, height: c.H }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${c.name}: ${e}`));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    const openBox = async () => {
      if (c.way === 'F') await page.keyboard.press('f');
      else {
        const sel = touch ? '#ns-device-command' : '.preview-note button';
        const b = await page.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => /Command/.test(x.innerText || x.getAttribute('aria-label') || '') && x.getBoundingClientRect().width > 0 && !x.disabled); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
        assert.ok(b, `${c.name}: the way into the command box is there`);
        if (touch) await page.touchscreen.tap(b[0], b[1]); else await page.mouse.click(b[0], b[1]);
      }
      await page.waitForFunction(() => document.querySelector('#ns-classic-command')?.open === true, null, { timeout: 5000 });
    };
    const rec = { name: c.name };
    // a named movement
    await openBox();
    await page.fill('#ns-classic-command-input', 'Bend my left knee');
    await page.evaluate(() => { window.__knee = []; const t0 = performance.now(); const tick = () => { const q = window.__nsQA.inspect(); window.__knee.push([performance.now() - t0, q.shell.mode, q.bodyJointTargets && q.bodyJointTargets.knee_ext_L]); if (performance.now() - t0 < 2500) setTimeout(tick, 30); }; tick(); });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2700);
    const k = await page.evaluate(() => window.__knee);
    const start = k[0][2], within = k.filter(r => r[0] <= 1500 && Number.isFinite(r[2])), least = Math.min(...within.map(r => r[2])), end = k[k.length - 1][2];
    rec.knee = { start: Math.round(start), least: Math.round(least), end: Math.round(end) };
    rec.closed = await page.evaluate(() => document.querySelector('#ns-classic-command').open === false);
    rec.playing = await page.evaluate(() => window.__nsQA.inspect().shell.mode === 'playing');
    // a phrase that names no movement
    await openBox();
    await page.fill('#ns-classic-command-input', 'qwerty zzz');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    rec.unknown = await page.evaluate(() => ({ open: document.querySelector('#ns-classic-command').open, status: document.querySelector('#ns-classic-command-status').textContent.trim() }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    rec.escClosed = await page.evaluate(() => document.querySelector('#ns-classic-command').open === false);
    rows.push(rec);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const r of rows) console.log(JSON.stringify(r));
for (const r of rows) {
  assert.ok(r.closed && r.playing, `${r.name}: a named movement closes the box and play goes on`);
  assert.ok(r.knee.start - r.knee.least >= 40, `${r.name}: "Bend my left knee" bends the left knee's goal by at least 40 degrees within 1.5 s (${JSON.stringify(r.knee)})`);
  assert.ok(Math.abs(r.knee.end - r.knee.start) <= 2, `${r.name}: and it comes back (${JSON.stringify(r.knee)})`);
  assert.ok(r.unknown.open && /named movement/.test(r.unknown.status), `${r.name}: a phrase that names no movement keeps the box open with the hint (${JSON.stringify(r.unknown)})`);
  assert.ok(r.escClosed, `${r.name}: Escape closes the box`);
}
assert.deepEqual(errors, []);

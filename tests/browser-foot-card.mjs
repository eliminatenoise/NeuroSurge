// 16 December 2026 (DESIGN-DECISIONS section 233): on a phone held sideways with the touch set, the information card
// stands in the right-hand touch buttons' column at the foot of the window, and at the full reading level the bottom
// line of links ran on under it ("Notes and credits" and "Command box" on the card's title: 2505 and 868 square pixels at
// 640x360, and at 667x375, 740x360 and 568x320). While the card shows, the line now ends short of that column
// (quiet.css). At six sizes held sideways, at the short and the full reading level (the Info button steps it): no link of
// the line lies on the card, the look-around hint, the limb buttons or a touch button, and the card's "Info / hide" lies
// on no line of its heading (at 568x320 it lay on the first, 252 square pixels; the heading now starts under it).
// With the cards off, at nine sizes, upright and sideways phones and two desktops, the line ends short of the chip that
// brings the cards back and lies on no limb or touch button, nor on the limb buttons' bar (section 235: on an upright
// phone its first row met the bar's lower edge, 4 px, where the line took three rows).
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
const rows = [];
const offRows = [];
try {
  for (const [W, H] of [[640, 360], [667, 375], [740, 360], [844, 390], [932, 430], [568, 320]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    for (let lv = 0; lv < 2; lv++) {
      const r = await page.evaluate(() => {
        const bx = e => { const b = e.getBoundingClientRect(); return b; };
        const meet = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const links = [...document.querySelectorAll('.preview-note > a, .preview-note > button, .preview-note > span')].filter(e => bx(e).width > 0 && getComputedStyle(e).display !== 'none');
        const card = document.querySelector('.ns-infopanel');
        const shown = e => e && !e.hidden && getComputedStyle(e).display !== 'none' && bx(e).width > 0;
        const others = [['card', card], ['hint', document.querySelector('.ns-shell-toast')], ['limbs', document.querySelector('.ns-limbs')], ...[...document.querySelectorAll('#ns-device-touch:not([hidden]) button')].map(b => ['btn ' + b.innerText.trim(), b])].filter(([, e]) => shown(e));
        const hits = [];
        for (const l of links) for (const [n, e] of others) { const m = meet(bx(l), bx(e)); if (m > 0) hits.push(`${l.innerText.trim().slice(0, 14)}/${n} ${Math.round(m)}`); }
        // and the card's "Info / hide" off the first line of its heading (it lay on it at 568x320, 252 square pixels)
        const kh = document.querySelector('.ns-infopanel-keyhint'), hd = document.querySelector('.ns-infopanel-heading');
        if (kh && hd && shown(kh) && shown(hd)) { const range = document.createRange(); range.selectNodeContents(hd); let k = 0; for (const l of range.getClientRects()) k += meet(bx(kh), l); if (k > 0) hits.push(`Info / hide on the heading ${Math.round(k)}`); }
        const foot = bx(document.querySelector('.preview-note'));
        return { read: document.querySelector('#ns-app').dataset.nsRead, foot: [Math.round(foot.left), Math.round(foot.top), Math.round(foot.right), Math.round(foot.bottom)], hits };
      });
      rows.push(`${W}x${H} ${r.read}: foot ${r.foot.join(',')} hits ${JSON.stringify(r.hits)}`);
      all.push({ size: `${W}x${H}`, read: r.read, hits: r.hits });
      const b = await page.evaluate(() => { const e = [...document.querySelectorAll('#ns-device-touch button')].find(x => x.innerText.trim() === 'Info'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      if (b) { await page.touchscreen.tap(b[0], b[1]); await page.waitForTimeout(900); }
    }
    await ctx.close();
  }
  // the cards off: the chip that brings them back, at the bottom right, against the bottom line, and the line against the
  // limb buttons and the touch buttons (at 360x640 "Info" lay on "Notes and credits", at 320x568 and 568x320 on the
  // Command box button)
  for (const sz of ['p320x568', 'p360x640', 'p375x667', 'p390x844', 'p430x932', 'p568x320', 'p844x390', 'd800x600', 'd1280x720']) {
    const phone = sz[0] === 'p'; const [W, H] = sz.slice(1).split('x').map(Number);
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    for (let i = 0; i < 3; i++) {
      const read = await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead);
      if (read === 'off') break;
      if (phone) { const b = await page.evaluate(() => { const e = [...document.querySelectorAll('#ns-device-touch button')].find(x => x.innerText.trim() === 'Info'); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.touchscreen.tap(b[0], b[1]); } else await page.keyboard.press('r');
      await page.waitForTimeout(900);
    }
    const r = await page.evaluate(() => {
      const meet = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const chip = document.querySelector('.ns-read-chip'), cb = chip.getBoundingClientRect();
      const parts = []; for (const e of document.querySelectorAll('.preview-note > a, .preview-note > button, .preview-note > span')) { for (const r of e.getClientRects()) parts.push([e.innerText.trim().slice(0, 14), r]); }
      const bar = document.querySelector('.ns-limbs'), barBox = bar && bar.getBoundingClientRect().width > 0 ? [['limb bar', bar.getBoundingClientRect()]] : [];
      const others = [['chip', cb], ...barBox, ...[...document.querySelectorAll('.ns-limbs button, #ns-device-touch:not([hidden]) button')].filter(b => b.getBoundingClientRect().width > 0).map(b => [b.innerText.trim().slice(0, 10) || 'btn', b.getBoundingClientRect()])];
      const hits = []; for (const [t, r] of parts) for (const [n, o] of others) { const m = meet(r, o); if (m > 0) hits.push(`${t}/${n} ${Math.round(m)}`); }
      const f = document.querySelector('.preview-note').getBoundingClientRect();
      return { read: document.querySelector('#ns-app').dataset.nsRead, foot: [Math.round(f.left), Math.round(f.top), Math.round(f.right), Math.round(f.bottom)], chip: [Math.round(cb.left), Math.round(cb.top), Math.round(cb.right), Math.round(cb.bottom)], hits };
    });
    console.log(sz, JSON.stringify(r));
    offRows.push({ sz, ...r });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
console.log(rows.join('\n'));
for (const o of offRows) { assert.equal(o.read, 'off', `${o.sz}: the cards are off`); assert.deepEqual(o.hits, [], `${o.sz} with the cards off: the bottom line lies on neither the chip nor a button nor the limb buttons' bar`); }
assert.equal(all.filter(a => a.read === 'more').length, 6, 'the full reading level was reached at every size');
for (const a of all) assert.deepEqual(a.hits, [], `${a.size} at the ${a.read} level: no link of the bottom line lies on the card, the hint, the limb buttons or a touch button, and Info / hide is off the heading`);
assert.deepEqual(errors, []);

// 20 December 2026 (DESIGN-DECISIONS section 252): on a phone held sideways at 568x320 with the touch set, every
// arrangement of the touch screen's list of an area's movements lay on something. With the tutorial's card shown (the
// short reading level) the list went under the touch buttons: View, Pause, Grip and Turn were drawn over two of the
// left thumb's four names (122x55 px), which could then not be read or tapped; the arrangement beside the buttons lay
// on the look-around hint, which the list hides while it stands over it (section 251), and was counted as worse. And
// beside the buttons five or six names lay on the limb row and the foot line's links (190x58 px with the lips, 190x7
// with the hip at the full level), which the fitting did not count. Now the limb row and the links count, the hint
// counts after them, and one column of names beside the buttons (it fits between the tutorial's card and them) and
// two columns of 30 px names there (they fit above the limb row) are tried. Checked: at 568x320, with the tutorial's
// card shown, taps on the right wrist (four names), the lips (five) and the right hip (six); at the full level without
// it, the lips and the hip: each list is open, meets no touch button, not the tutorial's card, a button of the limb row
// (it may lie on the row's frame, the 7 px round them) or a link of the foot line, and every name is the top thing at
// its middle and near its four corners. No page error. On update
// 114 it fails (the wrist's and the lips' lists under the touch buttons with the card shown; the lips' list on the
// limb row beside them).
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
const { placeSpotsClear } = await import(pathToFileURL(resolve(root, 'tests/place-spots.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST); await once(server, 'listening');
const host = HOST + ':' + server.address().port; allowedHosts.add(host);
const browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args: ['--disable-background-networking', ...(process.env.NS_ANGLE ? ['--use-angle=' + process.env.NS_ANGLE] : [])] });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const W = 568, H = 320;
const rows = [], allErrs = [];
const read = () => {
  const vis = e => e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const c = document.querySelector('.ns-move-chooser');
  const out = { open: Boolean(vis(c)), read: document.querySelector('#ns-app').dataset.nsRead, card: Boolean(vis(document.querySelector('.ns-quiet > .ns-prompt'))) };
  if (!out.open) return out;
  const a = c.getBoundingClientRect();
  const meet = r => { const ox = Math.min(a.right, r.right) - Math.max(a.left, r.left), oy = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top); return ox > 0 && oy > 0 ? [Math.round(ox), Math.round(oy)] : null; };
  const on = sel => [...document.querySelectorAll(sel)].filter(vis).map(e => meet(e.getBoundingClientRect())).filter(Boolean);
  const names = [...c.querySelectorAll('button')];
  const top = (b, x, y) => { const t = document.elementFromPoint(x, y); return t === b || b.contains(t); };
  return { ...out, region: c.dataset.region, names: names.length, list: [a.left, a.top, a.right, a.bottom].map(Math.round),
    buttons: on('#ns-device-touch:not([hidden]) button').length, onCard: on('.ns-quiet > .ns-prompt'), onLimbs: on('.ns-limbs button'), onRow: on('.ns-limbs'),
    onLinks: on('.preview-note > a, .preview-note > button, .preview-note > span'),
    covered: names.filter(b => { const r = b.getBoundingClientRect(), i = 3;
      return ![[r.left + r.width / 2, r.top + r.height / 2], [r.left + i, r.top + i], [r.right - i, r.top + i], [r.left + i, r.bottom - i], [r.right - i, r.bottom - i]].every(([x, y]) => top(b, x, y)); }).map(b => b.textContent.trim()) };
};
const AREAS = [['lh_wrist', 4], ['lh_lips', 5], ['lh_hip', 6]];
try {
  for (const [tutorial, area, count] of [...AREAS.map(a => [true, ...a]), ...AREAS.slice(1).map(a => [false, ...a])]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: IPHONE });
    if (!tutorial) await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const btn = name => page.evaluate(n => { const e = [...document.querySelectorAll('button, [role="button"], a')].find(x => ((x.getAttribute('aria-label') || x.innerText || '').trim().replace(/\s+/g, ' ')) === n && x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
    if (!tutorial) { const info = await btn('Info'); assert.ok(info, 'the touch set\'s Info button is shown'); await tap(...info); await page.waitForTimeout(1200); }
    {
      // (one area on each page; should a first tap only put something away, the area is tapped again)
      let m = null;
      for (let k = 0; k < 2; k++) {
        const spots = await placeSpotsClear(page, { drop: true });
        const c = (Object.entries(spots).find(([key]) => key.split('/')[0] === area) || [])[1];
        assert.ok(c, `${area}: a place to tap (tutorial ${tutorial})`);
        await tap(...c); await page.waitForTimeout(1500);
        m = await page.evaluate(read);
        if (m.open && m.region === area) break;
      }
      rows.push({ tutorial, area, count, m });
      console.log(`tutorial ${tutorial} ${area}: ${JSON.stringify(m)}`);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/small-phone-${tutorial ? 'card' : 'full'}-${area}.png` });
      if (process.env.FIT) console.log(JSON.stringify(await page.evaluate(() => window.__nsQA.inspect().moveChooser?.fit)));
    }
    allErrs.push(...errs);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const { tutorial, area, count, m } of rows) {
  const where = `${W}x${H} ${tutorial ? 'with the tutorial\'s card' : 'at the full level'}, ${area}`;
  if (tutorial) assert.ok(m.card && m.read === 'read', `${where}: the tutorial's card is shown at the short level`);
  else assert.ok(!m.card && m.read === 'more', `${where}: the full level, no tutorial card`);
  assert.ok(m.open && m.region === area && m.names === count, `${where}: the tap lists its ${count} movements (${m.region}, ${m.names})`);
  assert.equal(m.buttons, 0, `${where}: the list meets no touch button (${JSON.stringify(m.list)})`);
  assert.deepEqual(m.onCard, [], `${where}: nor the tutorial's card`);
  assert.deepEqual(m.onLimbs, [], `${where}: nor a button of the limb row (on its frame: ${JSON.stringify(m.onRow)})`);
  assert.deepEqual(m.onLinks, [], `${where}: nor a link of the foot line`);
  assert.deepEqual(m.covered, [], `${where}: every name is the top thing at its middle and near its corners`);
}
assert.deepEqual(allErrs, []);
console.log('browser-chooser-small-phone: ok');

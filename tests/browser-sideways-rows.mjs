// 16 December 2026 (DESIGN-DECISIONS section 234): on a phone held sideways, the limb buttons and the look-around hint
// keep off the touch set's buttons.
// 1. In the view from behind the limb buttons stand beside your head and trunk where a strip at the foot is free of them
//    and of the cards (ns-rows-place ROWS_OUTSIDE); the touch set's two groups of buttons were not counted, and the bar,
//    lifted over the hint, stood on Out, In, Left and Right (at 844x390 "Left arm" and "Left leg" on Left and Right,
//    46x20 and 48x20 px; at 740x360 and 932x430 as well). The groups now count as taken, down to the window's foot.
// 2. At 568x320 neurosurge.css's rule for windows up to 600 px wide (meant for an upright phone) set the hint as one line
//    across the whole window just above the information band, which held sideways is the touch set's lower row: it lay
//    on Left, Right, Info and Command. Held sideways it now stands between the two groups of buttons, just above the
//    limb buttons (quiet.css), off the status card too (section 235: at the full reading level the card, given more
//    room by the lowered movement buttons, reached 11 px under the hint as update 97 placed it).
// At six sizes held sideways, a limb chosen (eye view), then at the full reading level in the view from behind: neither
// the limb buttons nor the hint lies on a touch button, and the hint lies off the limb buttons and the status card.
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
  const meet = (a, b) => [Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))];
  const shown = e => e && !e.hidden && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
  const bar = document.querySelector('.ns-limbs'), hint = document.querySelector('.ns-shell-toast');
  const buttons = [...document.querySelectorAll('#ns-device-touch:not([hidden]) button')].filter(shown);
  const hits = [];
  for (const [n, e] of [['limb buttons', bar], ['hint', hint]]) {
    if (!shown(e)) continue;
    for (const b of buttons) { const [w, h] = meet(e.getBoundingClientRect(), b.getBoundingClientRect()); if (w > 0 && h > 0) hits.push(`${n} on ${b.innerText.trim()} ${Math.round(w)}x${Math.round(h)}`); }
  }
  if (shown(bar) && shown(hint)) { const [w, h] = meet(bar.getBoundingClientRect(), hint.getBoundingClientRect()); if (w > 0 && h > 0) hits.push(`hint on the limb buttons ${Math.round(w)}x${Math.round(h)}`); }
  const status = document.querySelector('.ns-hud .ns-panel-info');
  if (shown(status) && shown(hint)) { const [w, h] = meet(status.getBoundingClientRect(), hint.getBoundingClientRect()); if (w > 0 && h > 0) hits.push(`hint on the status card ${Math.round(w)}x${Math.round(h)}`); }
  const r = shown(bar) ? bar.getBoundingClientRect() : null;
  return { read: document.querySelector('#ns-app').dataset.nsRead, third: window.__nsQA.inspect().camera.pose.thirdPerson === true, bar: r ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null, buttons: buttons.length, hits };
};
try {
  for (const [W, H] of [[844, 390], [740, 360], [932, 430], [640, 360], [667, 375], [568, 320]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    const tap = async label => {
      const b = await page.evaluate(l => { const e = [...document.querySelectorAll('#ns-device-touch button, .ns-limbs button')].find(x => x.innerText.trim() === l || x.getAttribute('aria-label') === l); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, label);
      assert.ok(b, `${W}x${H}: the ${label} button is there`);
      await page.touchscreen.tap(b[0], b[1]);
      await page.waitForTimeout(1500);
    };
    await tap('Right leg');
    all.push({ size: `${W}x${H}`, state: 'a limb chosen', ...(await page.evaluate(measure)) });
    await tap('Info');
    await tap('View');
    await page.waitForFunction(() => window.__nsQA.inspect().camera.pose.thirdPerson === true, null, { timeout: 20000 });
    await page.waitForTimeout(1500); // (the camera's way out, then the rows' place, asked again every 200 ms)
    all.push({ size: `${W}x${H}`, state: 'the view from behind', ...(await page.evaluate(measure)) });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state} (${a.read}): bar ${JSON.stringify(a.bar)} hits ${JSON.stringify(a.hits)}`);
for (const a of all) {
  assert.ok(a.buttons >= 8, `${a.size}: the touch set shows`);
  assert.ok(a.bar, `${a.size} ${a.state}: the limb buttons show`);
  if (a.state === 'the view from behind') { assert.equal(a.third, true, `${a.size}: the view from behind`); assert.equal(a.read, 'more', `${a.size}: the full reading level`); }
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: neither the limb buttons nor the hint lies on a touch button, and the hint lies off the limb buttons and the status card`);
}
assert.deepEqual(errors, []);

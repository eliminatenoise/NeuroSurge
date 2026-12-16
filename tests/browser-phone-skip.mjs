// On a phone held sideways, Skip step lies on no touch button at any step of the tutorial (quiet.css, at its end). At
// 740x360 the tutorial's card at steps 6 and 7 (four lines of words) reached down to y 160, and the touch set's Out and
// In stood from y 158: Skip step's finger-sized box, which reaches 10 px past the card's last row, lay 553 px2 on In,
// and a tap on the lower left of Skip step drew the limb in instead of skipping the step. Now, in a window wider than
// tall, more than 640 px wide and at most 380 px tall, the touch set's movement buttons stand lower, in the free room
// left of the limb buttons. (16 December 2026, DESIGN-DECISIONS section 234: and 560 to 640 px wide, where at 568x320
// the card lay on Out and In and Skip step's centre on In from step 6, and at 640x360 step 7 touched them.) Here, at
// 740x360, 812x375, 844x390, 640x360 and 568x320 (Chromium with touch emulation and a phone's user agent), the
// tutorial is walked by taps on Skip step: at every step its box lies on no touch button, a tap at its
// centre and 5 px in from each corner lands on it, and a tap at its centre skips the step; the card lies on no touch
// button; the movement buttons lie on no other control, inside the window.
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
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const errors = [];
const report = { errors, pages: [] };
const failures = [];
const check = (ok, words) => { if (!ok) failures.push(words); return ok; };
let browser;

// Skip step's box, the card's, the touch set's and every other shown control's (CSS px), and what lies on top at
// Skip step's centre and 5 px in from each corner
const measure = page => page.evaluate(() => {
  const shown = e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const p = document.querySelector('.ns-prompt'), skip = document.querySelector('button.ns-prompt-skip');
  // the step's count ('' once the card shows no count: the tutorial's last card, which has no Skip step)
  const c = document.querySelector('.ns-prompt-count');
  const count = p && shown(p) && c && shown(c) ? c.textContent.trim() : '';
  const buttons = [...document.querySelectorAll('#ns-device-touch button')].filter(shown).map(b => ({ t: b.textContent.trim(), b: box(b) }));
  const others = [...document.querySelectorAll('button, a[href], select, summary')].filter(e => shown(e) && !e.closest('#ns-device-touch')).map(e => ({ t: e.textContent.trim().slice(0, 24), b: box(e) }));
  let points = null;
  if (skip && shown(skip)) {
    const [x0, y0, x1, y1] = box(skip);
    points = [[(x0 + x1) / 2, (y0 + y1) / 2], [x0 + 5, y0 + 5], [x1 - 5, y0 + 5], [x0 + 5, y1 - 5], [x1 - 5, y1 - 5]].map(([x, y]) => { const h = document.elementFromPoint(x, y); return { at: [x, y], skip: Boolean(h && skip.contains(h)), hit: h ? h.textContent.trim().slice(0, 20) : null }; });
  }
  return { count, skip: skip && shown(skip) ? box(skip) : null, card: p && shown(p) ? box(p) : null, buttons, others, points, W: innerWidth, H: innerHeight };
});
const meet = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const [W, H] of [[740, 360], [812, 375], [844, 390], [640, 360], [568, 320]]) {
    const name = `${W}x${H}`, rec = { name, steps: [] };
    report.pages.push(rec);
    const context = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: PHONE_UA });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    page.on('pageerror', error => errors.push(`${name}: ${error}`));
    const client = await context.newCDPSession(page);
    const tap = async ([x, y]) => { await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.removeItem('neurosurge.guide.v1'); } catch { /* none */ } });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
    await page.waitForTimeout(2500);
    let m = await measure(page);
    assert.ok(m.buttons.length >= 8, `${name}: the touch set shows`);
    // the movement buttons: inside the window, on no other control
    const motion = m.buttons.filter(b => ['Out', 'In', 'Left', 'Right'].includes(b.t));
    rec.motion = motion.map(b => b.b.map(Math.round));
    check(motion.length === 4 && motion.every(b => b.b[0] >= 0 && b.b[1] >= 0 && b.b[2] <= W && b.b[3] <= H), `${name}: the movement buttons stand inside the window (${JSON.stringify(rec.motion)})`);
    const onOther = motion.flatMap(b => m.others.filter(o => meet(b.b, o.b) >= 1).map(o => `${b.t} on ${o.t}`));
    check(onOther.length === 0, `${name}: the movement buttons lie on no other control (${onOther.join(', ')})`);
    for (let guard = 0; guard < 12 && m.count; guard++) {
      const step = { count: m.count, skip: m.skip && m.skip.map(v => Math.round(v * 10) / 10) };
      rec.steps.push(step);
      if (!check(Boolean(m.skip), `${name} step ${m.count}: Skip step shows`)) break;
      const under = m.buttons.map(b => [b.t, meet(m.skip, b.b)]).filter(([, v]) => v >= 1);
      step.under = under.map(([t, v]) => `${t} ${Math.round(v)} px2`);
      check(under.length === 0, `${name} step ${m.count}: Skip step lies on no touch button (${step.under.join(', ')})`);
      const cardOn = m.buttons.map(b => [b.t, meet(m.card, b.b)]).filter(([, v]) => v >= 1);
      check(cardOn.length === 0, `${name} step ${m.count}: the card lies on no touch button (${cardOn.map(([t, v]) => `${t} ${Math.round(v)} px2`).join(', ')})`);
      step.points = m.points.filter(p => p.skip).length;
      check(step.points === 5, `${name} step ${m.count}: a tap at Skip step's centre and near each corner lands on it (${m.points.map(p => p.hit).join(' | ')})`);
      const was = m.count;
      await tap(m.points[0].at);
      try { await page.waitForFunction(w => { const p = document.querySelector('.ns-prompt'), c = document.querySelector('.ns-prompt-count'); const shown = e => e && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none'; return (shown(p) && shown(c) ? c.textContent.trim() : '') !== w; }, was, { timeout: 4000 }); }
      catch { check(false, `${name} step ${was}: a tap at Skip step's centre skips the step`); break; }
      await page.waitForTimeout(900);
      m = await measure(page);
    }
    check(rec.steps.length >= 9 && !m.count, `${name}: the tutorial was walked to its end by Skip step (${rec.steps.map(s => s.count).join(' ')})`);
    await context.close();
  }
  assert.deepEqual(failures, [], failures.join('\n'));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.failure = String(error && error.stack ? error.stack.split('\n').slice(0, 3).join('\n') : error);
  report.failures = failures;
  console.log(JSON.stringify(report, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

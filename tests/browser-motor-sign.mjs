// 12 December 2026, in Chromium as a phone (touch, an iPhone's user agent): the sign of the tutorial's first step, which
// shows while no motor area of the brain can be ringed, lies on none of the page's words. The sign keeps off what the
// page says lies at a point, but the tutorial's own marks, the area labels, the look-around hint and the pointer's tip
// let every press through, so the page never named them there: at 844x390, after a tap on your own body, the sign lay on
// the words "Shoulder aim" by 23x8 px. Checked here: at 844x390, after a tap that lands on a muscle of your own body
// (the limb is chosen and the picture re-framed for it, so the brain stands out of reach), the sign shows and its box
// meets none of those words; and at 320x568 at the start, where no area can be ringed, the same. There, where no area of
// the strip can be tapped, the sign also names the area labels ("or tap a label"), and a tap on one does the step.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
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
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const errors = [];
const report = { errors, pages: [] };
let browser;

// the sign's box, and each word of the page that it meets (px each way)
const readSign = page => page.evaluate(() => {
  const shown = e => e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0;
  const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const sign = document.querySelector('.ns-guide-cues .ns-guide-edge');
  const s = shown(sign) ? box(sign) : null, on = [];
  if (s) for (const e of document.querySelectorAll('.ns-region-label, .ns-guide-cues .ns-guide-mark, .ns-shell-toast, .ns-quiet > .ns-tip')) {
    if (!shown(e)) continue;
    const b = box(e), w = Math.min(s[2], b[2]) - Math.max(s[0], b[0]), h = Math.min(s[3], b[3]) - Math.max(s[1], b[1]);
    if (w > 0.5 && h > 0.5) on.push(`"${(e.textContent || '').trim().slice(0, 32)}" ${Math.round(w)}x${Math.round(h)}`);
  }
  return { sign: s && s.map(Math.round), words: sign ? sign.textContent : null, on, cue: window.__nsQA.inspect().motorCue ?? null, step: document.querySelector('.ns-prompt-count')?.textContent ?? null };
});

async function openPhone(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: IPHONE });
  const page = await context.newPage();
  page.setDefaultTimeout(120_000);
  page.on('pageerror', error => errors.push(`${width}x${height}: ${error}`));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 300_000 });
  await page.waitForTimeout(2500);
  const cdp = await context.newCDPSession(page);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  return { context, page, tap };
}

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  // 1. 844x390, after a tap on a muscle of your own body: the sign lies on no words
  {
    const W = 844, H = 390, rec = { page: `${W}x${H}`, case: 'after a tap on your own body' };
    report.pages.push(rec);
    const { context, page, tap } = await openPhone(W, H);
    // (places low in the picture, on the canvas, until a tap lands on a muscle of your own body)
    for (const [fx, fy] of [[0.35, 0.6], [0.5, 0.62], [0.42, 0.66], [0.58, 0.66], [0.5, 0.7], [0.65, 0.6], [0.5, 0.55], [0.3, 0.7], [0.7, 0.7]]) {
      const x = Math.round(fx * W), y = Math.round(fy * H);
      if (await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [x, y]) !== 'CANVAS') continue;
      await tap(x, y); await page.waitForTimeout(900);
      const hit = await page.evaluate(() => { const c = window.__nsQA.inspect().lastClickContacts; const h = Array.isArray(c) && c.length ? c[c.length - 1].hit : null; return h ? `${h.item}:${h.kind}` : null; });
      if (/^own:muscle/.test(hit || '')) { rec.tapAt = [x, y]; break; }
    }
    assert.ok(rec.tapAt, `${rec.page}: a tap lands on a muscle of your own body`);
    await page.waitForTimeout(1500);
    const reads = [];
    for (let i = 0; i < 4; i++) { reads.push(await readSign(page)); await page.waitForTimeout(400); }
    rec.reads = reads.map(r => ({ sign: r.sign, on: r.on }));
    rec.cue = reads[reads.length - 1].cue;
    console.log(JSON.stringify(rec));
    assert.ok(reads.every(r => r.step === '1/10'), `${rec.page}: the tutorial is still at its first step`);
    assert.ok(reads.some(r => r.sign), `${rec.page}: the sign shows (${JSON.stringify(rec.cue)})`);
    for (const r of reads) if (r.sign) assert.deepEqual(r.on, [], `${rec.page}: the sign at ${r.sign} lies on no words of the page`);
    await context.close();
  }
  // 2. 320x568 at the start: the sign shows (no area there can be ringed) and lies on no words; before, it lay on the
  // two leg labels (by 3x1 and 30x1 px), where a place clear of them was free further in
  {
    const W = 320, H = 568, rec = { page: `${W}x${H}`, case: 'at the start' };
    report.pages.push(rec);
    const { context, page, tap } = await openPhone(W, H);
    const reads = [];
    for (let i = 0; i < 4; i++) { reads.push(await readSign(page)); await page.waitForTimeout(400); }
    rec.reads = reads.map(r => ({ sign: r.sign, on: r.on }));
    rec.cue = reads[reads.length - 1].cue;
    console.log(JSON.stringify(rec));
    assert.ok(reads.every(r => r.step === '1/10'), `${rec.page}: the tutorial is at its first step`);
    assert.ok(reads.some(r => r.sign), `${rec.page}: the sign shows (${JSON.stringify(rec.cue)})`);
    for (const r of reads) if (r.sign) assert.deepEqual(r.on, [], `${rec.page}: the sign at ${r.sign} lies on no words of the page`);
    // (12 December 2026) the sign also names the labels on a touch page, and a screen reader is told so; a tap on the
    // "Left arm" label does the step, where no area of the strip can be tapped and slides the way the sign points brought
    // none into reach
    const last = reads[reads.length - 1];
    rec.words = last.words;
    assert.match(last.words || '', /^Motor areas\s*or tap a label$/, `${rec.page}: the sign names the labels (${JSON.stringify(last.words)})`);
    const told = await page.evaluate(() => [...document.querySelectorAll('.ns-guide-sr')].map(e => e.textContent).join(' '));
    assert.match(told, /or tap a coloured label/, `${rec.page}: a screen reader is told the labels can be tapped (${JSON.stringify(told)})`);
    const label = await page.evaluate(() => { const e = document.querySelector('.ns-region-label[data-ns-region-group="right:leftArm"]'); if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; });
    assert.ok(label, `${rec.page}: the "Left arm" label shows`);
    await tap(...label); await page.waitForTimeout(1500);
    rec.afterLabel = await page.evaluate(() => ({ step: document.querySelector('.ns-prompt-count')?.textContent ?? null, region: window.__nsQA.inspect().state.trigger.regionId }));
    assert.equal(rec.afterLabel.step, '2/10', `${rec.page}: a tap on the "Left arm" label does the step (${JSON.stringify(rec.afterLabel)})`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.failure = String(error && error.stack ? error.stack.split('\n').slice(0, 3).join('\n') : error);
  console.log(JSON.stringify(report, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

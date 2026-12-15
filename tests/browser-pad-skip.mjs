// 16 December 2026: the tutorial with a controller. A controller has no Enter and cannot tap the tutorial's card, and the
// steps that ask for a drag (6 and 8: a limb, the brain's turn) cannot be done with it; its way past a step is Skip step
// on the pause page, under View tutorial, which the d-pad and A reach (section 225). Step 7, the brain's carry, can be
// done: the right trigger held over the brain while the left stick moves it. The step's own skip words
// said "Enter: skip" all the same, and the pause page's tutorial help "Enter skips a step." While a controller is in use
// they now name its way (ns-text GUIDE.short.skipPad, escHelpPad), and a key brings back the keyboard's words. An
// emulated standard controller (navigator.getGamepads replaced before the game's code runs) at 1280x720 in Full, the
// tutorial at its sixth step: Menu, the d-pad down to View tutorial, A, the d-pad to Skip step, A, and Menu to play on
// show the seventh; the right trigger and the left stick then do the seventh, and the eighth shows.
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
const errors = [], report = { errors, walk: [] };
const emulatePad = () => {
  const pad = { id: 'Emulated standard controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__padSet = (i, v) => { pad.buttons[i] = { pressed: v > 0.5, touched: v > 0, value: v }; };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value() { pad.timestamp = performance.now(); return [pad, null, null, null]; } });
};
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(emulatePad);
  // (the tutorial at its sixth step, "Drag a visible arm or leg")
  await context.addInitScript(() => { try { if (!sessionStorage.getItem('padSkipSet')) { sessionStorage.setItem('padSkipSet', '1'); localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: ['lookStrip', 'pressArea', 'chooseLimb', 'aimJoint', 'moveHand'], hidden: false })); } } catch { /* none */ } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
  await page.bringToFront();
  await page.waitForTimeout(2500);
  const read = () => page.evaluate(() => {
    const skip = document.querySelector('.ns-prompt-skip'), help = [...document.querySelectorAll('.ns-shell-guidehelp')].find(e => /tutorial asks/.test(e.textContent)), a = document.activeElement;
    return { mode: window.__nsQA.inspect().shell.mode, guide: (document.querySelector('[data-ns-guide]') || {}).innerText || '',
      skip: skip && !skip.hidden ? skip.textContent : null, help: help ? help.textContent : null,
      focus: a ? `${a.tagName} ${(a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 30)}` : null };
  });
  const set = (i, v) => page.evaluate(([i, v]) => window.__padSet(i, v), [i, v]);
  const press = async (i, ms = 120) => { await set(i, 1); await page.waitForTimeout(ms); await set(i, 0); await page.waitForTimeout(350); };
  const r0 = report.start = await read();
  assert.match(r0.guide, /\(6 of 10\)/, `the tutorial shows its sixth step (${r0.guide})`);
  assert.equal(r0.skip, 'Enter: skip', 'before a controller is used, the keyboard\'s skip words');
  // the controller is used (X twice: the information level and back): its skip words
  await press(2); await press(2); await page.waitForTimeout(400);
  const r1 = report.pad = await read();
  assert.equal(r1.skip, 'Skip: Menu, then View tutorial', 'with a controller, its way to Skip step');
  // Menu, then the d-pad to View tutorial, A, the d-pad to Skip step, A
  await press(9);
  await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused', null, { timeout: 8000 });
  await page.waitForTimeout(800);
  const p = report.paused = await read();
  assert.match(p.help || '', /Skip step, under View tutorial here, skips a step\./, `the pause page's tutorial help names Skip step (${p.help})`);
  let f = null;
  for (let i = 0; i < 40 && !/^SUMMARY View tutorial/.test(f || ''); i++) { await press(13); f = (await read()).focus; report.walk.push(f); }
  assert.match(f || '', /^SUMMARY View tutorial/, 'the d-pad reaches View tutorial');
  await press(0);
  for (let i = 0; i < 6 && !/^BUTTON Skip step/.test(f || ''); i++) { await press(13); f = (await read()).focus; report.walk.push(f); }
  assert.match(f || '', /^BUTTON Skip step/, 'A opens View tutorial and the d-pad reaches Skip step');
  await press(0);
  await press(9);
  await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing', null, { timeout: 8000 });
  await page.waitForTimeout(1200);
  const r2 = report.skipped = await read();
  assert.match(r2.guide, /\(7 of 10\)/, `Skip step passed the sixth step (${r2.guide})`);
  assert.equal(r2.skip, 'Skip: Menu, then View tutorial');
  // the seventh step with the controller: the right trigger held over the brain, the left stick carries it, let go
  const front = await page.evaluate(() => window.__nsQA.inspect().controlTargets.front || '');
  assert.match(front, /^brain/, `the crosshair is on the brain (${front})`);
  await set(7, 1); await page.waitForTimeout(500);
  await page.evaluate(() => { navigator.getGamepads()[0].axes = [1, 0, 0, 0]; });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { navigator.getGamepads()[0].axes = [0, 0, 0, 0]; });
  await page.waitForTimeout(300);
  await set(7, 0); await page.waitForTimeout(1500);
  const r7 = report.carried = await read();
  assert.match(r7.guide, /\(8 of 10\)/, `the right trigger and the left stick do the seventh step (${r7.guide})`);
  // a key: the keyboard's words again, and on the pause page too
  await page.keyboard.press('Shift');
  await page.waitForTimeout(500);
  const r3 = report.key = await read();
  assert.equal(r3.skip, 'Enter: skip', 'a key brings back the keyboard\'s skip words');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused', null, { timeout: 8000 });
  const r4 = report.keyPaused = await read();
  assert.match(r4.help || '', /Enter skips a step\./, `and the pause page's help names Enter (${r4.help})`);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 1));
} catch (error) {
  console.log(JSON.stringify(report, null, 1));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

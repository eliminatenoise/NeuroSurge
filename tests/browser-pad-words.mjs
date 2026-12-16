// 16 December 2026: with a controller in use, the tutorial's line, the chosen limb's line and the status card's other
// lines name the controller's buttons, not keys (ns-text GUIDE.padGoals, HUD.controllingLimbPad, padHudLine; ns-app
// padTutorial: from the controller's first press until a key or a pointer press). Before, a controller player read
// "Press S to draw the chosen limb in, or W to reach it out" and "W/A/S/D move your right hand". An emulated standard
// controller (navigator.getGamepads replaced before the game's code runs) at 1280x720 in Full, the tutorial at its fifth
// step: the keys' words before the controller is used, the controller's after X is pressed twice and a bumper chooses
// the right arm (and the information card's key cap X), and the keys' words again after a key.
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
const errors = [], report = { errors };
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
  // (the tutorial at its fifth step, "Press S to draw the chosen limb in ...")
  await context.addInitScript(() => { try { if (!sessionStorage.getItem('padWordsSet')) { sessionStorage.setItem('padWordsSet', '1'); localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: ['lookStrip', 'pressArea', 'chooseLimb', 'aimJoint'], hidden: false })); } } catch { /* none */ } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
  await page.bringToFront();
  await page.waitForTimeout(2500);
  const read = () => page.evaluate(() => {
    const text = sel => [...document.querySelectorAll(sel)].map(e => e.innerText).join(' | ');
    return { guide: (document.querySelector('[data-ns-guide]') || {}).innerText || '', prompt: text('.ns-prompt-words'),
      space: text('.ns-hud .ns-slot-space'), card: (document.querySelector('.ns-hud .ns-panel-info') || {}).innerText || '',
      limb: window.__nsQA.inspect().limbs?.limb || null, cap: (document.querySelector('.ns-infopanel-keyhint .ns-keycap') || {}).textContent || null };
  });
  const set = (i, v) => page.evaluate(([i, v]) => window.__padSet(i, v), [i, v]);
  const press = async (i, ms = 120) => { await set(i, 1); await page.waitForTimeout(ms); await set(i, 0); await page.waitForTimeout(400); };
  const r0 = report.keys = await read();
  assert.match(r0.guide, /\(5 of 10\): Press S to draw the chosen limb in/, `the keys' line before the controller is used (${r0.guide})`);
  // the controller is used: X twice (the information level, and back), then RB chooses the next limb
  await press(2); await press(2);
  await press(5); await page.waitForTimeout(800);
  const r1 = report.pad = await read();
  assert.match(r1.guide, /\(5 of 10\): Pull the left stick back to draw the chosen limb in, or push it forward to reach it out/, `the controller's line (${r1.guide})`);
  assert.doesNotMatch(r1.guide, /\bPress S\b|\bW to reach/, 'no keys in the tutorial line');
  assert.ok(r1.limb && r1.limb !== 'leftArm', `RB chose another limb (${r1.limb})`);
  assert.match(r1.space, /The left stick moves your (right hand|right foot|left foot)\. Push the right stick up or down to raise or lower it\./, `the chosen limb's line names the sticks (${r1.space})`);
  assert.doesNotMatch(r1.card, /W\/A\/S\/D|\bSpace (holds|chooses)\b|Press E\b|Shift:/, `no key words in the status card (${r1.card})`);
  assert.equal(r1.cap, 'X', 'the information card\'s key cap names X, the controller\'s button for the information shown');
  // a key brings back the keys' words
  await page.keyboard.press('Shift');
  await page.waitForTimeout(800);
  const r2 = report.keysAgain = await read();
  assert.match(r2.guide, /Press S to draw the chosen limb in/, `the keys' line after a key (${r2.guide})`);
  assert.match(r2.space, /W\/A\/S\/D move your/, `the keys' limb line after a key (${r2.space})`);
  assert.equal(r2.cap, 'R', 'and the card\'s key cap R');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 1));
} catch (error) {
  console.log(JSON.stringify(report, null, 1));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

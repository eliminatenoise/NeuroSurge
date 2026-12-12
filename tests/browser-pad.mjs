// A controller can do what the keys do (ns-gamepad, ns-app, ns-text SHELL.padMenu; tests/gamepad-turn.test.mjs checks
// the pure parts). An emulated standard controller (navigator.getGamepads replaced before the game's code runs; 17
// buttons, 4 axes) at 1280x720 in Full. Before, no button turned all four limbs (the keyboard's double Space, the touch
// Turn button), the d-pad left the focus on Resume on the pause page and only A, B and Menu did anything there (all
// three played on), and the pause page named no controller button. Now:
//  - a press of the right stick (R3) turns every limb once, as a double tap of Space does; held, the turn goes on, and
//    it stops once the stick is let go; the view does not move with it;
//  - X steps the information level (read, more, off), as R does;
//  - Menu opens the pause page, which then names the controller's buttons (the turn, the information level, its own
//    d-pad) and Resume names the buttons that play on; the d-pad walks the page's controls, A ticks the tick box it is
//    on (and A again unticks it), the walk goes past the closed View tutorial and round both ways, and A on Resume plays
//    on;
//  - a key pressed afterwards brings back the keyboard's groups on the pause page.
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
const errors = [];
const report = { errors };
const failures = [];
const check = (ok, words) => { if (!ok) failures.push(words); return ok; };
let browser;

// the emulated controller: window.__padSet(index, value) presses or lets go of a button
const emulatePad = () => {
  const pad = { id: 'Emulated standard controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__padSet = (i, v) => { pad.buttons[i] = { pressed: v > 0.5, touched: v > 0, value: v }; };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value() { pad.timestamp = performance.now(); return [pad, null, null, null]; } });
};

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(emulatePad);
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ done: [], hidden: true })); } catch { /* none */ } });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
  await page.bringToFront();
  await page.waitForTimeout(2000);
  const state = () => page.evaluate(() => {
    const s = window.__nsQA.inspect();
    const find = (o, depth = 0) => { if (!o || typeof o !== 'object' || depth > 5) return null; if (o.dance && o.dance.limbs) return o.dance; for (const v of Object.values(o)) { const f = find(v, depth + 1); if (f) return f; } return null; };
    const d = find(s.out) || find(s.state);
    const shell = document.querySelector('#ns-shell-root');
    return { mode: s.shell.mode, read: document.querySelector('#ns-app').dataset.nsRead, pad: s.gamepad,
      dirs: d ? Object.values(d.limbs).map(l => l.dir).join(',') : null, active: d ? Boolean(d.active) : null,
      look: s.controls ? [s.controls.yaw, s.controls.pitch].map(v => Math.round(v * 1e4) / 1e4).join(',') : null,
      focus: document.activeElement && shell.contains(document.activeElement) ? `${document.activeElement.tagName} ${(document.activeElement.textContent || document.activeElement.getAttribute('aria-label') || '').trim().slice(0, 30)}` : null,
      padMenu: Boolean(shell.querySelector('[data-ns-pad-menu]:not([hidden])')), shellText: shell.innerText };
  });
  const set = (i, v) => page.evaluate(([i, v]) => window.__padSet(i, v), [i, v]);
  const press = async (i, ms = 120) => { await set(i, 1); await page.waitForTimeout(ms); await set(i, 0); await page.waitForTimeout(350); };
  const s0 = await state();
  report.start = { pad: s0.pad, dirs: s0.dirs, read: s0.read };
  assert.ok(s0.pad && s0.pad.connected && s0.pad.ready, `the controller is read (${JSON.stringify(s0.pad)})`);
  assert.ok(s0.dirs !== null, 'the turn of the limbs can be read');
  // R3: one turn
  await press(11);
  await page.waitForTimeout(1500);
  const s1 = await state();
  report.r3 = { dirs: s1.dirs, look: [s0.look, s1.look] };
  check(s1.dirs !== s0.dirs, `a press of the right stick turns the limbs (directions ${s0.dirs} -> ${s1.dirs})`);
  check(s1.look === s0.look, `the view does not move with the turn (${s0.look} -> ${s1.look})`);
  // held: the turn goes on until it is let go, then stops
  await page.waitForTimeout(6000);
  const s2 = await state();
  await set(11, 1); await page.waitForTimeout(900);
  const held = await state();
  await page.waitForTimeout(900);
  const held2 = await state();
  await set(11, 0); await page.waitForTimeout(1200);
  const after = await state();
  report.held = { before: s2.active, held: held.active, held2: held2.active, after: after.active };
  check(held.active && held2.active, `held, the turn goes on (${JSON.stringify(report.held)})`);
  check(after.active === false, `let go, the turn stops (${JSON.stringify(report.held)})`);
  // X: the information level
  const reads = [];
  for (let i = 0; i < 3; i++) { await press(2); await page.waitForTimeout(300); reads.push((await state()).read); }
  report.x = reads;
  check(reads.join(',') === 'more,off,read', `X steps the information level as R does (${reads.join(',')})`);
  // Menu: the pause page, naming the controller's buttons
  await press(9);
  await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused', null, { timeout: 8000 });
  await page.waitForTimeout(800);
  const p0 = await state();
  report.pause = { focus: [p0.focus], padMenu: p0.padMenu };
  check(p0.padMenu, 'the pause page shows the controller\'s groups');
  check(/\bR3\b/.test(p0.shellText) && /\bX\b/.test(p0.shellText) && /D-pad/.test(p0.shellText) && /Resume \(Menu or B\)/.test(p0.shellText), 'the pause page names R3 for the turn, X for the information level, the d-pad for the page and Menu or B for Resume');
  check(!/\bShift\b|Tap twice|Capture mouse\b.*look with each mouse/.test(p0.shellText.split('Settings')[0]), 'the controller\'s groups name no key');
  // the d-pad walks the page's controls; A ticks a tick box and unticks it
  let box = null;
  for (let i = 0; i < 24 && !box; i++) {
    await press(13);
    const f = (await state()).focus;
    report.pause.focus.push(f);
    if (f && /^INPUT/.test(f) && await page.evaluate(() => document.activeElement.type === 'checkbox')) box = f;
  }
  check(new Set(report.pause.focus).size >= 3, `the d-pad moves the focus from control to control (${report.pause.focus.slice(0, 6).join(' | ')})`);
  check(Boolean(box), 'the d-pad reaches a tick box');
  if (box) {
    const ticked = () => page.evaluate(() => document.activeElement.checked);
    const t0 = await ticked();
    await press(0); const t1 = await ticked();
    await press(0); const t2 = await ticked();
    report.pause.tick = [t0, t1, t2];
    check(t1 === !t0 && t2 === t0, `A ticks the tick box and A again unticks it (${t0} -> ${t1} -> ${t2})`);
    check((await state()).mode === 'paused', 'A on a tick box leaves the pause page open');
  }
  // the walk goes on past View tutorial (the tutorial's buttons inside it have boxes but take no focus while it is
  // closed) to the last control and round to Resume; back from Resume it reaches the last control and then View tutorial
  const round = [];
  for (let i = 0; i < 30; i++) { await press(13); const f = (await state()).focus; round.push(f); if (f && /Resume/.test(f)) break; }
  report.pause.round = round;
  check(round.some(f => /^SUMMARY/.test(f || '')) && /Resume/.test(round.at(-1) || ''), `the d-pad goes on past View tutorial and round to Resume (${round.join(' | ')})`);
  await press(12); const last = (await state()).focus;
  await press(12); const beforeLast = (await state()).focus;
  report.pause.back = [last, beforeLast];
  check(Boolean(last) && !/Resume/.test(last) && /^SUMMARY/.test(beforeLast || ''), `back from Resume the d-pad reaches the last control and then View tutorial (${last} | ${beforeLast})`);
  // back up to Resume, and A plays on
  for (let i = 0; i < 30; i++) { const f = (await state()).focus; if (f && /Resume/.test(f)) break; await press(12); }
  report.pause.resumeFocus = (await state()).focus;
  check(/Resume/.test(report.pause.resumeFocus || ''), `the d-pad comes back to Resume (${report.pause.resumeFocus})`);
  await press(0);
  try { await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing', null, { timeout: 5000 }); report.pause.resumed = true; } catch { report.pause.resumed = false; }
  check(report.pause.resumed, 'A on Resume plays on');
  // a key pressed afterwards brings back the keyboard's groups
  await page.mouse.move(640, 360);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused', null, { timeout: 8000 });
  await page.waitForTimeout(600);
  const k = await state();
  report.keys = { padMenu: k.padMenu };
  check(!k.padMenu && /Resume \(Esc\)/.test(k.shellText) && /\bShift\b/.test(k.shellText), 'after a key the pause page shows the keyboard\'s groups and Resume (Esc)');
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

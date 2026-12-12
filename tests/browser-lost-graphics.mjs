// Run with Node and Playwright. Use NS_PLAYWRIGHT_MODULE and NS_CHROMIUM for an existing local installation.
// Needs WebGL on a phone page, so a real graphics card is best (NS_ANGLE=vulkan); the test says so when the page
// could not make a WebGL context. NS_TEST_ROOT serves another copy of the game; NS_SHOT_DIR, when set, keeps a picture
// of the box.
//
// A phone whose WebGL context is lost during play (WEBGL_lose_context here; on a phone the system takes the graphics
// back, often to free memory). The game goes on drawing in software for the time being. Before, only the small link
// "Choose game graphics" came, at once, with no word of what had happened. The link still comes at once, and now:
//  1. lost and not back: for a few seconds no box; then one sentence, and a box whose first button starts the game
//     again with software drawing (one tap) and whose second keeps playing; the box leaves the keyboard focus where
//     it was, so Space or Enter pressed for the game does not press its first button and start the game anew;
//  2. back within the few seconds: no box;
//  3. the one tap: the game starts again with software drawing.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const game = `http://${host}/scene/example/preview.html?edition=lite`;
const timeout = 240_000;
const angle = process.env.NS_ANGLE;
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const LOST_WORDS = 'WebGL stopped working on this device.';
let browser;
try {
  const args = ['--disable-background-networking'];
  if (angle) args.push(`--use-angle=${angle}`);
  if (angle === 'swiftshader') args.push('--enable-unsafe-swiftshader');
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const errors = [];
  const report = {};
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: ANDROID });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(game, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
    assert.equal(await page.evaluate(() => document.querySelector('#ns-app').dataset.nsPhase), 'playing');
    await page.waitForTimeout(1500);
    return page;
  };
  // WEBGL_lose_context on the game's own context; false when the page draws without WebGL.
  const lose = page => page.evaluate(() => {
    const canvas = document.querySelector('#ns-canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const tool = gl && gl.getExtension('WEBGL_lose_context');
    if (!tool) return false;
    window.__testLose = tool;
    tool.loseContext();
    return true;
  });
  const look = page => page.evaluate(() => {
    const shown = e => { if (!e) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.closest('[hidden]') && s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const box = document.querySelector('#ns-start-options');
    return {
      box: shown(box),
      message: document.querySelector('#ns-start-message').textContent,
      buttons: [...box.querySelectorAll('button')].filter(shown).map(b => ({ text: b.textContent, height: Math.round(b.getBoundingClientRect().height),
        inside: (r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)(b.getBoundingClientRect()) })),
      focus: document.activeElement && (document.activeElement.tagName === 'BUTTON' ? document.activeElement.textContent : document.activeElement.tagName),
      link: shown(document.querySelector('#ns-compact-recovery')),
      phase: document.querySelector('#ns-app').dataset.nsPhase,
      software: Boolean(document.querySelector('canvas[data-ns-software-surface]')),
    };
  });

  // 1. Lost, and not back.
  let page = await open();
  let navigations = 0;
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++; });
  assert.equal(await lose(page), true, 'the phone page made no WebGL context: run with a graphics card (NS_ANGLE=vulkan)');
  await page.waitForTimeout(2500);
  report.early = await look(page);
  assert.equal(report.early.box, false, 'no box within the first seconds');
  assert.equal(report.early.link, true, 'the small link at once, as on every device');
  assert.equal(report.early.phase, 'playing');
  assert.equal(report.early.software, true, 'the game goes on drawing in software meanwhile');
  await page.waitForFunction(() => !document.querySelector('#ns-start-options').hidden, null, { timeout: 10_000 });
  report.lost = await look(page);
  if (process.env.NS_SHOT_DIR) await page.screenshot({ path: resolve(process.env.NS_SHOT_DIR, 'lost-graphics.png') });
  assert.equal(report.lost.message, LOST_WORDS);
  assert.deepEqual(report.lost.buttons.map(b => b.text), ['Start with software drawing', 'Keep playing']);
  assert.ok(report.lost.buttons.every(b => b.height >= 44 && b.inside), JSON.stringify(report.lost.buttons));
  assert.ok(!report.lost.buttons.some(b => b.text === report.lost.focus), 'no button of the box takes the focus: ' + report.lost.focus);
  assert.equal(report.lost.link, true, 'the link to the graphics choice stays');
  assert.equal(report.lost.phase, 'playing');
  // Game keys pressed on a keyboard while the box is shown go to the game, not to the box's buttons.
  for (const key of ['Space', 'Enter']) await page.keyboard.press(key);
  await page.waitForTimeout(3000);
  report.keys = { navigations, ...(await look(page)) };
  assert.equal(report.keys.navigations, 0, 'a game key started the game anew');
  assert.equal(report.keys.box, true);
  assert.equal(report.keys.phase, 'playing');
  await page.getByRole('button', { name: 'Keep playing', exact: true }).tap();
  report.kept = await look(page);
  assert.equal(report.kept.box, false);
  assert.equal(report.kept.phase, 'playing');
  await page.context().close();

  // 2. Back within the few seconds: nothing.
  page = await open();
  assert.equal(await lose(page), true);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__testLose.restoreContext());
  await page.waitForTimeout(7000);
  report.restored = await look(page);
  assert.equal(report.restored.box, false);
  assert.equal(report.restored.phase, 'playing');
  assert.equal(report.restored.software, false, 'WebGL draws again');
  await page.context().close();

  // 3. The one tap.
  page = await open();
  assert.equal(await lose(page), true);
  await page.waitForFunction(() => !document.querySelector('#ns-start-options').hidden, null, { timeout: 10_000 });
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() }),
    page.getByRole('button', { name: 'Start with software drawing', exact: true }).tap(),
  ]);
  await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app')?.dataset.nsPhase));
  report.again = await page.evaluate(() => ({ phase: document.querySelector('#ns-app').dataset.nsPhase, backend: window.__nsDrawingBackend, profile: window.__nsGraphicsProfile, search: location.search }));
  assert.deepEqual(report.again, { phase: 'playing', backend: 'canvas', profile: 'compact', search: '?edition=lite' });
  await page.context().close();

  console.log(JSON.stringify({ chromium: browser.version(), report, errors }));
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

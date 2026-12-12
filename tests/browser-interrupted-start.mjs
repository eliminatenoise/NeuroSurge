// Run with Node and Playwright. Use NS_PLAYWRIGHT_MODULE and NS_CHROMIUM for an existing local installation.
// Uses an owned loopback server; the one game started here uses Software drawing, so the software GPU is enough:
// NS_ANGLE=swiftshader. NS_TEST_ROOT serves another copy of the game. NS_SHOT_DIR, when set, keeps a picture of each
// start page.
//
// A start that did not finish (the page was closed without being left in the ordinary way: a crash, or the system
// closing the tab to free memory) leaves its mark, and the next load shows the start page instead of starting. On a
// phone or tablet the start page says in one sentence what happened, offers the lightest start first (software
// drawing: every setting but detailed graphics loads the same data on a handheld, so only the drawing differs) and
// says which uses less memory. Every choice a phone had is still offered. At 320x568, 360x640 and 390x844 every button
// is at least 44 px high, nothing is cut off and the page does not scroll sideways. A desktop's start page is as it was.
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
const shots = process.env.NS_SHOT_DIR || '';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const PHONE_WORDS = 'The last start did not finish, perhaps because this device ran short of memory. Software drawing uses less memory than WebGL.';
const SOFTWARE = 'Start with software drawing', WEBGL = 'Start with lightweight WebGL', DETAILED = 'Start with detailed graphics';
let browser;
try {
  const args = ['--disable-background-networking'];
  if (angle) args.push(`--use-angle=${angle}`);
  if (angle === 'swiftshader') args.push('--enable-unsafe-swiftshader');
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const errors = [];
  const report = {};
  // The page as the mark of an unfinished start leaves it: the mark is in the tab's storage when the page loads.
  const open = async (device, profile) => {
    const context = await browser.newContext(device);
    await context.addInitScript(profile => {
      if (sessionStorage.getItem('test.marked')) return;
      sessionStorage.setItem('test.marked', '1');
      sessionStorage.setItem('neurosurge.classic-start.v1', JSON.stringify({ at: Date.now(), profile }));
    }, profile);
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(game, { waitUntil: 'domcontentloaded' });
    await page.locator('#ns-start-options').waitFor();
    return page;
  };
  const look = page => page.evaluate(() => {
    const box = document.querySelector('#ns-start-options');
    const rect = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
    const inside = r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
    const buttons = [...box.querySelectorAll('button')].filter(b => !b.hidden);
    return {
      viewport: [innerWidth, innerHeight],
      message: document.querySelector('#ns-start-message').textContent,
      detailShown: !document.querySelector('#ns-start-detail').hidden,
      buttons: buttons.map(b => ({ text: b.textContent, ...rect(b), inside: inside(rect(b)),
        // a label cut short inside its button
        cut: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 })),
      box: { ...rect(box), inside: inside(rect(box)), cut: box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1 },
      message_inside: inside(rect(document.querySelector('#ns-start-message'))),
      sideways: document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth,
      focus: document.activeElement && document.activeElement.textContent,
      started: window.__nsDrawingBackend ?? null,
    };
  });

  // 1. Handhelds at three sizes, with the setting each would have started with by itself.
  for (const [name, ua, width, height, profile] of [
    ['iphone-320x568', IPHONE, 320, 568, 'software'], ['android-360x640', ANDROID, 360, 640, 'compact'], ['iphone-390x844', IPHONE, 390, 844, 'software']
  ]) {
    const page = await open({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ua }, profile);
    const seen = report[name] = await look(page);
    if (shots) await page.screenshot({ path: resolve(shots, `interrupted-start-${name}.png`) });
    assert.equal(seen.started, null, name + ': nothing starts by itself');
    assert.equal(seen.message, PHONE_WORDS, name);
    assert.equal(seen.detailShown, false, name);
    assert.deepEqual(seen.buttons.map(b => b.text), [SOFTWARE, WEBGL, DETAILED], name + ': the lightest start first, every choice kept');
    for (const b of seen.buttons) {
      assert.ok(b.height >= 44, `${name}: "${b.text}" is ${b.height} px high`);
      assert.ok(b.inside, `${name}: "${b.text}" is cut off by the screen`);
      assert.equal(b.cut, false, `${name}: "${b.text}" is cut short`);
    }
    assert.ok(seen.box.inside && !seen.box.cut && seen.message_inside, name + ': the start page is cut off');
    assert.equal(seen.sideways, false, name + ': the page scrolls sideways');
    assert.equal(seen.focus, SOFTWARE, name);
    if (name === 'iphone-390x844') {
      // The first choice starts the game with software drawing, in place.
      await page.getByRole('button', { name: SOFTWARE, exact: true }).tap();
      await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
      report.started = await page.evaluate(() => ({ phase: document.querySelector('#ns-app').dataset.nsPhase, backend: window.__nsDrawingBackend, profile: window.__nsGraphicsProfile, search: location.search }));
      assert.deepEqual(report.started, { phase: 'playing', backend: 'canvas', profile: 'compact', search: '?edition=lite' });
    }
    await page.context().close();
  }

  // 2. A desktop is as it was: the setting it used named, the usual order, the focus on the lightweight WebGL.
  const page = await open({ viewport: { width: 1600, height: 900 } }, 'standard');
  report.desktop = await look(page);
  if (shots) await page.screenshot({ path: resolve(shots, 'interrupted-start-desktop.png') });
  assert.equal(report.desktop.message, 'The previous game start did not finish. It used detailed graphics. Choose a setting to try again.');
  assert.deepEqual(report.desktop.buttons.map(b => b.text), [WEBGL, SOFTWARE, DETAILED]);
  assert.equal(report.desktop.focus, WEBGL);
  await page.context().close();

  console.log(JSON.stringify({ chromium: browser.version(), report, errors }));
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

// Run with Node and Playwright. Use NS_PLAYWRIGHT_MODULE and NS_CHROMIUM for an existing local installation.
// Uses an owned loopback server and the regular game URL. Every game start here is Software drawing, so the software
// GPU is enough: NS_ANGLE=swiftshader. NS_TEST_ROOT serves another copy of the game.
//
// The graphics choice is taken out of the visible address when the game starts. This checks, in a real browser, that
// the choice is still the one in use after a reload, after a reload in the middle of loading and after "Try again"
// on the loading page, that none of these is reported as a failed start, and that a fresh visit starts from the
// device's own default again.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler, HOST } from '../serve-local.mjs';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const pack = '/lite/mobile-packs/fullbody.nspack';
const allowedHosts = new Set();
const serve = createHandler({ root, allowedHosts });
let refuse = 0, refused = 0;
const server = createServer((req, res) => {
  if (refuse > 0 && allowedHosts.has(req.headers.host) && req.method === 'GET' && req.url.split('?')[0] === pack) {
    refuse--; refused++;
    res.writeHead(503, { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' }).end('Busy');
  } else {
    void serve(req, res);
  }
});
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const game = `http://${host}/scene/example/preview.html`;
const timeout = 240_000;
const angle = process.env.NS_ANGLE;
let browser;
try {
  const args = ['--disable-background-networking'];
  if (angle) args.push(`--use-angle=${angle}`);
  if (angle === 'swiftshader') args.push('--enable-unsafe-swiftshader');
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(timeout);
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  // What the start page decided, read as soon as the page's own scripts have run.
  const route = () => page.evaluate(() => ({
    search: location.search,
    profile: window.__nsGraphicsProfile ?? null,
    backend: window.__nsDrawingBackend ?? null,
    chooser: !document.querySelector('#ns-start-options').hidden,
    message: document.querySelector('#ns-start-message').textContent,
    link: document.querySelector('#ns-software-link').textContent,
    how: performance.getEntriesByType('navigation')[0]?.type ?? null,
  }));
  const playing = async () => {
    await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
    assert.equal(await page.evaluate(() => document.querySelector('#ns-app').dataset.nsPhase), 'playing');
    // The game says when play is stable; the start page then takes its mark of an unfinished start away.
    await page.waitForFunction(() => sessionStorage.getItem('neurosurge.classic-start.v1') === null);
    assert.equal(await page.evaluate(() => Boolean(document.querySelector('canvas[data-ns-software-surface]'))), true, 'the picture is drawn in software');
  };
  const software = { search: '', profile: 'compact', backend: 'canvas', chooser: false, message: '', link: 'Lightweight WebGL' };
  const report = {};

  // 1. The player's choice, given in the address.
  await page.goto(game + '?graphics=software', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsDrawingBackend !== undefined || !document.querySelector('#ns-start-options').hidden);
  assert.deepEqual(await route(), { ...software, how: 'navigate' });
  await playing();

  // 2. A reload during play: the same drawing, although the address no longer names it.
  await page.reload({ waitUntil: 'domcontentloaded' });
  report.reload = await route();
  assert.deepEqual(report.reload, { ...software, how: 'reload' });

  // 3. A reload in the middle of loading is the player's own doing: no page about a failed start, the same drawing.
  await page.waitForFunction(() => document.querySelector('#ns-app').dataset.nsPhase !== 'playing' && Boolean(window.__nsGuard));
  await page.reload({ waitUntil: 'domcontentloaded' });
  report.early = await route();
  assert.deepEqual(report.early, { ...software, how: 'reload' });
  await playing();

  // 4. A file of the game is refused twice: the loading page stops and offers "Try again". Trying again uses the
  //    same drawing and goes straight to the game.
  refuse = 2;
  await page.reload({ waitUntil: 'domcontentloaded' });
  const alert = page.getByRole('alert').filter({ hasText: 'Loading did not finish.' });
  const again = alert.getByRole('button', { name: 'Try again', exact: true });
  await again.waitFor();
  assert.equal(refused, 2);
  assert.equal((await route()).backend, 'canvas');
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() }),
    again.click(),
  ]);
  await page.waitForLoadState('domcontentloaded');
  report.again = await route();
  assert.deepEqual(report.again, { ...software, how: 'reload' });
  await playing();
  assert.equal(await alert.count(), 0);

  // 5. A fresh visit by a link or a typed address starts from the device's own default (here a desktop: detailed
  //    graphics on WebGL), and the older choice is forgotten. The game itself is not awaited: only the route.
  await page.goto('about:blank');
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  report.fresh = await route();
  assert.deepEqual({ profile: report.fresh.profile, backend: report.fresh.backend, chooser: report.fresh.chooser, how: report.fresh.how },
    { profile: 'standard', backend: 'auto', chooser: false, how: 'navigate' });
  assert.equal(await page.evaluate(() => sessionStorage.getItem('neurosurge.graphics.v1')), null);
  await page.goto('about:blank');

  console.log(JSON.stringify({ chromium: browser.version(), report, refused, errors }));
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

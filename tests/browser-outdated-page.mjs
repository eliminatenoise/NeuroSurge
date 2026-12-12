// Run with Node and Playwright. Use NS_PLAYWRIGHT_MODULE and NS_CHROMIUM for an existing local installation.
// Uses an owned loopback server and the regular game URL in Software drawing, so the software GPU is enough:
// NS_ANGLE=swiftshader. NS_TEST_ROOT serves another copy of the game.
//
// A page the browser kept from before a new version was published names a program file that is no longer there: the
// program's name carries its hash, and publishing replaces it. The server here plays such a browser: its first answers
// for the game page name a program file that does not exist (the page's script policy is fitted to that page, as a
// real older page's is). With the new page behind it, the page reloads itself once and the game starts. Without it,
// the page reloads once, not again, and then says in plain words what to do, with a button that does it. The same
// holds in a browser that empties the session storage from one load to the next.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const pagePath = '/scene/example/preview.html';
const html = readFileSync(resolve(root, 'scene/example/preview.html'), 'utf8');
const router = html.match(/(<script type="module" data-game-router="[^"]+">)([\s\S]*?)(<\/script>)/);
const program = router[2].match(/\.\/play-([0-9a-f]{64})\.mjs/);
assert.ok(program, 'the page names its program file');
const sha = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
// The same page, naming a program file that is not there.
const goneInline = router[2].split(program[1]).join('0'.repeat(64));
const outdated = html.replace(router[0], () => router[1] + goneInline + router[3]).replace(sha(router[2]), () => sha(goneInline));
assert.notEqual(outdated, html);

const allowedHosts = new Set();
const serve = createHandler({ root, allowedHosts });
let stale = 0;                 // how many more navigations get the outdated page
const log = { documents: 0, pageFetches: 0, missing: 0 };
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (allowedHosts.has(req.headers.host) && req.method === 'GET' && path === pagePath) {
    if (req.headers['sec-fetch-dest'] === 'document') log.documents++; else log.pageFetches++;
    // A navigation takes up the outdated page; the page's own request past the cache tells what the server holds now.
    const old = stale > 0;
    if (old && req.headers['sec-fetch-dest'] === 'document') stale--;
    if (old) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(outdated);
      return;
    }
  }
  if (/^\/scene\/example\/play-0{64}\.mjs$/.test(path)) log.missing++;
  void serve(req, res);
});
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const game = `http://${host}${pagePath}?graphics=software`;
const timeout = 240_000;
const angle = process.env.NS_ANGLE;
const OUT_OF_DATE = 'This page is out of date. Reload it.';
let browser;
try {
  const args = ['--disable-background-networking'];
  if (angle) args.push(`--use-angle=${angle}`);
  if (angle === 'swiftshader') args.push('--enable-unsafe-swiftshader');
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const errors = [];
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(timeout);
    page.on('pageerror', error => errors.push(String(error)));
    return page;
  };
  const report = {};
  const chooser = page => page.evaluate(() => {
    const box = document.querySelector('#ns-start-options'), small = document.querySelector('#ns-start-detail');
    return {
      shown: !box.hidden,
      message: document.querySelector('#ns-start-message').textContent,
      detail: small && !small.hidden ? small.textContent : null,
      buttons: [...box.querySelectorAll('button')].filter(b => !b.hidden).map(b => ({ text: b.textContent, height: Math.round(b.getBoundingClientRect().height) })),
      focus: document.activeElement && document.activeElement.textContent,
      phase: document.querySelector('#ns-app').dataset.nsPhase || null,
    };
  });
  const playingOrChooser = page => page.waitForFunction(() => document.querySelector('#ns-app').dataset.nsPhase === 'playing'
    || (!document.querySelector('#ns-start-options').hidden && document.querySelector('#ns-start-message').textContent !== ''));

  // 1. The new page is behind the reload: the page reloads itself once and the game starts.
  stale = 1; Object.assign(log, { documents: 0, pageFetches: 0, missing: 0 });
  let page = await open();
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app').dataset.nsPhase === 'playing'
    || !document.querySelector('#ns-start-options').hidden);
  report.newPage = { ...log, chooser: await chooser(page) };
  assert.equal(report.newPage.chooser.shown, false, 'no message: ' + report.newPage.chooser.message);
  assert.equal(report.newPage.chooser.phase, 'playing');
  assert.equal(log.missing, 1, 'the missing program file was asked for once');
  assert.equal(log.documents, 2, 'the page was loaded twice: the outdated one and the new one');
  assert.equal(await page.evaluate(() => window.__nsDrawingBackend), 'canvas', 'the reload kept the graphics the address chose');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('neurosurge.outdated-page.v1')), null, 'the note goes once the program has come');
  await page.close();

  // 2. The server still holds the outdated page: one reload, never a second, then the message and its button.
  stale = Infinity; Object.assign(log, { documents: 0, pageFetches: 0, missing: 0 });
  page = await open();
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  await playingOrChooser(page);
  await page.waitForTimeout(6000); // time enough for a reload that should not come
  report.oldPage = { ...log, chooser: await chooser(page) };
  assert.equal(log.documents, 2, 'exactly one reload by itself');
  assert.equal(log.missing, 2);
  assert.equal(report.oldPage.chooser.shown, true);
  assert.equal(report.oldPage.chooser.message, OUT_OF_DATE);
  assert.equal(report.oldPage.chooser.detail, 'HTTP 404');
  assert.deepEqual(report.oldPage.chooser.buttons.map(b => b.text), ['Reload']);
  assert.ok(report.oldPage.chooser.buttons.every(b => b.height >= 44));
  assert.equal(report.oldPage.chooser.focus, 'Reload');
  // The new version arrives; the button loads it.
  stale = 0;
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() }),
    page.getByRole('button', { name: 'Reload', exact: true }).click(),
  ]);
  await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
  report.afterButton = { ...log, chooser: await chooser(page) };
  assert.equal(report.afterButton.chooser.phase, 'playing');
  assert.equal(report.afterButton.chooser.shown, false);
  await page.close();

  // 3. A browser that keeps no session storage from one load to the next: still one reload by itself, not more.
  stale = Infinity; Object.assign(log, { documents: 0, pageFetches: 0, missing: 0 });
  page = await open();
  await page.addInitScript(() => { try { sessionStorage.clear(); } catch { /* no storage */ } });
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  await playingOrChooser(page);
  await page.waitForTimeout(6000);
  report.noKeptStorage = { ...log, chooser: await chooser(page) };
  assert.equal(log.documents, 2, 'exactly one reload by itself, although the note was gone after it');
  assert.equal(report.noKeptStorage.chooser.message, OUT_OF_DATE);
  assert.deepEqual(report.noKeptStorage.chooser.buttons.map(b => b.text), ['Reload']);
  await page.close();

  console.log(JSON.stringify({ chromium: browser.version(), report, errors }));
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

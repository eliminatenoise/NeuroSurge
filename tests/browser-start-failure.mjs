// Run with Node and Playwright. Use NS_PLAYWRIGHT_MODULE and NS_CHROMIUM for an existing local installation.
// Uses an owned loopback server and the regular game URL in Software drawing, so the software GPU is enough:
// NS_ANGLE=swiftshader. NS_TEST_ROOT serves another copy of the game.
//
// What a player reads when the game cannot start: plain words, the technical reason in small print, buttons that
// look like buttons, and a loading bar that does not go on saying "Building" under "Loading did not finish.".
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler, HOST } from '../serve-local.mjs';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const allowedHosts = new Set();
const serve = createHandler({ root, allowedHosts });
// The file whose requests are answered "503 Service Unavailable" while `refuse` is above zero.
let busy = null, refuse = 0, refused = 0;
const server = createServer((req, res) => {
  if (refuse > 0 && busy && allowedHosts.has(req.headers.host) && req.method === 'GET' && busy.test(req.url.split('?')[0])) {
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
const game = `http://${host}/scene/example/preview.html?graphics=software`;
const timeout = 240_000;
const angle = process.env.NS_ANGLE;
const technical = /\bns:|viewGraph|pelvis anchor|TypeError|undefined/;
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
  const playing = async page => {
    await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
    assert.equal(await page.evaluate(() => document.querySelector('#ns-app').dataset.nsPhase), 'playing');
    assert.equal(await page.evaluate(() => window.__nsDrawingBackend), 'canvas');
  };
  const report = {};

  // 1. The game's program does not arrive (two refusals: the page asks a second time by itself).
  busy = /^\/scene\/example\/play-[0-9a-f]+\.mjs$/; refuse = 2; refused = 0;
  let page = await open();
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  const box = page.locator('#ns-start-options');
  await box.waitFor();
  report.program = await page.evaluate(() => {
    const look = el => { const s = getComputedStyle(el); return { color: s.color, background: s.backgroundColor, border: s.borderTopStyle, height: Math.round(el.getBoundingClientRect().height) }; };
    const small = document.querySelector('#ns-start-detail');
    return {
      message: document.querySelector('#ns-start-message').textContent,
      detail: small && !small.hidden ? small.textContent : null,
      detailSize: small ? parseFloat(getComputedStyle(small).fontSize) : null,
      messageSize: parseFloat(getComputedStyle(document.querySelector('#ns-start-message')).fontSize),
      buttons: [...document.querySelectorAll('#ns-start-options button')].filter(b => !b.hidden).map(b => ({ text: b.textContent, ...look(b) })),
      focus: document.activeElement && document.activeElement.id,
    };
  });
  assert.equal(refused, 2);
  assert.equal(report.program.message, 'Loading did not finish. Check your connection, then try again.');
  assert.doesNotMatch(report.program.message, /HTTP|503/);
  assert.equal(report.program.detail, 'HTTP 503');
  assert.ok(report.program.detailSize < report.program.messageSize, 'the technical reason is in small print');
  assert.deepEqual(report.program.buttons.map(b => b.text),
    ['Try again', 'Start with lightweight WebGL', 'Start with software drawing', 'Start with detailed graphics']);
  for (const b of report.program.buttons) {
    // the browser's own button: grey (239, 239, 239) with an "outset" border and black words
    assert.notEqual(b.background, 'rgb(239, 239, 239)', b.text);
    assert.notEqual(b.border, 'outset', b.text);
    assert.notEqual(b.color, 'rgb(0, 0, 0)', b.text);
    assert.ok(b.height >= 44, b.text);
  }
  assert.equal(report.program.focus, 'ns-retry-download');
  // "Try again" asks for the program again in place and starts the game with the same drawing.
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await playing(page);
  assert.equal(await box.isHidden(), true);
  await page.close();

  // 2. An anatomy file does not arrive: the loading page stops. Its small print names the file, in the panel's own
  //    typeface, and the bar under it says "Stopped".
  busy = /^\/lite\/mobile-packs\/fullbody\.nspack$/; refuse = 2; refused = 0;
  page = await open();
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  const alert = page.getByRole('alert').filter({ hasText: 'Loading did not finish.' });
  const again = alert.getByRole('button', { name: 'Try again', exact: true });
  await again.waitFor();
  report.anatomy = await page.evaluate(() => {
    const panel = document.querySelector('.ns-load-fail'), small = panel.querySelector('.ns-load-fail-detail');
    return {
      lines: [...panel.querySelectorAll('p')].map(p => p.textContent),
      detailFont: small ? getComputedStyle(small).fontFamily : null,
      titleFont: getComputedStyle(panel.querySelector('.ns-load-fail-title')).fontFamily,
      bar: [...document.querySelectorAll('.ns-load .ns-load-word')].map(w => w.textContent),
      stopped: [...document.querySelectorAll('.ns-load')].map(b => b.classList.contains('ns-load-stopped')),
    };
  });
  assert.equal(refused, 2);
  assert.deepEqual(report.anatomy.lines, ['Loading did not finish.', 'Check your connection, then try again.',
    'A file of the game did not arrive (fullbody: HTTP 503).']);
  assert.doesNotMatch(await alert.innerText(), technical);
  assert.doesNotMatch(report.anatomy.detailFont, /mono|Menlo|Consolas/i);
  assert.equal(report.anatomy.detailFont, report.anatomy.titleFont);
  assert.deepEqual(report.anatomy.bar, ['Stopped']);
  assert.deepEqual(report.anatomy.stopped, [true]);
  assert.deepEqual(await alert.getByRole('button').allTextContents(), ['Try again']);
  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() }),
    again.click(),
  ]);
  await playing(page);
  assert.equal(await alert.count(), 0);
  await page.close();

  console.log(JSON.stringify({ chromium: browser.version(), report, errors }));
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

// Run with Node and Playwright. Use NS_PLAYWRIGHT_MODULE and NS_CHROMIUM for an existing local installation.
// Uses an owned loopback server and the regular game URL in Software drawing, so the software GPU is enough:
// NS_ANGLE=swiftshader. NS_TEST_ROOT serves another copy of the game; NS_SHOT_DIR, when set, keeps a picture of the
// sentence.
//
// A browser too old to parse the game's module used to show nothing but the loading bar. The page's classic script
// now shows one sentence when the module cannot start, and never when it is merely slow. The server here serves the
// game page three ways:
//  1. its module with a syntax error, as a browser that cannot parse it sees it: the sentence shows after a few
//     seconds, and nothing else of the page;
//  2. its module as a file of its own that arrives only after 20 s: no sentence at any time, and the game starts;
//  3. as it is: no sentence, and the game starts;
//  4. as it is, but its second half (the module) only after 6 s, as on a slow link, while a script the page did not
//     write raises an error at once: no sentence at any time, and the game starts and is seen;
//  5. (16 December 2026) as it is, but the program file that its module starts with a syntax error, as a browser that
//     knows the 2021 edition of JavaScript but not the 2022 one sees that file: the module runs, the program cannot be
//     parsed, and the load guard shows the same sentence, not "Loading did not finish. Check your connection, then try
//     again.", which a reload cannot mend (ns-load-guard programParseFailed).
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
const pagePath = '/scene/example/preview.html', modulePath = '/scene/example/slow-module.mjs';
const html = readFileSync(resolve(root, 'scene/example/preview.html'), 'utf8');
const router = html.match(/(<script type="module" data-game-router="[^"]+">)([\s\S]*?)(<\/script>)/);
const sha = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
// 1. The module as it is, with one brace too many at its end; the script policy fitted to it.
const broken = router[2] + '\n}';
const brokenPage = html.replace(router[0], () => router[1] + broken + router[3]).replace(sha(router[2]), () => sha(broken));
// 2. The module as a file of its own (the policy allows the page's own files), held back 20 s.
const slowPage = html.replace(router[0], () => `<script type="module" src=".${modulePath.slice('/scene/example'.length)}"></script>`);
const DELAY = 20_000, LATE = 6_000;
// 5. The program file with one brace too many at its end; the module's record of its size and checksum and the script
// policy fitted to it (the module refuses a program whose bytes differ from its record).
const programInfo = router[2].match(/\{file:"\.\/(play-[0-9a-f]{64}\.mjs)",bytes:(\d+),sha256:"([0-9a-f]{64})"\}/);
assert.ok(programInfo, 'the module names the program file, its size and its checksum');
const programPath = '/scene/example/' + programInfo[1];
const program = readFileSync(resolve(root, 'scene/example', programInfo[1]));
const brokenProgram = Buffer.concat([program, Buffer.from('\n}')]);
const programRouter = router[2].replace(programInfo[0], () => `{file:"./${programInfo[1]}",bytes:${brokenProgram.length},sha256:"${createHash('sha256').update(brokenProgram).digest('hex')}"}`);
const programPage = html.replace(router[0], () => router[1] + programRouter + router[3])
  .replace(sha(router[2]), () => sha(programRouter)).replace(sha(program), () => sha(brokenProgram));

const allowedHosts = new Set();
const serve = createHandler({ root, allowedHosts });
let variant = 'as-is';
let moduleAskedAt = null, moduleSentAt = null;
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (allowedHosts.has(req.headers.host) && req.method === 'GET') {
    if (path === pagePath && variant === 'late') {
      const cut = html.indexOf(router[0]);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.write(html.slice(0, cut));
      setTimeout(() => res.end(html.slice(cut)), LATE);
      return;
    }
    if (path === pagePath && variant !== 'as-is') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(variant === 'broken' ? brokenPage : variant === 'program' ? programPage : slowPage);
      return;
    }
    if (path === programPath && variant === 'program') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }).end(brokenProgram);
      return;
    }
    if (path === modulePath) {
      moduleAskedAt = Date.now();
      setTimeout(() => {
        moduleSentAt = Date.now();
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }).end(router[2]);
      }, DELAY);
      return;
    }
  }
  void serve(req, res);
});
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const game = `http://${host}${pagePath}?graphics=software`;
const timeout = 240_000;
const angle = process.env.NS_ANGLE;
const OLD_BROWSER = 'This browser is too old for the game. Update it, or open the page in a current browser.';
let browser;
try {
  const args = ['--disable-background-networking'];
  if (angle) args.push(`--use-angle=${angle}`);
  if (angle === 'swiftshader') args.push('--enable-unsafe-swiftshader');
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const report = {};
  const open = async errors => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(timeout);
    page.on('pageerror', error => errors.push(String(error)));
    // Every moment the sentence is on screen, from the first script on (the page itself keeps no record of it).
    await page.addInitScript(() => {
      window.__testSentenceSeen = [];
      const look = () => {
        const note = document.getElementById('ns-old-browser');
        if (note && !note.hidden && getComputedStyle(note).display !== 'none') window.__testSentenceSeen.push(Math.round(performance.now()));
      };
      new MutationObserver(look).observe(document, { subtree: true, attributes: true, childList: true });
      setInterval(look, 100);
    });
    return page;
  };
  const state = page => page.evaluate(() => {
    const note = document.getElementById('ns-old-browser');
    const shown = e => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0;
    return {
      started: window.__nsModuleStarted === true,
      programStarted: window.__nsProgramStarted === true,
      failPanel: !!document.querySelector('.ns-load-fail'),
      seen: window.__testSentenceSeen.length ? window.__testSentenceSeen[0] : null,
      text: note ? note.textContent : null,
      noteShown: shown(note),
      noteInside: note ? (r => r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)(note.getBoundingClientRect()) : null,
      // what else of the page is on screen
      others: [...document.body.children].filter(e => e !== note && e.tagName !== 'SCRIPT' && shown(e)).map(e => e.id || e.className || e.tagName),
      phase: document.querySelector('#ns-app')?.dataset.nsPhase || null,
    };
  });

  // 1. The module cannot be parsed.
  variant = 'broken';
  let errors = [];
  let page = await open(errors);
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__testSentenceSeen.length > 0, null, { timeout: 15_000 });
  report.broken = { ...(await state(page)), errors: errors.slice() };
  if (process.env.NS_SHOT_DIR) await page.screenshot({ path: resolve(process.env.NS_SHOT_DIR, 'old-browser.png') });
  assert.equal(report.broken.started, false);
  assert.ok(errors.some(e => /SyntaxError/.test(e)), 'the browser reported the module as unparsable');
  assert.equal(report.broken.text, OLD_BROWSER);
  assert.equal(report.broken.noteShown, true);
  assert.equal(report.broken.noteInside, true);
  assert.ok(report.broken.seen >= 2500, 'after a few seconds, not at once: ' + report.broken.seen);
  assert.deepEqual(report.broken.others, [], 'nothing else of the page is shown');
  await page.close();

  // 2. The module arrives only after 20 s: never the sentence, and then the game starts.
  variant = 'slow';
  errors = [];
  page = await open(errors);
  await page.goto(game, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__nsModuleStarted === true, null, { timeout: DELAY + 30_000 });
  await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
  await page.waitForTimeout(4000);
  report.slow = { ...(await state(page)), heldMs: moduleSentAt - moduleAskedAt, errors: errors.slice() };
  assert.ok(report.slow.heldMs >= DELAY - 50, 'the module was held back');
  assert.equal(report.slow.seen, null, 'the sentence showed for a module that was only slow');
  assert.equal(report.slow.phase, 'playing');
  assert.deepEqual(errors, []);
  await page.close();

  // 3. The page as it is.
  variant = 'as-is';
  errors = [];
  page = await open(errors);
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
  await page.waitForTimeout(4000);
  report.asIs = { ...(await state(page)), errors: errors.slice() };
  assert.equal(report.asIs.started, true);
  assert.equal(report.asIs.programStarted, true, 'the program\'s first statement sets its flag');
  assert.equal(report.asIs.seen, null);
  assert.equal(report.asIs.phase, 'playing');
  assert.deepEqual(errors, []);
  await page.close();

  // 4. The page arrives slowly, and another script's error comes first.
  variant = 'late';
  errors = [];
  page = await open(errors);
  await page.addInitScript(() => { setTimeout(() => { throw new Error('an error from a script the page did not write'); }, 500); });
  await page.goto(game, { waitUntil: 'commit' });
  await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app')?.dataset.nsPhase), null, { timeout: LATE + 120_000 });
  await page.waitForTimeout(4000);
  report.late = { ...(await state(page)), errors: errors.slice() };
  assert.ok(errors.some(e => /did not write/.test(e)), 'the other script\'s error was raised');
  assert.equal(report.late.seen, null, 'the sentence showed for a page that was only slow to arrive');
  assert.equal(report.late.phase, 'playing');
  assert.ok(report.late.others.includes('ns-app'), 'the game is seen');
  await page.close();

  // 5. The module runs; the program file it starts cannot be parsed.
  variant = 'program';
  errors = [];
  page = await open(errors);
  await page.goto(game, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__testSentenceSeen.length > 0, null, { timeout: 30_000 });
  report.program = { ...(await state(page)), errors: errors.slice() };
  if (process.env.NS_SHOT_DIR) await page.screenshot({ path: resolve(process.env.NS_SHOT_DIR, 'old-browser-program.png') });
  assert.equal(report.program.started, true, 'the page\'s module ran');
  assert.equal(report.program.programStarted, false, 'none of the program ran');
  assert.ok(errors.some(e => /SyntaxError/.test(e)), 'the browser reported the program as unparsable');
  assert.equal(report.program.text, OLD_BROWSER);
  assert.equal(report.program.noteShown, true);
  assert.equal(report.program.noteInside, true);
  assert.equal(report.program.failPanel, false, 'not "Loading did not finish."');
  assert.deepEqual(report.program.others, [], 'nothing else of the page is shown');
  // and nothing else later: the guard has stopped watching, so no "Loading has stopped." after 20 s either
  await page.waitForTimeout(22_000);
  report.programLater = await state(page);
  assert.equal(report.programLater.failPanel, false);
  assert.deepEqual(report.programLater.others, []);
  assert.equal(report.programLater.noteShown, true);
  await page.close();

  console.log(JSON.stringify({ chromium: browser.version(), report }));
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

// Run with Node and Playwright. Use NS_PLAYWRIGHT_MODULE and NS_CHROMIUM for an existing local installation.
// Uses an owned loopback server. The phone cases draw in software; the desktop case draws the Full game in detail
// (WebGL), which needs a graphics card: NS_ANGLE=vulkan (or the default). NS_TEST_ROOT serves another copy of the game.
//
// On a phone (the lightweight packs) the game takes its Body Worlds stack from the file made when the packs were built
// (packs/COMPACT-LIFT.bin) instead of computing it at the start, which was the longest single step of a phone's start.
// The body is lifted exactly as before. A file that does not match its pin (a copy left from an earlier version) is
// asked for once more past the cache, and when it is still wrong, or missing, the game computes the stack as before and
// plays. A file that has not arrived when the stack is needed (a slow line) is not waited for. The standard packs (a
// desktop's Full game) never ask for the file.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const liftPath = '/packs/COMPACT-LIFT.bin';
const liftBytes = readFileSync(resolve(root, 'packs/COMPACT-LIFT.bin'));
const allowedHosts = new Set();
const serve = createHandler({ root, allowedHosts });
let liftMode = 'right'; // 'right' | 'stale' (other bytes of the same length) | 'missing' | 'late' (answered after 40 s)
const asked = [];
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path === liftPath && allowedHosts.has(req.headers.host)) {
    asked.push(req.headers['cache-control'] || req.headers.pragma || 'default');
    if (liftMode === 'missing') { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    if (liftMode === 'late') { const t = setTimeout(() => { try { res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(liftBytes); } catch { /* gone */ } }, 40_000); res.on('close', () => clearTimeout(t)); return; }
    if (liftMode === 'stale') { const b = Buffer.from(liftBytes); b[b.length >> 1] ^= 1; res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': b.length }).end(b); return; }
  }
  void serve(req, res);
});
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const base = `http://${host}/scene/example/preview.html`;
const timeout = 300_000;
const angle = process.env.NS_ANGLE;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
let browser;
try {
  const args = ['--disable-background-networking'];
  if (angle) args.push(`--use-angle=${angle}`);
  if (angle === 'swiftshader') args.push('--enable-unsafe-swiftshader');
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const errors = [];
  const run = async (url, phone) => {
    const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: IPHONE }
      : { viewport: { width: 1600, height: 900 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(timeout);
    page.on('pageerror', error => errors.push(String(error)));
    asked.length = 0;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app').dataset.nsPhase));
    const r = await page.evaluate(() => {
      const s = window.__nsQA.inspect(), w = s.bodyWorlds || {};
      return { phase: document.querySelector('#ns-app').dataset.nsPhase, profile: window.__nsGraphicsProfile, from: s.features.bodyLiftFrom, rigFrom: s.features.bodyRigFrom,
        buildMs: w.body ? w.body.buildMs : null, body: w.body ? { outer: w.body.outer, intermediate: w.body.intermediate, lifted: w.body.lifted, filled: w.body.filled, unavailable: w.body.unavailable, ends: w.body.ends } : null,
        lift: w.bodyLift ? { applied: w.bodyLift.applied, amount: w.bodyLift.amount, scene: w.bodyLift.scene, note: w.bodyLift.note } : null };
    });
    r.asked = [...asked];
    await ctx.close();
    return r;
  };
  const report = {};
  // 1. A phone, the lightweight packs: the stack comes from the file, asked for once.
  liftMode = 'right';
  report.file = await run(`${base}?edition=lite`, true);
  assert.equal(report.file.phase, 'playing');
  assert.equal(report.file.profile, 'compact');
  assert.equal(report.file.rigFrom, 'file');
  assert.equal(report.file.from, 'file');
  assert.equal(report.file.asked.length, 1, 'the file was asked for once');
  assert.equal(report.file.lift.applied, true);
  assert.equal(report.file.lift.note, null);
  // 2. A copy left from an earlier version: asked for again past the cache, still wrong, so computed; the same body.
  liftMode = 'stale';
  report.stale = await run(`${base}?edition=lite`, true);
  assert.equal(report.stale.phase, 'playing');
  assert.match(report.stale.from, /^computed \(the file does not match its pin\)$/);
  assert.equal(report.stale.asked.length, 2, 'asked for once more, past the cache');
  assert.deepEqual(report.stale.body, report.file.body, 'the same stack');
  assert.deepEqual(report.stale.lift, report.file.lift, 'the same lifted body in the scene');
  // the file spares the computation: the stack is ready in a fraction of the time
  assert.ok(report.file.buildMs * 4 < report.stale.buildMs, `stack from the file ${report.file.buildMs} ms, computed ${report.stale.buildMs} ms`);
  // 3. No file at all: computed, and the game plays.
  liftMode = 'missing';
  report.missing = await run(`${base}?edition=lite`, true);
  assert.equal(report.missing.phase, 'playing');
  assert.match(report.missing.from, /^computed \(HTTP 404\)$/);
  assert.deepEqual(report.missing.lift, report.file.lift);
  // 4. A file that has not come when the stack is needed: not waited for; computed, and the game plays.
  liftMode = 'late';
  const t0 = Date.now();
  report.late = await run(`${base}?edition=lite`, true);
  report.late.seconds = (Date.now() - t0) / 1000;
  assert.equal(report.late.phase, 'playing');
  assert.equal(report.late.from, 'computed (the stack file had not arrived)');
  assert.deepEqual(report.late.lift, report.file.lift);
  assert.ok(report.late.seconds < 40, `played after ${report.late.seconds} s, without waiting for the file`);
  // 5. A desktop's Full game in detail (the standard packs): the file is never asked for; the stack is computed as before.
  liftMode = 'right';
  report.desktop = await run(`${base}?edition=full&graphics=detail`, false);
  assert.equal(report.desktop.phase, 'playing');
  assert.equal(report.desktop.profile, 'standard');
  assert.equal(report.desktop.from, 'computed');
  assert.deepEqual(report.desktop.asked, []);
  assert.equal(report.desktop.lift.applied, true);
  console.log(JSON.stringify({ chromium: browser.version(), report: Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { ...v, body: undefined }])), errors }));
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

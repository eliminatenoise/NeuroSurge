// The electrical map (the M key; DESIGN-DECISIONS section 192) and play. Since 3 December 2026 (dbdad5c, "Control and
// activate limbs directly in first-person play") the game no longer starts the map from play: the M key, its rows and
// its card went, and inspect() no longer reports it. Until then this check turned the map on and off with M through the
// normal game, compared the pictures and followed a volley. It now checks what holds while the map is out of play: M
// starts nothing, the map's nerve data is never fetched, the app root carries no map state, and M changes no camera,
// look or movement and throws no error. The map's modules and their unit checks stay; when the map is put back in play
// its full check belongs here again.
// NS_RAW=1 refuses the pack index. NS_PLAYWRIGHT_MODULE and NS_CHROMIUM can point to a local installation; NS_ANGLE
// selects the graphics back end.
import assert from 'node:assert/strict';
import {captureMouse} from './capture-mouse.mjs';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createHandler, HOST } from '../serve-local.mjs';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
const angle = process.env.NS_ANGLE;
if (angle) args.push(`--use-angle=${angle}`);
if (angle === 'swiftshader') args.push('--enable-unsafe-swiftshader');
const raw = process.env.NS_RAW === '1';
const errors = [];
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(180_000);
  page.on('pageerror', error => errors.push(String(error)));
  const wiringAsked = [];
  page.on('request', r => { if (/ns-wiring-data\.mjs/.test(r.url())) wiringAsked.push(r.url()); });
  page.on('console', m => { if (m.type() === 'error' && /shader|program|WebGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  if (raw) await page.route('**/packs/PACK-INDEX.json', route => route.abort());
  await page.goto(`http://${host}/scene/example/preview.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForURL('**/scene/example/preview.html');
  await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app')?.dataset.nsPhase));
  const inspect = () => page.evaluate(() => {
    const s = window.__nsQA.inspect(), app = document.querySelector('#ns-app');
    return {
      frames: s.frames, healthy: s.phase === 'running' && s.features.bodyRig && !s.placeholder, mode: s.shell.mode,
      emap: s.emap, attr: app.getAttribute('data-ns-emap'), card: document.querySelector('.ns-emap-card') !== null,
      camera: s.camera.pose, look: [s.controls.yaw, s.controls.pitch], joints: s.bodyJointTargets
    };
  });
  const frames = async n => { const from = (await inspect()).frames; await page.waitForFunction(({ from, n }) => window.__nsQA.inspect().frames >= from + n, { from, n }, { polling: 60 }); };

  await captureMouse(page, 800, 450);
  await frames(6);
  const first = await inspect();
  assert.ok(first.healthy);
  assert.equal(first.emap, undefined, 'the map is not reported in play');
  assert.equal(first.attr, null, 'the app root carries no map state');
  assert.equal(first.card, false, 'no map card');
  for (const n of [1, 2]) {
    await page.keyboard.press('KeyM');
    await frames(12);
    const after = await inspect();
    assert.equal(after.mode, 'playing', `M (${n}): still playing`);
    assert.equal(after.emap, undefined, `M (${n}): no map`);
    assert.equal(after.attr, null);
    assert.equal(after.card, false);
    assert.deepEqual(after.camera, first.camera, `M (${n}): no camera change`);
    assert.deepEqual(after.look, first.look, `M (${n}): no look change`);
    assert.deepEqual(after.joints, first.joints, `M (${n}): no movement`);
  }
  assert.equal(wiringAsked.length, 0, 'the nerve data is never fetched');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ raw, frames: (await inspect()).frames, errors, chromium: browser.version() }));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}

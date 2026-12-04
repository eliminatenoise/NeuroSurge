// The brain's turn in ordinary play. Until 3 December 2026 this check pressed the brain's up and down turn arrows. Since
// dbdad5c ("Control and activate limbs directly in first-person play") the brain has no arrows and is turned by a drag
// that starts on it (ns-app DRAG_TURN: degPerPx a CSS pixel; a drag down tilts its top toward you). In Chromium at
// 1600x900 (NS_WIDTH, NS_HEIGHT), the eye view at the start: no turn arrow is shown or taken; a drag down on the brain's
// glass tilts it by the drag's length, and a drag up by as much tilts it back to where it was, without moving the camera
// or the look, without turning the mirror body and without starting a movement; then the right arrow key still steps the
// look to a motor area and the tutorial goes on. A drag down must tilt the brain's top toward you (its pitch grows) and
// a drag up away from you (tests/drag-turn.mjs DRAG_WAY).
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; with
// NS_ANGLE=vulkan the renderer must be Vulkan). NS_RAW=1 refuses the mesh-pack index. NS_BROWSER_CDP can attach to an
// isolated headful Chromium to repeat the landscape test at native 200% page zoom. NS_TOUCH=1 makes the page a touch page
// (NS_WIDTH and NS_HEIGHT for a portrait phone) and drags the brain with a finger; the arrow-key step is then left out.
// NS_SCREENSHOTS=dir saves pictures.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler, HOST } from '../serve-local.mjs';
import { DRAG_TURN } from '../scene/src/ns-app.mjs';
import { setOff, readTurn, findOn, dragBy, DRAG_WAY, turnBy } from './drag-turn.mjs';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const nativeBrowser = process.env.NS_BROWSER_CDP;
const portraitTouch = process.env.NS_TOUCH === '1';
const raw = process.env.NS_RAW === '1';
const viewport = { width: Number(process.env.NS_WIDTH || 1600), height: Number(process.env.NS_HEIGHT || 900) };
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push(`--use-angle=${process.env.NS_ANGLE}`);
const report = { raw, errors: [], assets: { packs: 0, indexesRefused: 0, rawMeshes: 0 } };
const DRAG_PX = 50, near = (a, b, e) => Math.abs(a - b) <= e;
let browser;

try {
  browser = nativeBrowser
    ? await chromium.connectOverCDP(nativeBrowser, { noDefaults: true })
    : await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.browser = browser.version();
  const page = nativeBrowser ? browser.contexts()[0].pages()[0]
    : await browser.newPage({ viewport, isMobile: portraitTouch, hasTouch: portraitTouch });
  await setOff(page);
  page.setDefaultTimeout(30_000);
  await page.bringToFront();
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('response', response => {
    if (!response.ok()) return;
    const path = new URL(response.url()).pathname;
    if (path.endsWith('.nspack')) report.assets.packs++;
    if (path.endsWith('.obj')) report.assets.rawMeshes++;
  });
  if (raw) await page.route('**/packs/PACK-INDEX.json', route => {
    report.assets.indexesRefused++;
    return route.abort();
  });
  const cdp = nativeBrowser || portraitTouch ? await page.context().newCDPSession(page) : null;
  async function screenshot(name) {
    if (!process.env.NS_SCREENSHOTS) return;
    const path = join(process.env.NS_SCREENSHOTS, name + '.png');
    if (!nativeBrowser) return page.screenshot({ path });
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path, Buffer.from(data, 'base64'));
  }
  const advance = async (count = 4) => { const f = (await readTurn(page)).frames; await page.waitForFunction(([f, n]) => window.__nsQA.inspect().frames >= f + n, [f, count]); };
  if (nativeBrowser) {
    await page.goto('about:blank');
    report.beforeZoom = await page.evaluate(() => ({ width: innerWidth, ratio: devicePixelRatio }));
    await page.goto('chrome://settings/appearance', { waitUntil: 'domcontentloaded' });
    const zoom = page.locator('select').filter({ has: page.getByRole('option', { name: '200%', exact: true }) });
    await zoom.selectOption({ label: '200%' });
    assert.equal(await zoom.evaluate(select => select.selectedOptions[0].textContent.trim()), '200%');
  }
  await page.goto(`http://${host}/scene/example/preview.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app')?.dataset.nsPhase));
  await advance();
  const initial = report.initial = await readTurn(page);
  report.renderer = await page.evaluate(() => { const gl = document.querySelector('#ns-canvas').getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null; });
  report.ratio = await page.evaluate(() => devicePixelRatio);
  await screenshot('opening');
  assert.ok(initial.healthy && initial.camera.firstPerson);
  if (process.env.NS_ANGLE === 'vulkan') assert.match(report.renderer, /Vulkan/);
  if (nativeBrowser) {
    assert.ok(report.ratio >= report.beforeZoom.ratio * 1.99);
    assert.ok(initial.viewport[0] <= report.beforeZoom.width * 0.51);
  }
  const [width, height] = initial.viewport;
  if (raw) assert.ok(report.assets.indexesRefused > 0 && report.assets.rawMeshes > 0 && !report.assets.packs);
  else assert.ok(report.assets.packs > 0 && !report.assets.rawMeshes);
  assert.equal(initial.compassArrows, false, 'the game reports no turn arrows');
  assert.deepEqual(initial.arrows, [false, false], 'neither the brain nor the mirror body shows turn arrows');
  assert.notEqual(initial.arrow, true, 'no arrow is taken at the start');
  const guideCount = await page.evaluate(() => document.querySelector('.ns-prompt-count')?.textContent);

  // a place on the brain's own glass, as the game's pick names it, in the upper part of the picture where the brain is
  // (a finger cannot hover: on a touch page the place is found with the mouse, and the drag made with a finger)
  const onGlass = from => findOn(page, /^brain:(glass|outline)$/, { box: [20, 20, width - 20, Math.round(height * 0.6)], near: from });
  async function tilt(name, dir, from) {
    const at = await onGlass(from);
    assert.ok(at, `${name}: a place on the brain's glass`);
    const before = await readTurn(page);
    await dragBy(page, at, 0, dir === 'down' ? DRAG_PX : -DRAG_PX, { touch: portraitTouch ? cdp : null });
    const after = await readTurn(page);
    const [axis, sign] = DRAG_WAY[dir], want = sign * DRAG_PX * DRAG_TURN.degPerPx, turned = turnBy(before.brain[axis], after.brain[axis], axis);
    assert.ok(near(turned, want, 1.5), `${name}: a drag ${dir} of ${DRAG_PX} px turns the brain's ${axis} by ${want} degrees, the drag's way (${before.brain.pitch} -> ${after.brain.pitch})`);
    assert.ok(near(after.brain.yaw, before.brain.yaw, 1e-6), `${name}: and does not turn it sideways`);
    assert.deepEqual(after.mirror, before.mirror, `${name}: the mirror body stays as it was`);
    assert.equal(after.trigger.seq, before.trigger.seq, `${name}: the drag starts no movement`);
    assert.deepEqual(after.camera.position, before.camera.position, `${name}: the brain turns without moving the camera`);
    assert.equal(after.lens, before.lens, `${name}: nor changing the lens`);
    assert.deepEqual(after.look, before.look, `${name}: nor the look`);
    assert.deepEqual(after.arrows, [false, false], `${name}: still no turn arrows`);
    return { at, before, after };
  }
  const down = report.tilted = await tilt('down', 'down', [width / 2, height * 0.2]);
  await screenshot('tilted');
  // and back: a drag up by as much, from the brain's glass again
  const up = report.back = await tilt('back up', 'up', down.at);
  assert.ok(near(up.after.brain.pitch, down.before.brain.pitch, 0.5) && near(up.after.brain.yaw, down.before.brain.yaw, 1e-6), `a drag up by as much tilts it back (${JSON.stringify(up.after.brain)} for ${JSON.stringify(down.before.brain)})`);
  await screenshot('after-turns');

  if (!portraitTouch) {
    // the ordinary keyboard still steps the look to a motor area, and the tutorial goes on
    await page.mouse.move(width - 20, height * 0.45);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.__nsQA.inspect().areaStep?.to);
    await page.waitForFunction(count => parseInt(document.querySelector('.ns-prompt-count')?.textContent, 10) > count,
      parseInt(guideCount, 10), { timeout: 5_000 });
    const aimed = report.aimed = await page.evaluate(() => {
      const state = window.__nsQA.inspect();
      return { step: state.areaStep, front: state.controlTargets.front, guideCount: document.querySelector('.ns-prompt-count')?.textContent };
    });
    assert.equal(aimed.front, `brain:area:${aimed.step.to}`);
    assert.ok(parseInt(aimed.guideCount, 10) > parseInt(guideCount, 10), 'the guide advances after real motor-area progression');
    await screenshot('motor-area');
  }
  assert.deepEqual(report.errors, []);
} finally {
  console.log(JSON.stringify(report, null, 2));
  await browser?.close();
  server.closeAllConnections();
  server.close();
}

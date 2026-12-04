// The mirror body's turn in ordinary play. Until 3 December 2026 this check pressed the green turn arrows of the mirror
// body (and the grey ones of the brain) and checked that no arrow started on the crosshair. Since dbdad5c ("Control and
// activate limbs directly in first-person play") neither has arrows: each is turned by a drag that starts on it (ns-app
// DRAG_TURN: degPerPx a CSS pixel; on the mirror body a drag sideways turns it round, a drag up or down tilts it). In
// Chromium at 1600x900 (NS_WIDTH, NS_HEIGHT), the eye view at the start: no turn arrow is shown, and the crosshair does
// not start on one; a drag down and a drag sideways on the mirror body tilt and turn it by the drags' lengths, and drags
// back by as much bring it back, each without moving the camera or the look, without turning the brain and without
// starting a movement. Each drag must turn it the drag's way (tests/drag-turn.mjs DRAG_WAY): a drag down tilts its top
// toward you, a drag to the right turns its near side to the right.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; with
// NS_ANGLE=vulkan the renderer must be Vulkan). NS_RAW=1 refuses the mesh-pack index. NS_BROWSER_CDP can attach to an
// isolated headful Chromium to repeat the landscape test at native 200% page zoom. NS_TOUCH=1 makes the page a touch page
// (NS_WIDTH and NS_HEIGHT for a portrait phone) and drags the mirror body with a finger. NS_SCREENSHOTS=dir saves
// pictures.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(join(root, 'serve-local.mjs')));
const { DRAG_TURN } = await import(pathToFileURL(join(root, 'scene/src/ns-app.mjs')));
const { setOff, readTurn, findOn, dragBy, DRAG_WAY, turnBy } = await import(pathToFileURL(join(root, 'tests/drag-turn.mjs')));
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
const report = { raw, errors: [], assets: { packs: 0, indexesRefused: 0, rawMeshes: 0 }, turns: [] };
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
  // (a CDP session: a finger's drag on a touch page, and the screenshots of the headful browser)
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
  await page.locator('.ns-keys.ns-ctl').waitFor({ state: 'detached' });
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
  assert.deepEqual(initial.arrows, [false, false], 'neither the brain nor the mirror body shows turn arrows');
  // (the crosshair, which the start bar's click in the middle of the window takes, never starts on an arrow: with none
  // shown none can lie there; the game's own reading at the middle says so too)
  await page.mouse.move(width / 2, height / 2); await page.waitForTimeout(150);
  assert.notEqual((await readTurn(page)).arrow, true, 'the middle of the window does not start on a turn arrow');

  // the mirror body's box on the screen, to look for a place on it (a finger cannot hover: on a touch page the place is
  // found with the mouse, and the drag made with a finger)
  const box = await page.evaluate(() => window.__nsQA.inspect().scene.mirror?.onScreen?.box);
  assert.ok(Array.isArray(box) && box.every(Number.isFinite), 'the mirror body is in the picture');
  const onMirror = from => findOn(page, /^mirror:/, { box: box.map((v, i) => Math.max(10, Math.min(i % 2 ? height - 10 : width - 10, v))), near: from || [(box[0] + box[2]) / 2, box[1] + 0.35 * (box[3] - box[1])], step: 12 });
  async function turn(name, dx, dy, axis) {
    const at = await onMirror();
    assert.ok(at, `${name}: a place on the mirror body`);
    const before = await readTurn(page);
    await dragBy(page, at, dx, dy, { touch: portraitTouch ? cdp : null });
    const after = await readTurn(page);
    const dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up', [wayAxis, sign] = DRAG_WAY[dir];
    assert.equal(wayAxis, axis);
    const want = sign * Math.abs(dx || dy) * DRAG_TURN.degPerPx, turned = turnBy(before.mirror[axis], after.mirror[axis], axis);
    report.turns.push({ name, at, before: before.mirror, after: after.mirror, turned, want });
    assert.ok(near(turned, want, 1.5), `${name}: the drag turns the mirror body's ${axis} by ${want} degrees, the drag's way (${before.mirror[axis]} -> ${after.mirror[axis]})`);
    assert.deepEqual(after.brain, before.brain, `${name}: the brain stays as it was`);
    assert.equal(after.trigger.seq, before.trigger.seq, `${name}: the drag starts no movement`);
    assert.deepEqual(after.camera.position, before.camera.position, `${name}: the camera stays`);
    assert.deepEqual(after.look, before.look, `${name}: the look stays`);
    assert.deepEqual(after.arrows, [false, false], `${name}: still no turn arrows`);
    return after;
  }
  await turn('a drag down', 0, DRAG_PX, 'pitch');
  await screenshot('tilted');
  await turn('a drag up', 0, -DRAG_PX, 'pitch');
  await turn('a drag to the right', DRAG_PX, 0, 'yaw');
  const end = await turn('a drag to the left', -DRAG_PX, 0, 'yaw');
  assert.ok(near(end.mirror.pitch, initial.mirror.pitch, 0.5) && near(end.mirror.yaw, initial.mirror.yaw, 0.5), `the drags back bring the mirror body back (${JSON.stringify(end.mirror)} for ${JSON.stringify(initial.mirror)})`);
  await screenshot('back-to-start');
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  console.log(JSON.stringify(report, null, 2));
  await browser?.close();
  server.closeAllConnections();
  server.close();
}

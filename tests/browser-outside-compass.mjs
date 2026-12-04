// The outside view (key E) and the turn of the brain and the mirror body there. Until 3 December 2026 this check
// projected the turn arrows of both from outside with the real camera and pressed a point on each chevron. Since dbdad5c
// ("Control and activate limbs directly in first-person play") neither has arrows: each is turned by a drag that starts
// on it (ns-app DRAG_TURN, DRAG_TURN_DIRS). In Chromium at 1600x900 (NS_WIDTH, NS_HEIGHT), opened from the start page's
// "Play Full", with the look-follows-pointer setting off: in the view from behind no turn arrow is shown in either set.
// Drags down, up, right and left on the mirror body and then on the brain each turn that item by the drag's length and
// in the drag's own direction (tests/drag-turn.mjs DRAG_WAY), without moving the camera, changing the lens or the look,
// without turning the other item and without starting a movement, and the mirror body is drawn at the turn it reports.
// The four drags bring each item back to where it was, and E then puts the eye camera back exactly where it was before
// the round trip (the camera never shifts by itself).
// Options: NS_BROWSER_CDP attaches to an isolated headful Chromium (its first page) and repeats the check at native 200%
// page zoom; NS_TOUCH=1 makes the page a touch page and drags with a finger (NS_WIDTH and NS_HEIGHT for a portrait
// phone); NS_OBSERVE=1 records the drags and the round trip without asserting them; NS_RESIZE=WxH resizes the window in
// the outside view before the drags, and back before E; NS_RAW=1 refuses the mesh-pack index; NS_SCREENSHOTS=dir saves
// pictures; NS_TEST_ROOT serves another tree. Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as
// for the other browser tests; with NS_ANGLE=vulkan the renderer must be Vulkan).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(process.env.NS_TEST_ROOT || fileURLToPath(new URL('../', import.meta.url)));
const { createHandler, HOST } = await import(pathToFileURL(join(root, 'serve-local.mjs')));
const { DRAG_TURN } = await import(pathToFileURL(join(root, 'scene/src/ns-app.mjs')));
const { setOff, readTurn, findOn, dragBy, DRAG_WAY, turnBy } = await import(pathToFileURL(join(root, 'tests/drag-turn.mjs')));
const allowedHosts = new Set(), server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const native = process.env.NS_BROWSER_CDP;
const touch = process.env.NS_TOUCH === '1';
const baseline = process.env.NS_OBSERVE === '1';
const viewport = { width: Number(process.env.NS_WIDTH || 1600), height: Number(process.env.NS_HEIGHT || 900) };
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push(`--use-angle=${process.env.NS_ANGLE}`);
const report = { errors: [], steps: [], assets: { packs: 0, raw: 0 } };
const DRAG_PX = 50, near = (a, b, e) => Math.abs(a - b) <= e;
let browser;
try {
  browser = native ? await chromium.connectOverCDP(native, { noDefaults: true })
    : await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.browser = browser.version();
  const page = native ? browser.contexts()[0].pages()[0] : await browser.newPage({ viewport, isMobile: touch, hasTouch: touch });
  page.setDefaultTimeout(30_000);
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('response', r => {
    if (!r.ok()) return;
    if (r.url().endsWith('.nspack')) report.assets.packs++;
    if (r.url().endsWith('.obj')) report.assets.raw++;
  });
  if (process.env.NS_RAW === '1') await page.route('**/packs/PACK-INDEX.json', route => route.abort());
  const cd = native || touch ? await page.context().newCDPSession(page) : null;
  if (native) {
    await page.goto('about:blank');
    report.originalViewport = await page.evaluate(() => ({ width: innerWidth, ratio: devicePixelRatio }));
    await page.goto('chrome://settings/appearance');
    const zoom = page.locator('select').filter({ has: page.getByRole('option', { name: '200%', exact: true }) });
    await zoom.selectOption({ label: '200%' });
  }
  async function capture(label) {
    if (!process.env.NS_SCREENSHOTS) return;
    const path = join(process.env.NS_SCREENSHOTS, label + '.png');
    if (!native) return page.screenshot({ path });
    const { data } = await cd.send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path, Buffer.from(data, 'base64'));
  }
  await setOff(page);
  const started = performance.now();
  await page.goto(`http://${host}/START.html`);
  // 24 November 2026 (DESIGN-DECISIONS section 204): GitHub main's start page offers two editions, "Play Full" and "Play
  // Lite" (until then one link, "Play the experimental preview"). This test opens the full edition, the game it checks.
  // As before it runs in a publish tree, whose START.html is main's (NS_TEST_ROOT).
  await page.getByRole('link', { name: 'Play Full', exact: true }).click();
  await page.waitForFunction(() => window.__nsQA?.inspect()?.shell?.mode === 'playing');
  report.readyMs = Math.round(performance.now() - started);
  await page.locator('.ns-keys.ns-ctl').waitFor({ state: 'detached' });
  report.graphics = await page.evaluate(() => {
    const gl = document.querySelector('#ns-canvas').getContext('webgl2'), info = gl.getExtension('WEBGL_debug_renderer_info');
    const s = window.__nsQA.inspect();
    return { renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null, healthy: s.phase === 'running' && s.features.bodyRig && !s.placeholder && !s.qa,
      width: innerWidth, height: innerHeight, ratio: devicePixelRatio };
  });
  assert.ok(report.graphics.healthy);
  if (process.env.NS_ANGLE === 'vulkan') assert.match(report.graphics.renderer, /Vulkan/);
  if (native) assert.ok(report.graphics.ratio >= report.originalViewport.ratio * 1.99);
  const snap = () => readTurn(page);
  const advance = async (n = 4) => {
    const frame = await page.evaluate(() => window.__nsQA.inspect().frames);
    await page.waitForFunction(([f, n]) => window.__nsQA.inspect().frames >= f + n, [frame, n]);
  };
  async function switchView(outside) {
    await page.keyboard.press('e');
    await page.waitForFunction(outside => { const p = window.__nsQA.inspect().camera.pose; return p.thirdPerson === outside && !p.moving; }, outside);
    await advance();
  }
  // (the pointer rests at the window's right edge, on no area: with the setting off a pointer resting on an area starts its
  // movement, and a movement of the neck or the trunk carries the eye view)
  const { width: W, height: H } = report.graphics;
  await page.mouse.move(W - 20, H * 0.45);
  await page.waitForTimeout(600);
  report.eye = await snap();
  assert.ok(report.eye.healthy && report.eye.camera.firstPerson, 'the eye view at the start');
  await switchView(true);
  if (process.env.NS_RESIZE) {
    const [width, height] = process.env.NS_RESIZE.split('x').map(Number);
    await page.setViewportSize({ width, height });
    await page.waitForFunction(([w, h]) => { const c = window.__nsQA.inspect({ arrowTrace: true }).arrowTrace.value.activeCamera; return c.width === w && c.height === h; }, [width, height]);
    await advance(8);
    report.resizedViewport = { width, height };
  }
  report.outside = await snap();
  await capture('outside');
  if (!baseline) {
    assert.ok(report.outside.healthy && report.outside.camera.thirdPerson, 'the view from behind');
    assert.deepEqual(report.outside.arrows, [false, false], 'from outside neither the brain nor the mirror body shows turn arrows');
  }
  const [w, h] = report.outside.viewport;
  for (const item of ['mirror', 'brain']) for (const dir of ['down', 'up', 'right', 'left']) {
    const [axis, sign] = DRAG_WAY[dir], other = item === 'brain' ? 'mirror' : 'brain';
    const at = await findOn(page, item === 'brain' ? /^brain:(glass|outline)$/ : /^mirror:/, { box: [10, 10, w - 10, h - 10], step: 20 });
    const before = await snap();
    const step = { item, dir, axis, at, before: before[item] };
    report.steps.push(step);
    if (!at) { if (baseline) continue; assert.fail(`${item}: a place on it for the drag ${dir}`); }
    const dx = dir === 'right' ? DRAG_PX : dir === 'left' ? -DRAG_PX : 0, dy = dir === 'down' ? DRAG_PX : dir === 'up' ? -DRAG_PX : 0;
    await dragBy(page, at, dx, dy, { touch: touch ? cd : null });
    const after = await snap();
    const want = sign * DRAG_PX * DRAG_TURN.degPerPx, turned = turnBy(before[item][axis], after[item][axis], axis);
    Object.assign(step, { after: after[item], other: after[other], turned, want, drawnMirror: after.drawnMirror });
    if (baseline) continue;
    assert.ok(near(turned, want, 1.5), `${item}, a drag ${dir}: its ${axis} turns by ${want} degrees, the drag's way (${before[item][axis]} -> ${after[item][axis]})`);
    for (const k of Object.keys(before[item])) if (k !== axis) assert.ok(near(after[item][k], before[item][k], 1e-6), `${item}, a drag ${dir}: its ${k} stays`);
    assert.deepEqual(after[other], before[other], `${item}, a drag ${dir}: the ${other} stays as it was`);
    assert.deepEqual(after.camera, before.camera, `${item}, a drag ${dir}: the camera stays`);
    assert.equal(after.lens, before.lens, `${item}, a drag ${dir}: the lens stays`);
    assert.deepEqual(after.look, before.look, `${item}, a drag ${dir}: the look stays`);
    assert.equal(after.trigger.seq, before.trigger.seq, `${item}, a drag ${dir}: the drag starts no movement`);
    assert.deepEqual(after.arrows, [false, false], `${item}, a drag ${dir}: still no turn arrows`);
    if (item === 'mirror') assert.equal(after.drawnMirror[axis + 'Deg'], after.mirror[axis], `the mirror body is drawn at the ${axis} it reports`);
  }
  if (!baseline) {
    const last = report.steps.at(-1);
    for (const [item, end] of [['brain', last.after], ['mirror', last.other]]) {
      for (const k of ['yaw', 'pitch']) assert.ok(near(turnBy(report.outside[item][k], end[k], k), 0, 0.5), `the drags back bring the ${item} back (${JSON.stringify(end)} for ${JSON.stringify(report.outside[item])})`);
    }
  }
  if (process.env.NS_RESIZE) {
    await page.setViewportSize(viewport);
    await advance(8);
  }
  await switchView(false);
  report.returned = await snap();
  await capture('returned');
  if (!baseline) {
    assert.deepEqual(report.returned.camera, report.eye.camera, 'E back from the outside view puts the eye camera exactly where it was before the round trip');
    assert.equal(report.returned.lens, report.eye.lens, 'and gives back the eye view\'s lens');
    assert.deepEqual(report.errors, []);
  }
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  console.log(JSON.stringify(report, null, 2));
  await browser?.close(); server.closeAllConnections(); server.close();
}

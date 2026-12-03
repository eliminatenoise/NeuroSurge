// 2 December 2026 (a play-through of Body update 82), in Chromium at 1600x900, the eye view at the start. Reset body puts
// the mirror body back where a mirror shows you, as Reset brain view does, and leaves the brain and the look alone. The
// mirror body is carried with Space and the keys, the second time behind the player and out of the picture. On the
// commit before this test, Reset body left it there (its carried centre unchanged, nothing of it in the picture, and no
// cue); only Reset brain view brought it back.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests). Without
// NS_ANGLE the page is opened with the software drawing (?graphics=software), which runs on SwiftShader.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const query = process.env.NS_ANGLE ? '' : '?graphics=software';
const width = 1600, height = 900;
const errors = [];
const report = { errors, query, steps: [] };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width, height } });
  // (the look follows the pointer by default now, cursorLook; this check aims with the free pointer and turns the look
  // with a drag, so it turns cursorLook off in the stored settings, as the pause page's switch does)
  await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(90_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html' + query, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 180_000 });
  await page.waitForTimeout(1200);
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
  await page.waitForTimeout(800);
  const read = () => page.evaluate(() => {
    const s = window.__nsQA.inspect(), oc = s.state.objectCarry || {}, m = oc.mirror;
    return { carried: m && Array.isArray(m.centreWorldM) ? m.centreWorldM.slice() : null, held: oc.held === true, brainKey: oc.brainKeyOffset || null,
      box: s.scene.mirror && s.scene.mirror.onScreen ? s.scene.mirror.onScreen.box : null, brainAt: s.limbs.keep ? s.limbs.keep[0] : null,
      yaw: s.controls.yaw, pitch: s.controls.pitch, front: s.controlTargets ? s.controlTargets.front : null, at: s.controlTargets ? s.controlTargets.at : null, notice: s.shell.notice };
  });
  // how much of the mirror body's box on screen lies in the picture (0..1)
  const inPicture = box => {
    if (!box) return 0;
    const [x0, y0, x1, y1] = box, w = Math.max(1e-6, x1 - x0) * Math.max(1e-6, y1 - y0);
    return Math.max(0, Math.min(width, x1) - Math.max(0, x0)) * Math.max(0, Math.min(height, y1) - Math.max(0, y0)) / w;
  };
  // the pointer on the mirror body, found by the game's own pick inside its box on screen
  const findMirror = async () => {
    const r = await read();
    const [x0, y0, x1, y1] = r.box || [width * 0.4, height * 0.1, width * 0.6, height * 0.5];
    const cx = (x0 + x1) / 2;
    for (let k = 0; k < 40; k++) {
      const x = Math.round(Math.max(5, Math.min(width - 5, cx + (x1 - x0) * 0.3 * Math.sin(k * 2.4) * (k / 40))));
      const y = Math.round(Math.max(5, Math.min(height - 5, y0 + (y1 - y0) * (0.25 + 0.5 * ((k * 0.37) % 1)))));
      await page.mouse.move(x, y); await page.waitForTimeout(150);
      const s = await read();
      if (/^mirror:/.test(String(s.front || '')) && s.at === 'pointer') return [x, y];
    }
    return null;
  };
  const holdKey = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(150); };
  const carry = async keys => {
    const at = await findMirror();
    assert.ok(at, 'the pointer finds the mirror body');
    await page.keyboard.down('Space'); await page.waitForTimeout(400);
    assert.ok((await read()).held, 'Space holds the mirror body');
    for (const [key, ms] of keys) await holdKey(key, ms);
    await page.keyboard.up('Space'); await page.waitForTimeout(800);
    return read();
  };
  const esc = async button => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.getByRole('button', { name: button, exact: true }).click(); await page.waitForTimeout(300);
    const notice = await page.evaluate(() => window.__nsQA.inspect().shell.notice);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing'); await page.waitForTimeout(1200);
    return notice;
  };

  const s0 = await read();
  assert.equal(s0.carried, null, 'at the start the mirror body stands where a mirror shows you');
  assert.ok(inPicture(s0.box) > 0.95, `at the start the mirror body is in the picture (${JSON.stringify(s0.box)})`);
  const s1 = await carry([['d', 2500], ['w', 2500]]);
  report.steps.push({ step: 'carried', centre: s1.carried, box: s1.box });
  assert.ok(s1.carried, 'the mirror body has a carried place');
  // the second carry: to the side and back, behind you
  const s2 = await carry([['d', 5000], ['s', 1000], ['s', 1000], ['s', 1000], ['s', 1000]]);
  const share2 = inPicture(s2.box);
  report.steps.push({ step: 'carried again', centre: s2.carried, box: s2.box, inPicture: +share2.toFixed(3) });
  assert.ok(share2 < 0.5, `the mirror body is carried out of the picture (${(share2 * 100).toFixed(0)} % of it still in it)`);

  const notice = await esc('Reset body');
  const s3 = await read();
  const share3 = inPicture(s3.box);
  report.steps.push({ step: 'Reset body', centre: s3.carried, box: s3.box, inPicture: +share3.toFixed(3), notice });
  assert.equal(s3.carried, null, `Reset body puts the mirror body back where a mirror shows you (its carried centre: ${JSON.stringify(s3.carried)})`);
  assert.ok(share3 > 0.95, `the mirror body is back in the picture (${(share3 * 100).toFixed(0)} %, box ${JSON.stringify(s3.box)})`);
  assert.ok(s0.box.every((v, i) => Math.abs(v - s3.box[i]) <= 3), `it stands where it stood at the start (${JSON.stringify(s0.box)} -> ${JSON.stringify(s3.box)})`);
  assert.ok(s3.yaw === s2.yaw && s3.pitch === s2.pitch, `the look is not moved (yaw ${s2.yaw} -> ${s3.yaw}, pitch ${s2.pitch} -> ${s3.pitch})`);
  assert.deepEqual(s3.brainKey, s2.brainKey, 'the brain stays where it was');
  assert.ok(s2.brainAt && s3.brainAt && Math.abs(s2.brainAt.x - s3.brainAt.x) < 1e-3 && Math.abs(s2.brainAt.up - s3.brainAt.up) < 1e-3, `the brain stands where it stood in the picture (${JSON.stringify(s2.brainAt)} -> ${JSON.stringify(s3.brainAt)})`);
  assert.match(String(notice || ''), /mirror body is back/i, `the notice says the mirror body is back (${notice})`);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.failure = String(error && error.stack ? error.stack.split('\n').slice(0, 3).join('\n') : error);
  console.log(JSON.stringify(report, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

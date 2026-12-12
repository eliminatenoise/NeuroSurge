// 12 December 2026 (ns-cue-place MOTOR_CUE_GATE), in Chromium: what the tutorial's first step costs while nothing moves.
// The ring of the first two steps goes on a motor area where this frame's own pick says a press presses it; each try of
// an area asks the page what lies at a few points (document.elementFromPoint) and casts a ray into the scene there. In
// every frame of the first step up to six areas were tried, nine points each: with the pointer resting on the picture
// of a 1600x900 desk window the page asked about 448 points a second (about ten a drawn frame) and a tenth of its frames
// took 33 ms or more; on a 390x844 phone (touch, an iPhone's user agent) about five a frame, and half of its frames took
// 33 ms. A ring or a sign found is now kept while nothing it was found from moves, and worked out again every few
// frames. Checked here, at the first step with nothing moving: the page asks about fewer than three points a drawn frame
// on average, and the ring (or the sign) still shows.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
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
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
// (the average over the drawn frames of a rest of three seconds; about ten a frame at the desk and five on the phone
// before the ring was kept)
const MOST_PER_FRAME = 3;
const errors = [];
const report = { errors, windows: [] };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const phone of [false, true]) {
    const width = phone ? 390 : 1600, height = phone ? 844 : 900, name = phone ? 'phone 390x844' : 'desk 1600x900';
    const context = await browser.newContext(phone ? { viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: IPHONE } : { viewport: { width, height } });
    // (every call of the page's elementFromPoint counted)
    await context.addInitScript(() => {
      const f = Document.prototype.elementFromPoint;
      window.__efpCount = 0;
      Document.prototype.elementFromPoint = function (...a) { window.__efpCount += 1; return f.apply(this, a); };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(120_000);
    page.on('pageerror', error => errors.push(`${name}: ${error}`));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 300_000 });
    await page.waitForTimeout(2500);
    // (the desk's pointer comes to rest on the picture; the look follows it there and comes to rest too)
    if (!phone) { await page.mouse.move(800, 300); await page.waitForTimeout(300); await page.mouse.move(820, 310); }
    await page.waitForTimeout(2500);
    const read = () => page.evaluate(() => ({ n: window.__efpCount, frames: window.__nsQA.inspect().frames, step: document.querySelector('.ns-prompt-count')?.textContent ?? null, cue: window.__nsQA.inspect().motorCue ?? null }));
    const a = await read();
    await page.waitForTimeout(3000);
    const b = await read();
    const frames = b.frames - a.frames, calls = b.n - a.n;
    const rec = { name, step: b.step, cue: b.cue, frames, calls, perFrame: frames > 0 ? Math.round(calls / frames * 100) / 100 : null };
    report.windows.push(rec);
    console.log(JSON.stringify(rec));
    assert.equal(b.step, '1/10', `${name}: the tutorial is at its first step`);
    assert.ok(b.cue && (b.cue.ring || b.cue.edge), `${name}: the first step shows its ring or its sign (${JSON.stringify(b.cue)})`);
    assert.ok(frames >= 30, `${name}: the page draws frames while nothing moves (${frames} in 3 s)`);
    assert.ok(calls / frames < MOST_PER_FRAME, `${name}: with nothing moving the first step asks the page about fewer than ${MOST_PER_FRAME} points a drawn frame (${rec.perFrame}: ${calls} in ${frames} frames)`);
    await context.close();
  }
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

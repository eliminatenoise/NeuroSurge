// On a touch page the status card's lines name the touch buttons, not keys (ns-text touchHudLine; ns-app, while the
// touch set shows; tests/touch-hud-words.test.mjs checks the words). On a phone (390x844, Chromium with touch emulation
// and a phone's user agent) at the full reading level the card said "Space holds the brain" under the crosshair's line,
// "Space holds the mirror body · Shift: the brain behind it · ... Press E to go back" after View, "Double tap held: ...
// Let go of Space and they stay" while Turn was held, and "W moves it farther, S nearer, and A/D sideways. Let go of
// Space to leave it there" while Grip held the brain. Now, at the start, after View and View again, while Turn is held
// and let go, and while Grip is held with a second finger's drag, no line of the status card names a key, Shift or the
// mouse; after View it says to tap View to go back, and while Grip holds the brain it names Out, In and Grip. The
// information card on the brain glass and the limb buttons name no key either.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; NS_TEST_ROOT
// for another tree).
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
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
// words a touch player cannot act on (a lone A is left out: "A rough map")
const KEY_WORDS = /\b(?:Press|press|Enter|Esc|Space|Shift|[Cc]lick|mouse|cursor|pointer|keys?|Double tap)\b|(?:^|[\s(])[WSDERM](?=[\s,).:/]|$)|\bA\/D\b|\bW\/A\/S\/D\b/;
const errors = [];
const report = { errors, samples: {} };
const failures = [];
const check = (ok, words) => { if (!ok) failures.push(words); return ok; };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: PHONE_UA });
  await context.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ done: [], hidden: true })); } catch { /* none */ } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(String(error)));
  const client = await context.newCDPSession(page);
  const send = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tap = async ([x, y]) => { await send('touchStart', [{ x, y, id: 1 }]); await page.waitForTimeout(60); await send('touchEnd', []); };
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
  await page.waitForTimeout(2500);
  const button = name => page.evaluate(n => { const b = [...document.querySelectorAll('#ns-device-touch button')].find(e => e.textContent.trim() === n); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
  assert.ok(await button('Grip'), 'the touch set shows');
  // the status card's lines (the note and the hold lines), every 250 ms for ms
  const lines = () => page.evaluate(() => [...document.querySelectorAll('.ns-panel-info .ns-slot-note, .ns-panel-info .ns-slot-space')].filter(e => !e.closest('[hidden]') && getComputedStyle(e).display !== 'none').map(e => e.textContent.trim()).filter(Boolean));
  const watch = async (what, ms) => {
    const seen = new Set(); const end = Date.now() + ms;
    while (Date.now() < end) { for (const l of await lines()) seen.add(l); await page.waitForTimeout(250); }
    report.samples[what] = [...seen];
    const bad = [...seen].filter(l => KEY_WORDS.test(l));
    check(bad.length === 0, `${what}: no line of the status card names a key (${bad.join(' | ')})`);
    return [...seen].join(' | ');
  };
  // the full reading level
  for (let i = 0; i < 3 && (await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead)) !== 'more'; i++) { await tap(await button('Info')); await page.waitForTimeout(600); }
  assert.equal(await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead), 'more', 'the full reading level');
  await watch('at the start', 1500);
  // (13 December 2026) the information card names no key either: at the start it is the brain glass's card, which said
  // "hold Space here to carry the brain"
  const infoCard = report.samples['information card at the start'] = await page.evaluate(() => [...document.querySelectorAll('.ns-infopanel-title, .ns-infopanel-explanation')].map(e => e.textContent.trim()).join(' | '));
  check(/Brain glass/.test(infoCard) && !KEY_WORDS.test(infoCard), `the information card on the brain glass names no key (${infoCard})`);
  await tap(await button('View'));
  const view = await watch('after View', 3000);
  check(/Tap View to go back/.test(view), `after View the card says to tap View to go back (${view})`);
  await tap(await button('View'));
  await watch('after View again', 2500);
  const turn = await button('Turn');
  await send('touchStart', [{ x: turn[0], y: turn[1], id: 1 }]);
  const held = await watch('Turn held', 1600);
  await send('touchEnd', []);
  check(/Let go of Turn/.test(held), `while Turn is held the card says to let go of Turn (${held})`);
  await watch('Turn let go', 2000);
  // Grip held, and a second finger's drag carries what it holds
  const grip = await button('Grip');
  await send('touchStart', [{ x: grip[0], y: grip[1], id: 1 }]);
  await page.waitForTimeout(400);
  const [x0, y0] = [195, 340];
  await send('touchStart', [{ x: grip[0], y: grip[1], id: 1 }, { x: x0, y: y0, id: 2 }]);
  for (let i = 1; i <= 10; i++) { await send('touchMove', [{ x: grip[0], y: grip[1], id: 1 }, { x: x0 + 6 * i, y: y0 + 3 * i, id: 2 }]); await page.waitForTimeout(60); }
  const gripped = await watch('Grip held', 1500);
  await send('touchEnd', []);
  check(/Let go of Grip/.test(gripped) && /Out moves it farther/.test(gripped), `while Grip holds the brain the card names Grip and Out (${gripped})`);
  await watch('Grip let go', 1500);
  // (12 December 2026) the chosen limb's line is one sentence on a touch page, whether the last press was a finger's (the
  // frame's touch line) or a mouse's while the touch set still shows (the card's touch words turn the key line)
  const limbLine = async () => (await lines()).flatMap(l => l.split(' \u00b7 ')).filter(l => /move your/.test(l)).join(' | ');
  const limbAt = name => page.evaluate(n => { const b = [...document.querySelectorAll('.ns-limbs button')].find(e => e.getAttribute('aria-label') === n); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
  const arm = await limbAt('Right arm'), leg = await limbAt('Right leg');
  assert.ok(arm && leg, 'the limb names show');
  await tap(arm);
  await page.waitForTimeout(1500);
  const byFinger = report.samples['limb chosen by a finger'] = await limbLine();
  await page.mouse.click(leg[0], leg[1]);
  await page.waitForTimeout(1500);
  const byMouse = report.samples['limb chosen by a mouse'] = await limbLine();
  check(await page.evaluate(() => !document.querySelector('#ns-device-touch').hidden), 'the touch set still shows after the mouse\'s click');
  check(byFinger === 'Hold Out, In, Left or Right to move your right hand. Slide up or down on empty space to raise or lower it.', `the right arm chosen by a finger: one touch sentence (${byFinger})`);
  check(byMouse === 'Hold Out, In, Left or Right to move your right foot. Slide up or down on empty space to raise or lower it.', `the right leg chosen by a mouse with the touch set shown: the same sentence (${byMouse})`);
  // (13 December 2026) the limb buttons show their names only: their number caps 1 to 4 named keys
  const caps = report.samples['limb button caps'] = await page.evaluate(() => [...document.querySelectorAll('.ns-limbs-key')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map(e => e.textContent));
  check(caps.length === 0, `the limb buttons show no key caps on a touch page (${caps.join(', ')})`);
  assert.deepEqual(failures, [], failures.join('\n'));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.failure = String(error && error.stack ? error.stack.split('\n').slice(0, 3).join('\n') : error);
  report.failures = failures;
  console.log(JSON.stringify(report, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

// 8 December 2026 (MOTOR_CUE in scene/src/ns-cue-place.mjs): the tutorial's first step, "Click a motor area to move its
// body part", walked the way a new player walks it, in Chromium with the game's default settings (the look follows the
// pointer and the chosen limb stands at its height in the picture).
//  - With a mouse at 1600x900 the pointer heads straight for the ring and slows as it nears it (each move an eighth of
//    the way left, at most NS_POINTER_STEPS px and at least 1 px, a move every 34 ms), and presses when it is inside the
//    ring: the press fires the ringed area and the step is done. Before, the ring was gone after three pixels of pointer
//    travel (the picture had moved and the ring's area was outside it) and nothing said where the areas were.
//    (The picture turns with the pointer, several times the pointer's own travel: a pointer that does not slow near the
//    ring, 12 px at every move, swings past it from both sides and does not come to rest in it.)
//  - A press that lands on your own arm fires a muscle and does not do the step; the card says what happened. Before,
//    that press counted as "a motor area" and the card went on to "the same area again" with nothing ringed.
//  - On a touch phone at 390x844, after a tap on a limb's name, the motor areas stand at the top of the picture behind the
//    tutorial's card and the areas' names: a sign points to them, the look slides the way it points, and the ring that
//    then shows is on an area a tap reaches; the tap does the step. Before, the ring lay under the card.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; NS_TEST_ROOT
// for another tree; NS_POINTER_STEPS=4,12 chooses the pointer's longest moves in pixels).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const NT = await import(pathToFileURL(resolve(root, 'scene/src/ns-text.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const pointerSteps = (process.env.NS_POINTER_STEPS || '4,12').split(',').map(Number);
const errors = [];
const report = { errors, cases: [] };
let browser;

// What the page shows now: the step, the card's words, the ring on a motor area, the sign at the picture's edge, what
// a press at the pointer would take and the last movement fired.
const look = page => page.evaluate(() => {
  const seen = e => Boolean(e && !e.hidden && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const ring = document.querySelector('.ns-guide-cues .ns-guide-mark-motor'), sign = document.querySelector('.ns-guide-cues .ns-guide-edge');
  const s = window.__nsQA.inspect(), t = s.state?.trigger;
  return { step: document.querySelector('.ns-prompt-count')?.textContent ?? '', words: document.querySelector('.ns-prompt-words')?.textContent ?? '',
    ring: seen(ring) ? mid(ring) : null, sign: seen(sign) ? mid(sign) : null, ringed: s.motorCue?.ring ? String(s.motorCue.key).split('|')[0] : null,
    front: s.controlTargets?.front ?? null, fired: t ? { seq: t.seq, source: t.source, regionId: t.regionId ?? null } : null };
});
const open = async page => {
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
  await page.waitForTimeout(1500);
  assert.equal((await look(page)).step, '1/10', 'the tutorial starts at its first step');
};
const round = p => p && p.map(Math.round);

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();

  // A mouse at 1600x900: straight for the ring, slowing as it nears it.
  for (const stepPx of pointerSteps) {
    const tag = `mouse, at most ${stepPx} px at a move`;
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await open(page);
    let px = 800, py = 450, moves = 0, lost = 0, pressed = null;
    await page.mouse.move(px, py);
    await page.waitForTimeout(300);
    for (let i = 0; i < 600 && !pressed; i++) {
      const now = await look(page);
      assert.equal(now.step, '1/10', `${tag}: the step is not done before the press`);
      const aim = now.ring || now.sign;
      if (!aim) {                              // nothing shows where the motor areas are
        assert.ok(++lost <= 15, `${tag}: a ring or a sign at the picture's edge shows where the motor areas are (pointer ${Math.round(px)},${Math.round(py)} after ${moves} moves)`);
        await page.waitForTimeout(100);
        continue;
      }
      lost = 0;
      const dx = aim[0] - px, dy = aim[1] - py, d = Math.hypot(dx, dy);
      if (now.ring && d <= 10) {               // inside the ring: is it still there a moment later?
        await page.waitForTimeout(150);
        const then = await look(page);
        if (then.ring && Math.hypot(then.ring[0] - px, then.ring[1] - py) <= 12) pressed = then;
        continue;
      }
      const k = Math.min(1, Math.max(1, Math.min(stepPx, d / 8)) / d);
      px += dx * k; py += dy * k; moves++;
      await page.mouse.move(px, py);
      await page.waitForTimeout(34);
    }
    assert.ok(pressed, `${tag}: the pointer reaches the ring (${moves} moves)`);
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.up();
    await page.waitForTimeout(900);
    const after = await look(page);
    const did = { case: tag, moves, pointer: [Math.round(px), Math.round(py)], ring: round(pressed.ring), area: pressed.ringed, under: pressed.front, fired: after.fired, step: after.step, words: after.words };
    report.cases.push(did);
    assert.equal(after.step, '2/10', `${tag}: the press in the ring does the step (${JSON.stringify(did)})`);
    assert.equal(after.fired?.source, 'click', `${tag}: the press fired a movement`);
    assert.equal(after.fired?.regionId, pressed.ringed, `${tag}: the press fired the ringed area`);
    await page.close();
  }

  // A mouse at 1600x900: a press on your own arm is a press on a muscle, not on a motor area.
  {
    const tag = 'mouse, a press on your own arm';
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await open(page);
    let px = 800, py = 450, found = null;
    await page.mouse.move(px, py);
    await page.waitForTimeout(300);
    const own = s => /^own:muscle:/.test(s.front || '');
    for (const [dx, dy] of [[-4, 0], [0, -4], [4, 0], [0, 4]]) {
      for (let i = 0; i < 60 && !found; i++) {
        px += dx; py += dy;
        await page.mouse.move(px, py);
        await page.waitForTimeout(60);
        if (own(await look(page))) { await page.waitForTimeout(400); const still = await look(page); if (own(still)) found = still; }
      }
      if (found) break;
    }
    assert.ok(found, `${tag}: the pointer finds your own body`);
    // (9 December 2026: the place found can lie at a muscle's edge, where the press takes the bone beside it, and a press
    // on a bone fires nothing; seen in 4 runs of 4 on one tree, where the place found was 20 px further left than in the
    // runs before. The press is then made again 4 px further on, at most 6 times, until it lands on a muscle: this case
    // is about a press on a muscle.)
    let seq = found.fired?.seq ?? 0, after = null, pressedOn = null;
    for (let k = 0; k < 6; k++) {
      await page.mouse.down();
      await page.waitForTimeout(60);
      await page.mouse.up();
      await page.waitForTimeout(900);
      after = await look(page);
      pressedOn = await page.evaluate(() => { const c = window.__nsQA.inspect().lastClickContacts; const h = Array.isArray(c) && c.length ? c[c.length - 1].hit : null; return h ? `${h.item}:${h.kind}` : null; });
      if (pressedOn === 'own:muscle') break;
      px -= 4; await page.mouse.move(px, py); await page.waitForTimeout(400);
      seq = (await look(page)).fired?.seq ?? 0;
    }
    assert.equal(pressedOn, 'own:muscle', `${tag}: a press lands on a muscle of your own body (${pressedOn})`);
    assert.ok((after.fired?.seq ?? 0) > seq && after.fired?.source === 'click', `${tag}: the press fired a muscle`);
    assert.equal(after.step, '1/10', `${tag}: the step is not done by it`);
    const line = NT.GUIDE.partial?.pressBody;
    assert.ok(line && [line, NT.GUIDE.short?.byText?.[line]].includes(after.words), `${tag}: the card says it was a muscle ("${after.words}")`);
    assert.ok(after.ring || after.sign, `${tag}: a ring or a sign still shows where the motor areas are`);
    report.cases.push({ case: tag, pointer: [px, py], under: found.front, fired: after.fired?.regionId, step: after.step, words: after.words });
    await page.close();
  }

  // A touch phone at 390x844: a tap on a limb's name, then the ring; when only the sign shows, the look slides the way
  // the sign points until a ring shows. The ring is on an area a tap reaches, and the tap does the step.
  {
    const tag = 'phone, a limb name and then the ring';
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: PHONE_UA });
    const page = await context.newPage();
    const client = await context.newCDPSession(page);
    const send = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const tap = async ([x, y]) => { await send('touchStart', [{ x, y, id: 1 }]); await page.waitForTimeout(60); await send('touchEnd', []); };
    const slide = async ([x, y], dx, dy) => {
      await send('touchStart', [{ x, y, id: 1 }]);
      for (let i = 1; i <= 8; i++) { await page.waitForTimeout(50); await send('touchMove', [{ x: x + dx * i / 8, y: y + dy * i / 8, id: 1 }]); }
      await send('touchEnd', []);
    };
    const topAt = at => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '') : null; }, at);
    await open(page);
    const name = await page.evaluate(() => { const b = [...document.querySelectorAll('.ns-limbs button')].find(b => /Left leg/.test(b.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    assert.ok(name, `${tag}: the limb buttons show`);
    await tap(name);
    await page.waitForTimeout(1500);
    let before = await look(page), slides = 0;
    assert.equal(before.step, '1/10', `${tag}: still the first step`);
    assert.ok(before.ring || before.sign, `${tag}: a ring or a sign shows where the motor areas are`);
    const signAt = round(before.sign);
    if (before.sign) assert.match(await topAt(before.sign), /^canvas/, `${tag}: nothing of the page lies over the sign at ${signAt}`);
    const empty = [24, 354];                   // a place of the picture with nothing of the page or the bodies on it
    assert.match(await topAt(empty), /^canvas/, `${tag}: the place the finger slides from is the picture`);
    for (; !before.ring && slides < 6; slides++) {
      const way = await page.evaluate(() => window.__nsQA.inspect().motorCue?.angle);
      assert.ok(Number.isFinite(way), `${tag}: the sign shows until a ring does (slide ${slides})`);
      await slide(empty, Math.cos(way) * 40, Math.sin(way) * 40);
      await page.waitForTimeout(700);
      before = await look(page);
      assert.equal(before.step, '1/10', `${tag}: a slide of the look does not do the step`);
    }
    assert.ok(before.ring, `${tag}: a ring shows on a motor area after ${slides} slides the way the sign points`);
    assert.match(await topAt(before.ring), /^canvas/, `${tag}: nothing of the page lies over the ring at ${round(before.ring)}`);
    await tap(before.ring);
    await page.waitForTimeout(1200);
    const after = await look(page);
    assert.equal(after.step, '2/10', `${tag}: the tap on the ring does the step`);
    assert.equal(after.fired?.regionId, before.ringed, `${tag}: the tap fired the ringed area`);
    report.cases.push({ case: tag, sign: signAt, slides, ring: round(before.ring), area: before.ringed, step: after.step });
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

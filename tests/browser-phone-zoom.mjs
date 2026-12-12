// Two fingers on the game's controls never zoom the page (quiet.css, at its end; tests/touch-zoom.test.mjs reads the
// rules). On a phone (Chromium with touch emulation and a phone's user agent; two touch points in one event, each moved
// 80 px outward, as a pinch is), two fingers on View and Pause zoomed the page 3.6 times at 390x844, on two limb names
// 3.4 to 5 times, on two links of the bottom line 1.8 to 5 times; once the picture filled the window a pinch inward did
// not undo it (844x390). Now a pinch that starts on two controls, or on one control and a text, leaves the page at its
// own size: the touch set's buttons, Skip step, the list of movements, the limb names and the bottom line's links. A
// tap on a control still acts at once (Info steps the reading level). The tutorial's card and the pause page, read with
// both fingers on their words, can still be zoomed.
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
const errors = [];
const report = { errors, pages: [] };
const failures = [];
const check = (ok, words) => { if (!ok) failures.push(words); return ok; };
let browser;

// the centres of the shown controls, by kind
const places = page => page.evaluate(() => {
  const shown = e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; };
  const at = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const all = sel => [...document.querySelectorAll(sel)].filter(shown);
  const named = t => all('#ns-device-touch button').find(b => b.textContent.trim() === t);
  const words = all('.ns-prompt-words')[0];
  const line = e => { const r = e.getBoundingClientRect(), y = r.top + Math.min(r.height, 24) / 2; return [[r.left + r.width * 0.25, y], [r.left + r.width * 0.75, y]]; };
  // a line of the pause page's words that both fingers land on (nothing else drawn over it there)
  const onIt = e => line(e).every(([x, y]) => { const h = document.elementFromPoint(x, y); return Boolean(h && (h === e || e.contains(h))); });
  const shellText = all('#ns-shell-root p, #ns-shell-root li, #ns-shell-root dd').find(e => e.getBoundingClientRect().width > 60 && onIt(e));
  return {
    view: named('View') && at(named('View')), pause: named('Pause') && at(named('Pause')), info: named('Info') && at(named('Info')), command: named('Command') && at(named('Command')),
    skip: all('button.ns-prompt-skip').map(at)[0] || null, limbs: all('.ns-limbs-chip').map(at), moves: all('.ns-move-chooser-move').map(at), links: all('.preview-note > a').map(at),
    words: words ? line(words) : null, shellText: shellText ? line(shellText) : null,
    shellWhat: shellText ? `${shellText.tagName} ${shellText.className} ${shellText.textContent.trim().slice(0, 30)}` : null,
    ring: (() => { const m = document.querySelector('.ns-guide-mark-motor'); if (!m || m.hidden) return null; const r = m.getBoundingClientRect(); return r.width > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : null; })()
  };
});

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const [W, H, edition] of [[390, 844, 'full'], [844, 390, 'full'], [320, 568, 'lite']]) {
    const name = `${W}x${H} ${edition}`, rec = { name, scale: {} };
    report.pages.push(rec);
    const context = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: PHONE_UA });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    page.on('pageerror', error => errors.push(`${name}: ${error}`));
    const client = await context.newCDPSession(page);
    const send = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
    const tap = async ([x, y]) => { await send('touchStart', [{ x, y, id: 1 }]); await page.waitForTimeout(60); await send('touchEnd', []); };
    const scale = () => page.evaluate(() => window.visualViewport.scale);
    // two fingers down at a and b in one event, each moved 80 px outward in 10 steps; the page's scale after, then the
    // page put back at its own size
    const pinch = async (what, a, b) => {
      if (!a || !b) { check(false, `${name}: ${what}: the two places are on the page`); return null; }
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      await send('touchStart', [{ x: a[0], y: a[1], id: 1 }, { x: b[0], y: b[1], id: 2 }]);
      for (let i = 1; i <= 10; i++) { const s = 8 * i; await send('touchMove', [{ x: a[0] - ux * s, y: a[1] - uy * s, id: 1 }, { x: b[0] + ux * s, y: b[1] + uy * s, id: 2 }]); await page.waitForTimeout(30); }
      await send('touchEnd', []);
      await page.waitForTimeout(500);
      const s = await scale();
      rec.scale[what] = Math.round(s * 1000) / 1000;
      await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
      await page.waitForTimeout(300);
      return s;
    };
    const stays = async (what, a, b) => { const s = await pinch(what, a, b); if (s !== null) check(s < 1.01, `${name}: two fingers on ${what} leave the page at its own size (scale ${s})`); };
    await page.goto('http://' + host + '/scene/example/preview.html' + (edition === 'lite' ? '?edition=lite' : ''), { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.removeItem('neurosurge.guide.v1'); } catch { /* none */ } });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
    await page.waitForTimeout(2500);
    assert.equal(await page.evaluate(() => document.querySelector('#ns-device-touch').hidden), false, `${name}: the touch set shows`);
    let p = await places(page);
    // the tutorial's card: its words can still be zoomed by a reader; Skip step and a button cannot
    const read = await pinch('the tutorial card\'s words', ...(p.words || [null, null]));
    if (read !== null) check(read > 1.2, `${name}: both fingers on the tutorial card's words still zoom the page (scale ${read})`);
    await stays('Skip step and View', p.skip, p.view);
    // a tap on the ringed area lists its movements (a second tap there is the tutorial's next step, which puts the list
    // away again). Where a tap reaches no motor area the tutorial rings none and a sign points to the areas instead
    // (320x568); there the tap goes to the middle of a motor area's label, which a tap always reaches.
    let target = p.ring;
    rec.listBy = target ? 'ring' : null;
    if (!target) {
      const cue = await page.evaluate(() => window.__nsQA.inspect().motorCue ?? null);
      check(Boolean(cue && cue.edge), `${name}: the tutorial rings an area, or a sign points to the motor areas (${JSON.stringify(cue)})`);
      target = await page.evaluate(() => {
        const label = [...document.querySelectorAll('.ns-region-label')].find(e => !e.hidden && e.getBoundingClientRect().width > 0);
        if (!label) return null;
        const r = label.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      if (target) rec.listBy = 'label';
    }
    if (target) { await tap(target); await page.waitForTimeout(2500); }
    p = await places(page);
    check(p.moves.length >= 2, `${name}: the tap lists the area's movements (${p.moves.length} names shown, by ${rec.listBy})`);
    await stays('View and Pause', p.view, p.pause);
    await stays('Info and Command', p.info, p.command);
    await stays('two limb names', p.limbs[0], p.limbs[1]);
    await stays('two names of the list of movements', p.moves[0], p.moves[p.moves.length - 1]);
    await stays('two links of the bottom line', p.links[0], p.links[p.links.length - 1]);
    await stays('a limb name and View', p.limbs[p.limbs.length - 1], p.view);
    check((await page.evaluate(() => window.__nsQA.inspect().shell.mode)) === 'playing', `${name}: the pinches left play going`);
    // a tap on a control still acts at once
    const before = await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead);
    await tap(p.info);
    try { await page.waitForFunction(b => document.querySelector('#ns-app').dataset.nsRead !== b, before, { timeout: 3000 }); rec.infoTap = true; } catch { rec.infoTap = false; }
    check(rec.infoTap, `${name}: a tap on Info still steps the reading level`);
    // the pause page's words can still be zoomed by a reader
    await tap((await places(page)).pause);
    await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused', null, { timeout: 8000 });
    await page.waitForTimeout(800);
    p = await places(page);
    rec.shellWhat = p.shellWhat;
    const shell = await pinch('the pause page\'s words', ...(p.shellText || [null, null]));
    if (shell !== null) check(shell > 1.2, `${name}: both fingers on the pause page's words still zoom the page (scale ${shell})`);
    await context.close();
  }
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

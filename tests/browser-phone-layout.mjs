// Phone layout at the full reading level and after a lost WebGL context (13 December 2026). Faults this checks:
// - upright phones at 320x568 and 360x640: the colour key was not docked in the bottom band and stood at the top of the
//   picture over the tutorial's card and the status card, whose lines showed through it, and "Info / hide" lay on the
//   information card's heading;
// - phones held sideways at 740x360 and 844x390 with a limb chosen: the status card in the small corner was filled by
//   the tutorial's step and the "Looking at" line, and the chosen limb's line lay below its foot;
// - after a lost WebGL context at 390x844 and 740x360: the fixed "Choose game graphics" link lay over the bottom line's
//   links.
// And two that came with the first repairs: at 360x640, after "Sources and rights" was opened and closed by taps, the
// whole key stood over the status card again; held sideways at 568x320, the link lay over "Notes and credits", and the box
// of the three graphics choices that it opens ran off the top of the screen.
// And later the same day: at 360x640 the key came and went while a movement button or Grip was held (the status card
// grew by a line and the key, chosen from the card's height of the moment, no longer fitted under it), eight or nine
// times in a short run of holds; it is now chosen once for the card's tallest state and stands still through holds.
// And after a lost WebGL context at 320x568 and 360x640 the bottom line, wrapped beside the link, climbed onto the limb
// buttons' bar (on Left arm and Left leg) and stayed there after the context came back: its words now lie on no button,
// and on the bar no more than in play before the loss, with the box up, after "Keep playing" and after the context
// comes back. (Upright, the line keeps its whole width and the link stands over some of its links, as before the wrap:
// no place there is clear of both. Held sideways the line still wraps clear of the link.)
// Since the key is left out at the full level on 320x568 and 360x640 touch pages, the check after "Sources and rights"
// runs in a 360x640 window with a mouse, where no touch set shows and the key docks at a shorter level: there too a click
// that closed it left the focus on it, and the whole key stood over the status card.
// Held sideways, the box of a lost WebGL context (with "Keep playing") stands near the top again, as on update 88: set low
// in the middle it lay on all four limb buttons, which take a press while it shows, in every window held sideways from
// 568x320 to 932x430, even at 844x390 and 932x430, where update 88's place covers no game button. It is checked off the
// limb buttons at 568x320, 740x360 and 844x390 (at 740x360 it covers the tutorial's card and the edges of In, View and
// Grip again). It stands low only in the lowest windows, where the top place reaches the limb buttons too and covers
// most of the touch set: at 640x300 it is checked off the touch set.
// After a lost WebGL context a desktop window wider than tall, even one as low as 1280x480, keeps the whole bottom line:
// only a window held sideways and at most 450 px tall (a phone) lets the two graphics links give way beside the link.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; NS_TEST_ROOT
// for another tree; NS_PHONE_LAYOUT=320x568,740x360-lost to run only some cases).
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
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const CASES = [
  // (at 320x568 and 360x640 the band under the status card in its tallest state, a limb chosen and a button or Grip
  // held, has no room for even the shortest key: it may be left out there, but then for the whole run of holds)
  { name: '320x568', W: 320, H: 568, kind: 'key', keyMayGo: true, steady: true },
  { name: '360x640', W: 360, H: 640, kind: 'key', keyMayGo: true, steady: true },
  { name: '360x640-free', W: 360, H: 640, kind: 'key', keyMayGo: true, steady: true, free: true },
  // (with a mouse: no touch set, so the key docks under the status card at a shorter level; "Sources and rights" clicked)
  { name: '360x640-mouse', W: 360, H: 640, kind: 'key', mouse: true },
  // (16 December 2026: "Sources and rights" opened on an upright phone: the open key stays between the status card and
  // the information card, its list scrolling inside it, over no button and no card)
  { name: '390x844', W: 390, H: 844, kind: 'key', sourcesOpen: true },
  { name: '740x360', W: 740, H: 360, kind: 'limb' },
  { name: '844x390', W: 844, H: 390, kind: 'limb' },
  { name: '320x568-lost', W: 320, H: 568, kind: 'lost' },
  { name: '360x640-lost', W: 360, H: 640, kind: 'lost' },
  { name: '390x844-lost', W: 390, H: 844, kind: 'lost' },
  { name: '740x360-lost', W: 740, H: 360, kind: 'lost' },
  { name: '844x390-lost', W: 844, H: 390, kind: 'lost' },
  // (a phone held sideways with the browser's bar showing: the box stands low, off the touch set)
  { name: '640x300-lostlow', W: 640, H: 300, kind: 'lostlow' },
  // (a desktop window, low but more than 450 px tall: the line keeps its two graphics links beside the link)
  { name: '1280x480-mouse-lost', W: 1280, H: 480, kind: 'lost', mouse: true },
  // (the smallest phone held sideways: the box with "Keep playing" off the limb buttons, the bottom line's links clear of
  // the link, and the box of the three graphics choices that the link opens whole on the screen)
  { name: '568x320-chooser', W: 568, H: 320, kind: 'chooser' }
];
const only = (process.env.NS_PHONE_LAYOUT || '').split(',').filter(Boolean);
const errors = [];
const report = { errors, cases: {} };
const failures = [];
const check = (ok, words) => { if (!ok) failures.push(words); return ok; };
let browser;

// In the page: the drawn box of a shown element, or null.
const BOXES = `(() => {
  // the box of a lost context: what lies under it of the tutorial's card, the touch buttons and the limb buttons
  window.__lostBox = () => {
    const box = window.__box(document.querySelector('#ns-start-options')), card = window.__box(document.querySelector('.ns-prompt'));
    const under = q => [...document.querySelectorAll(q)].map(e => [(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 20), window.__meet(box, window.__box(e))]).filter(x => x[1] > 0);
    return { box, card, onCard: window.__meet(box, card), touch: under('#ns-device-touch button'), limbs: under('.ns-limbs button') };
  };
  window.__box = e => { if (!e || e.closest('[hidden]')) return null; const c = getComputedStyle(e), r = e.getBoundingClientRect();
    if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05 || !(r.width > 0 && r.height > 0)) return null;
    return [r.left, r.top, r.right, r.bottom].map(v => Math.round(v)); };
  window.__meet = (a, b) => (a && b ? Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) : 0);
})()`;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const c of CASES) {
    if (only.length && !only.includes(c.name)) continue;
    const seen = report.cases[c.name] = {};
    const context = await browser.newContext(c.mouse ? { viewport: { width: c.W, height: c.H } } : { viewport: { width: c.W, height: c.H }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: ANDROID });
    // (free play: the tutorial put away, as a player who has done it finds the game; in the form the game reads,
    // ns-guide loadGuide: progress saved by the tutorial, v: 2, else it starts the tutorial afresh)
    if (c.free) await context.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch { /* no storage */ } });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      page.on('pageerror', error => errors.push(`${c.name}: ${error}`));
      const client = await context.newCDPSession(page);
      const tap = async ([x, y]) => { await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
      const press = c.mouse ? ([x, y]) => page.mouse.click(x, y) : tap;
      await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
      await page.waitForTimeout(3000);
      await page.evaluate(BOXES);
      const button = name => page.evaluate(n => { const b = [...document.querySelectorAll('#ns-device-touch button')].find(e => e.textContent.trim() === n); const r = b && b.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, name);
      if (!c.mouse) assert.ok(await button('Grip'), `${c.name}: the touch set shows`);
      const fullLevel = async () => {
        for (let i = 0; i < 3 && (await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead)) !== 'more'; i++) { if (c.mouse) await page.keyboard.press('r'); else await tap(await button('Info')); await page.waitForTimeout(800); }
        assert.equal(await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead), 'more', `${c.name}: the full reading level`);
        await page.waitForTimeout(1500);
      };
      if (c.kind === 'key') {
        await fullLevel();
        const m = seen.measured = await page.evaluate(() => {
          const key = document.querySelector('.ns-panel-legend'), card = document.querySelector('.ns-panel-info');
          const chip = document.querySelector('.ns-slot-guide.ns-guide-float'), sign = document.querySelector('.ns-guide-edge');
          const k = window.__box(key);
          return { key: k, card: window.__box(card), chip: window.__box(chip), sign: window.__box(sign), heading: window.__box(document.querySelector('.ns-slot-legendLabel')),
            onCard: window.__meet(k, window.__box(card)), onChip: window.__meet(k, window.__box(chip)), signOnKey: window.__meet(window.__box(sign), k),
            fit: key.getAttribute('data-ns-fit'), docked: key.getAttribute('data-ns-docked') };
        });
        check(m.onCard === 0, `${c.name}: the colour key does not lie on the status card (${JSON.stringify(m)})`);
        check(m.onChip === 0, `${c.name}: the colour key does not lie on the tutorial's card (${JSON.stringify(m)})`);
        // the key is shown, docked in the band, and keeps its heading and "Sources and rights" (or, where it may go, is not
        // drawn at all)
        if (!(c.keyMayGo && !m.key)) {
          check(Boolean(m.key) && m.docked === 'band', `${c.name}: the colour key shows, docked in the bottom band (${JSON.stringify(m)})`);
          check(await page.evaluate(() => Boolean(window.__box(document.querySelector('.ns-slot-legendLabel')) && window.__box(document.querySelector('.ns-details summary')))), `${c.name}: the key keeps its heading and "Sources and rights"`);
        }
        // "Info / hide" does not stand on the information card's heading, "What is happening (simulated)"
        const hint = seen.keyhint = await page.evaluate(() => {
          const k = window.__box(document.querySelector('.ns-infopanel-keyhint')), head = document.querySelector('.ns-infopanel-heading');
          const range = document.createRange(); range.selectNodeContents(head);
          const lines = [...range.getClientRects()].map(r => [r.left, r.top, r.right, r.bottom].map(v => Math.round(v)));
          return { k, lines, on: lines.reduce((n, l) => n + window.__meet(k, l), 0) };
        });
        check(Boolean(hint.k) && hint.lines.length > 0 && hint.on === 0, `${c.name}: "Info / hide" keeps off the information card's heading (${JSON.stringify(hint)})`);
        // a limb chosen, then Out, Grip and In each held and let go, the key looked at in every frame: it is shown or not for
        // the whole run, at one level and one place, and never on the status card
        if (c.steady) {
          await page.evaluate(() => {
            window.__keyRun = []; window.__keyRunStop = false;
            const loop = () => {
              const key = document.querySelector('.ns-hud .ns-panel-legend'), k = window.__box(key), card = window.__box(document.querySelector('.ns-hud .ns-panel-info'));
              window.__keyRun.push({ key: k, fit: key.getAttribute('data-ns-fit'), on: window.__meet(k, card), card });
              if (!window.__keyRunStop && window.__keyRun.length < 5000) requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
          });
          const arm = await page.evaluate(() => { const b = [...document.querySelectorAll('.ns-limbs button')].find(e => e.getAttribute('aria-label') === 'Right arm'); const r = b && b.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
          assert.ok(arm, `${c.name}: the right arm's button`);
          await tap(arm); await page.waitForTimeout(1500);
          for (const name of ['Out', 'Grip', 'In']) {
            const [x, y] = await button(name);
            await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
            await page.waitForTimeout(1500);
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForTimeout(1800);
          }
          const run = await page.evaluate(() => { window.__keyRunStop = true; return window.__keyRun; });
          const state = r => JSON.stringify([Boolean(r.key), r.fit, r.key && r.key[1]]);
          const changes = run.filter((r, i) => i > 0 && state(r) !== state(run[i - 1])).map(r => state(r));
          const tallest = Math.max(...run.map(r => (r.card ? r.card[3] : 0)));
          seen.steady = { frames: run.length, changes: changes.length, first: changes.slice(0, 4), onCard: run.filter(r => r.on > 0).length, onMost: Math.max(0, ...run.map(r => r.on || 0)), shown: Boolean(run[0] && run[0].key), cardFootMax: tallest };
          check(run.length > 100 && changes.length === 0, `${c.name}: the colour key stands still through a run of holds, shown or not (${JSON.stringify(seen.steady)})`);
          // (free play: the card grows past its measured tallest state for about a tenth of a second when Grip's "nothing to
          // hold here" joins the relaxing arm's line, and its foot then lies 3 px on the key: 4 or 5 frames, 1008 square
          // pixels, left open in section 226; on update 88 the key lay on the card in about 528 frames of the same run, up
          // to 46368 square pixels)
          if (c.free) check(seen.steady.onCard <= 8 && seen.steady.onMost <= 1200, `${c.name}: the colour key lies on the status card for a moment at most, by a few pixels, in the run of holds (${JSON.stringify(seen.steady)})`);
          else check(seen.steady.onCard === 0, `${c.name}: the colour key never lies on the status card in the run of holds (${JSON.stringify(seen.steady)})`);
        }
        // "Sources and rights" opened by a tap and closed by a tap: the key goes back under the status card (the tap left
        // the focus on it, and a key kept whole for the focus stood over the card again)
        if (m.key) {
          const summary = () => page.evaluate(() => { const s = document.querySelector('.ns-panel-legend .ns-details summary'); const r = s && window.__box(s); return r ? [r[0] + 20, (r[1] + r[3]) / 2] : null; });
          const s1 = await summary();
          assert.ok(s1, `${c.name}: "Sources and rights" shows`);
          await press(s1); await page.waitForTimeout(1200);
          if (c.sourcesOpen) {
            const o = seen.sourcesOpen = await page.evaluate(() => {
              const key = document.querySelector('.ns-panel-legend'), k = window.__box(key), body = key.querySelector('.ns-details-body');
              const under = q => [...document.querySelectorAll(q)].filter(e => !e.closest('[hidden]') && e.getClientRects().length).map(e => [(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 20), window.__meet(k, window.__box(e))]).filter(x => x[1] > 0);
              return { key: k, open: Boolean(key.querySelector('details[open]')), buttons: under('#ns-device-touch button, .ns-limbs button'), info: window.__meet(k, window.__box(document.querySelector('.ns-infopanel'))),
                status: window.__meet(k, window.__box(document.querySelector('.ns-panel-info'))), bodyH: body ? body.clientHeight : 0, scrolls: body ? body.scrollHeight > body.clientHeight + 1 : false, H: innerHeight };
            });
            check(o.open && o.key && o.key[3] <= o.H, `${c.name}: the open key is on the screen (${JSON.stringify(o)})`);
            check(o.buttons.length === 0 && o.info === 0 && o.status === 0, `${c.name}: the open key lies on no button, not on the information card and not on the status card (${JSON.stringify(o)})`);
            check(o.bodyH >= 60, `${c.name}: the open list keeps room to read, scrolling inside the key (${JSON.stringify(o)})`);
          }
          const s2 = await summary();
          if (s2) await press(s2);
          await page.waitForTimeout(1500);
          const after = seen.afterSources = await page.evaluate(() => {
            const key = document.querySelector('.ns-panel-legend'), k = window.__box(key);
            return { key: k, onCard: window.__meet(k, window.__box(document.querySelector('.ns-panel-info'))), open: Boolean(key.querySelector('details[open]')), docked: key.getAttribute('data-ns-docked') };
          });
          check(!after.open && after.onCard === 0 && after.docked === 'band', `${c.name}: after "Sources and rights" is opened and closed the key is docked again, off the status card (${JSON.stringify(after)})`);
        }
      } else if (c.kind === 'limb') {
        await fullLevel();
        const arm = await page.evaluate(() => { const b = [...document.querySelectorAll('.ns-limbs button')].find(e => e.getAttribute('aria-label') === 'Right arm'); const r = b && b.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
        assert.ok(arm, `${c.name}: the right arm's button`);
        await tap(arm);
        await page.waitForTimeout(2000);
        const m = seen.measured = await page.evaluate(() => {
          const card = document.querySelector('.ns-panel-info'), line = document.querySelector('.ns-panel-info .ns-slot-space');
          const r = card.getBoundingClientRect(), q = line && window.__box(line) ? line.getBoundingClientRect() : null;
          return { card: window.__box(card), scrolled: card.scrollTop, line: q ? [q.left, q.top, q.right, q.bottom].map(v => Math.round(v)) : null,
            words: line ? line.textContent.trim() : '', inside: Boolean(q) && q.top >= r.top - 1 && q.bottom <= r.bottom + 1 };
        });
        check(/move your right hand/.test(m.words), `${c.name}: the status card has the chosen limb's line (${m.words})`);
        check(m.inside && m.scrolled === 0, `${c.name}: the chosen limb's line is within the card as it stands, without scrolling (${JSON.stringify(m)})`);
      } else if (c.kind === 'lostlow') {
        const lost = await page.evaluate(() => { const gl = document.querySelector('#ns-canvas').getContext('webgl2') || document.querySelector('#ns-canvas').getContext('webgl'); const t = gl && gl.getExtension('WEBGL_lose_context'); if (!t) return false; t.loseContext(); return true; });
        assert.ok(lost, `${c.name}: the WebGL context could be lost`);
        await page.waitForFunction(() => { const b = document.querySelector('#ns-keep-playing'); return b && !b.hidden && b.getBoundingClientRect().width > 0; }, null, { timeout: 15_000 });
        await page.waitForTimeout(600);
        const b = seen.box = await page.evaluate(() => window.__lostBox());
        check(Boolean(b.box) && b.box[1] >= 0 && b.box[3] <= c.H && b.touch.length === 0, `${c.name}: the lost-graphics box stands whole on the screen, off the touch set (${JSON.stringify(b)})`);
      } else {
        // the bottom line's words lie on no button, and on the limb buttons' bar no more than before the context was lost
        // (at 320x568 its first row lies on the bar's lower edge in play already, as on update 88): with the box up, after
        // "Keep playing" and after the context comes back (the link stays for the rest of the visit)
        const lineUnder = () => page.evaluate(() => {
          const bar = window.__box(document.querySelector('.ns-limbs'));
          const live = [...document.querySelectorAll('#ns-device-touch button, .ns-limbs button')].map(e => [e.getAttribute('aria-label') || e.textContent.trim(), window.__box(e)]).filter(x => x[1]);
          const range = document.createRange(), out = [];
          for (const e of document.querySelectorAll('.preview-note > *')) {
            if (!window.__box(e)) continue;
            range.selectNodeContents(e);
            for (const q of range.getClientRects()) {
              const l = [q.left, q.top, q.right, q.bottom].map(v => Math.round(v));
              if (window.__meet(l, bar) > 0) out.push([e.textContent.trim(), 'limb bar', window.__meet(l, bar)]);
              for (const [n, b] of live) if (window.__meet(l, b) > 0) out.push([e.textContent.trim(), n, window.__meet(l, b)]);
            }
          }
          return out;
        });
        const onBar = r => r.filter(x => x[1] === 'limb bar').reduce((n, x) => n + x[2], 0);
        const inPlay = seen.lineInPlay = await lineUnder();
        const lineOn = async when => {
          const r = seen[`lineOn ${when}`] = await lineUnder();
          check(r.every(x => x[1] === 'limb bar') && onBar(r) <= onBar(inPlay), `${c.name}: the bottom line's words lie on no button, and on the limb buttons' bar no more than in play before, ${when} (${JSON.stringify(r)}; before ${JSON.stringify(inPlay)})`);
        };
        const lost = await page.evaluate(() => { const gl = document.querySelector('#ns-canvas').getContext('webgl2') || document.querySelector('#ns-canvas').getContext('webgl'); const t = gl && gl.getExtension('WEBGL_lose_context'); if (!t) return false; window.__lose = t; t.loseContext(); return true; });
        assert.ok(lost, `${c.name}: the WebGL context could be lost`);
        await page.waitForFunction(() => { const l = document.querySelector('#ns-compact-recovery'); return l && !l.hidden && l.getBoundingClientRect().width > 0; }, null, { timeout: 15_000 });
        await page.waitForTimeout(800);
        const m = seen.measured = await page.evaluate(() => {
          const link = window.__box(document.querySelector('#ns-compact-recovery'));
          const under = [...document.querySelectorAll('.preview-note > a, .preview-note > button')].map(e => [e.textContent.trim(), window.__meet(link, window.__box(e))]).filter(x => x[1] > 0);
          const left = [...document.querySelectorAll('.preview-note > a, .preview-note > button')].filter(e => window.__box(e)).map(e => e.textContent.trim());
          return { link, under, left };
        });
        check(Boolean(m.link), `${c.name}: the "Choose game graphics" link shows`);
        // (held sideways the line wraps before the link's place; upright it keeps its whole width, the link over some of its
        // links, since the wrapped line has no room under the limb buttons there)
        if (c.W > c.H) check(m.under.length === 0, `${c.name}: no link of the bottom line lies under "Choose game graphics" (${JSON.stringify(m.under)})`);
        await lineOn('with the box up');
        check(m.left.includes('Notes and credits') && m.left.includes('Game editions'), `${c.name}: the bottom line keeps its other links (${m.left.join(', ')})`);
        // only a low window held sideways (450 px tall at most: the phones) lets the two graphics links give way; a desktop
        // window and an upright phone keep them
        if (c.H > 450) {
          const g = seen.graphicsLinks = await page.evaluate(() => ['#ns-compact-link', '#ns-software-link'].map(q => window.__box(document.querySelector(q))));
          check(g.every(Boolean), `${c.name}: in a window more than 450 px tall the bottom line keeps its two graphics links (${JSON.stringify(g)})`);
        }
        // held sideways: the box that follows ("WebGL stopped working", "Keep playing") keeps off the tutorial's card and the
        // touch buttons
        if (c.W > c.H && c.kind === 'lost' && !c.mouse) {
          await page.waitForFunction(() => { const b = document.querySelector('#ns-start-options'); return b && !b.hidden && b.getBoundingClientRect().width > 0; }, null, { timeout: 15_000 });
          await page.waitForTimeout(600);
          const b = seen.box = await page.evaluate(() => window.__lostBox());
          check(Boolean(b.card), `${c.name}: the tutorial's card shows`);
          check(Boolean(b.box) && b.limbs.length === 0, `${c.name}: the lost-graphics box leaves the four limb buttons free (${JSON.stringify(b)})`);
        }
        // (the box with "Keep playing" comes on a phone or tablet only)
        if (c.kind === 'lost' && c.mouse) {
          await page.evaluate(() => window.__lose.restoreContext());
          await page.waitForTimeout(2500);
          await lineOn('after the context comes back');
        } else if (c.kind === 'lost') {
          await page.waitForFunction(() => { const b = document.querySelector('#ns-keep-playing'); return b && !b.hidden && b.getBoundingClientRect().width > 0; }, null, { timeout: 15_000 });
          const kp = await page.evaluate(() => { const b = window.__box(document.querySelector('#ns-keep-playing')); return b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : null; });
          await tap(kp); await page.waitForTimeout(1000);
          await lineOn('after "Keep playing"');
          await page.evaluate(() => window.__lose.restoreContext());
          await page.waitForTimeout(2500);
          check(await page.evaluate(() => Boolean(window.__box(document.querySelector('#ns-compact-recovery')))), `${c.name}: the link stays after the context comes back`);
          await lineOn('after the context comes back');
        }
      }
      if (c.kind === 'chooser') {
        // after "Keep playing", "Choose game graphics" opens the box of three choices: all of it on the screen
        await page.waitForFunction(() => { const b = document.querySelector('#ns-keep-playing'); return b && !b.hidden && b.getBoundingClientRect().width > 0; }, null, { timeout: 15_000 });
        await page.waitForTimeout(600);
        const lb = seen.box = await page.evaluate(() => window.__lostBox());
        check(Boolean(lb.box) && lb.limbs.length === 0, `${c.name}: the lost-graphics box leaves the four limb buttons free (${JSON.stringify(lb)})`);
        const keep = await page.evaluate(() => { const b = window.__box(document.querySelector('#ns-keep-playing')); return b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : null; });
        assert.ok(keep, `${c.name}: "Keep playing" shows`);
        await tap(keep); await page.waitForTimeout(800);
        const link = await page.evaluate(() => { const b = window.__box(document.querySelector('#ns-compact-recovery')); return b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : null; });
        await tap(link);
        await page.waitForFunction(() => { const b = document.querySelector('#ns-start-options'); return b && !b.hidden && !document.querySelector('#ns-start-detailed').hidden; }, null, { timeout: 10_000 });
        await page.waitForTimeout(600);
        const ch = seen.chooser = await page.evaluate(() => ({ box: window.__box(document.querySelector('#ns-start-options')), words: window.__box(document.querySelector('#ns-start-message')),
          buttons: [...document.querySelectorAll('#ns-start-options button')].map(e => window.__box(e)).filter(Boolean) }));
        const inside = r => Boolean(r) && r[0] >= 0 && r[1] >= 0 && r[2] <= c.W && r[3] <= c.H;
        check(inside(ch.box) && inside(ch.words) && ch.buttons.length === 3 && ch.buttons.every(inside), `${c.name}: the box of the three graphics choices stands whole on the screen, its sentence included (${JSON.stringify(ch)})`);
      }
    } finally {
      await context.close();
    }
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

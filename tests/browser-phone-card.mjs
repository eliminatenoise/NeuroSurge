// 5 December 2026 (a check of the published game on a phone, Chromium with touch emulation and a phone's user agent):
// the information card and the finger-sized ways in on a touch page.
//  - The card. After the tutorial's first two taps on the ringed motor area the card of that area (Left toes) opened at
//    the foot of the band, 84 px tall at 390x844: its muscle line was cut after its first 3 px, the card could not
//    scroll, and the View and Pause buttons lay on it (1672 and 1684 px2). Held sideways (844x390) Grip, Turn and Info
//    lay on it; at 320x568 it was 30 px tall, all padding, under View and Pause. Now, at 390x844, 844x390, 375x667 and
//    320x568, in Full and in Lite, the card lies on no touch button and no touch button lies on it; what it does not
//    show scrolls into view (its last line ends inside it once it is scrolled to its end); and it stays off the brain
//    (the box the touch list of movements keeps clear of) and under the look-around hint, as it did.
//  - The ways in. The command box, the only way to type a movement on a phone, opened from a link 103 by 21 px in the
//    bottom line; Skip step was 76 by 28 px; the bottom line's other links were 12 to 14 px tall. Now the touch set has
//    a Command button at least 44 px each way, which opens the box; Skip step is at least 44 px tall and lies on none
//    of the card's line above it; and on the pause page of a touch page the bottom line's links are at least 40 px
//    tall, under the pause page's card.
//  - A desktop page (1600x900, mouse) is as it was: no touch set, a small Skip step, the bottom line in one small line,
//    and the card in its corner, not scrolling.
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
const FINGER = 40; // (the least size of a finger's target here, px)
const errors = [];
const report = { errors, pages: [] };
const failures = [];
const check = (ok, words) => { if (!ok) failures.push(words); return ok; };
let browser;

// the boxes on the page as the checks need them (CSS px)
const measure = page => page.evaluate(() => {
  const shown = e => { if (!e) return false; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const box = e => { const r = e.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; };
  const meet = (a, b) => (a && b ? Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) : 0);
  const card = document.querySelector('.ns-infopanel'), s = window.__nsQA.inspect();
  const cardShown = shown(card) && card.getAttribute('data-mode') === 'region';
  const c = cardShown ? box(card) : null;
  const buttons = [...document.querySelectorAll('#ns-device-touch button')].filter(shown).map(b => ({ t: b.textContent.trim(), ...box(b) }));
  // whether the card is what lies on top at the middle of each piece of it a button shares (a button on the card shows there)
  const onTop = c ? buttons.filter(b => meet(c, b) > 0).map(b => { const x = (Math.max(c.x0, b.x0) + Math.min(c.x1, b.x1)) / 2, y = (Math.max(c.y0, b.y0) + Math.min(c.y1, b.y1)) / 2, e = document.elementFromPoint(x, y); return [b.t, Boolean(e && card.contains(e))]; }) : [];
  // the card scrolled to its end: does its last line then end inside it?
  let scroll = null;
  if (cardShown) {
    const before = card.scrollTop, cs = getComputedStyle(card);
    card.scrollTop = card.scrollHeight;
    const parts = [...card.querySelectorAll('*')].filter(e => shown(e) && e.children.length === 0 && e.textContent.trim());
    const last = parts.length ? Math.max(...parts.map(e => e.getBoundingClientRect().bottom)) : 0;
    scroll = { overflowY: cs.overflowY, client: card.clientHeight, height: card.scrollHeight, lastBottom: Math.round(last), cardBottom: Math.round(card.getBoundingClientRect().bottom), atEnd: card.scrollTop };
    card.scrollTop = before;
  }
  const toast = document.querySelector('.ns-shell-toast');
  const fit = s.moveChooser && s.moveChooser.fit && Array.isArray(s.moveChooser.fit.brain) ? s.moveChooser.fit.brain : null;
  const brain = fit ? { x0: fit[0], y0: fit[1], x1: fit[2], y1: fit[3] } : null;
  const skip = document.querySelector('button.ns-prompt-skip'), words = document.querySelector('.ns-prompt-words');
  const note = document.querySelector('.preview-note');
  return { mode: s.shell.mode, read: document.querySelector('#ns-app').dataset.nsRead, card: c, cardOnButtons: c ? buttons.reduce((n, b) => n + meet(c, b), 0) : 0, onTop, scroll,
    toast: shown(toast) ? box(toast) : null, brain, cardOnBrain: meet(c, brain), buttons, skip: shown(skip) ? box(skip) : null,
    skipOnWords: shown(skip) && shown(words) ? meet(box(skip), box(words)) : 0,
    note: shown(note) ? box(note) : null, links: [...note.querySelectorAll('a, button')].filter(shown).map(e => ({ t: e.textContent.trim(), ...box(e) })),
    shellCard: (e => (shown(e) ? box(e) : null))(document.querySelector('.ns-shell-card')), dialog: document.querySelector('#ns-classic-command')?.open === true };
});
const size = b => `${Math.round(b.x1 - b.x0)}x${Math.round(b.y1 - b.y0)}`;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const [W, H] of [[390, 844], [844, 390], [375, 667], [320, 568]]) for (const edition of ['full', 'lite']) {
    const name = `${W}x${H} ${edition}`, rec = { name };
    report.pages.push(rec);
    const context = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: PHONE_UA });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    page.on('pageerror', error => errors.push(`${name}: ${error}`));
    const client = await context.newCDPSession(page);
    const tap = async ([x, y]) => { await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const centre = b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    await page.goto('http://' + host + '/scene/example/preview.html' + (edition === 'lite' ? '?edition=lite' : ''), { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.removeItem('neurosurge.guide.v1'); } catch { /* none */ } });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
    await page.waitForTimeout(2500);
    const start = await measure(page);
    // the ways in, at the start: the touch set's Command button and Skip step
    const command = start.buttons.find(b => b.t === 'Command');
    rec.command = command ? size(command) : null;
    check(command && command.x1 - command.x0 >= 44 && command.y1 - command.y0 >= 44, `${name}: the touch set has a Command button at least 44 px each way (${rec.command})`);
    rec.skip = start.skip ? size(start.skip) : null;
    check(start.skip && start.skip.y1 - start.skip.y0 >= 44 && start.skip.x1 - start.skip.x0 >= 44, `${name}: Skip step is a finger's size (${rec.skip}; 76x28 before)`);
    // (a first form of the larger Skip step reached 8 px up into the line above it: a tap on that line skipped the step)
    check(start.skipOnWords === 0, `${name}: Skip step lies on none of the line above it (${Math.round(start.skipOnWords)} px2)`);
    // the tutorial's first two taps on the ringed motor area; the card of that area opens
    const ring = await page.evaluate(() => { const m = document.querySelector('.ns-guide-mark-motor'); if (!m || m.hidden) return null; const r = m.getBoundingClientRect(); return r.width > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
    assert.ok(ring, `${name}: the card's ring marks a motor area`);
    await tap(ring); await page.waitForTimeout(1500);
    await tap(ring); await page.waitForTimeout(2500);
    const m = await measure(page);
    rec.card = m.card && { box: [m.card.x0, m.card.y0, m.card.x1 - m.card.x0, m.card.y1 - m.card.y0].map(Math.round), scroll: m.scroll, onButtons: Math.round(m.cardOnButtons), onBrain: Math.round(m.cardOnBrain) };
    assert.ok(m.card, `${name}: the card of the tapped area shows`);
    check(m.cardOnButtons === 0, `${name}: the card lies on no touch button (${Math.round(m.cardOnButtons)} px2; ${JSON.stringify(m.onTop)})`);
    const s = m.scroll;
    const whole = s.height <= s.client + 1, scrolls = /^(auto|scroll)$/.test(s.overflowY) && s.lastBottom <= s.cardBottom + 1;
    check(whole || scrolls, `${name}: the card shows all its text, or scrolls it into view (${JSON.stringify(s)})`);
    check(m.cardOnBrain === 0, `${name}: the card stays off the brain (${Math.round(m.cardOnBrain)} px2)`);
    if (H > W && m.toast) check(m.card.y0 >= m.toast.y1 - 1, `${name}: the card stands under the look-around hint (${Math.round(m.card.y0)} against ${Math.round(m.toast.y1)})`);
    // the Command button opens the command box (and the box closes again)
    if (command) {
      await tap(centre(command));
      try { await page.waitForFunction(() => document.querySelector('#ns-classic-command')?.open === true, null, { timeout: 5000 }); rec.commandOpens = true; } catch { rec.commandOpens = false; }
      check(rec.commandOpens, `${name}: the Command button opens the command box`);
      if (rec.commandOpens) {
        const cancel = await page.evaluate(() => { const r = document.querySelector('#ns-classic-command [data-cancel-command]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        await tap(cancel);
        await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing', null, { timeout: 8000 });
        await page.waitForTimeout(600);
      }
    }
    // the pause page: the bottom line's links are a finger's size, under the pause page's card
    const pause = (await measure(page)).buttons.find(b => b.t === 'Pause');
    assert.ok(pause, `${name}: a Pause button`);
    await tap(centre(pause));
    await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused');
    await page.waitForTimeout(800);
    const p = await measure(page);
    rec.paused = { links: p.links.map(l => `${l.t} ${size(l)}`), note: p.note && size(p.note), card: p.shellCard && [p.shellCard.y0, p.shellCard.y1].map(Math.round) };
    check(p.links.length >= 5 && p.links.every(l => l.y1 - l.y0 >= FINGER), `${name}: on the pause page every link of the bottom line is at least ${FINGER} px tall (${rec.paused.links.join(', ')})`);
    check(p.shellCard && p.note && p.shellCard.y1 <= p.note.y0 + 1, `${name}: the pause page's card ends above the bottom line (${JSON.stringify(rec.paused)})`);
    await context.close();
  }

  // a desktop page with a mouse: as it was
  {
    const name = 'desktop 1600x900', rec = { name };
    report.pages.push(rec);
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    page.setDefaultTimeout(60_000);
    page.on('pageerror', error => errors.push(`${name}: ${error}`));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.removeItem('neurosurge.guide.v1'); } catch { /* none */ } });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
    await page.waitForTimeout(2000);
    const m = await measure(page);
    rec.buttons = m.buttons.length; rec.note = m.note && size(m.note); rec.skip = m.skip && size(m.skip);
    check(m.buttons.length === 0, `${name}: no touch set (${m.buttons.length} buttons)`);
    check(m.note && m.note.y1 - m.note.y0 < 30 && m.links.every(l => l.y1 - l.y0 < 30), `${name}: the bottom line is one small line (${rec.note}; ${m.links.map(l => size(l)).join(', ')})`);
    check(!m.skip || m.skip.y1 - m.skip.y0 < FINGER, `${name}: Skip step keeps its desktop size (${rec.skip})`);
    // a key press of the tutorial's first step would move on; the card is looked at through the arrow key's step to an area
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1500);
    const c = await measure(page);
    rec.card = c.card && [c.card.x0, c.card.y0, c.card.x1 - c.card.x0, c.card.y1 - c.card.y0].map(Math.round);
    if (c.card) check(c.scroll.overflowY !== 'auto' && c.card.x1 > 1600 / 2 && c.card.y1 > 900 / 2, `${name}: the card stays in its corner and does not scroll (${JSON.stringify(rec.card)}, ${c.scroll.overflowY})`);
    await page.close();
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

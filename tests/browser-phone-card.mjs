// 5 December 2026 (a check of the published game on a phone, Chromium with touch emulation and a phone's user agent):
// the information card and the finger-sized ways in on a touch page.
//  - The card. After the tutorial's first two taps on the ringed motor area the card of that area (Left toes) opened at
//    the foot of the band, 84 px tall at 390x844: its muscle line was cut after its first 3 px, the card could not
//    scroll, and the View and Pause buttons lay on it (1672 and 1684 px2). Held sideways (844x390) Grip, Turn and Info
//    lay on it; at 320x568 it was 30 px tall, all padding, under View and Pause. Now, at 390x844, 844x390, 375x667 and
//    320x568, in Full and in Lite, the card lies on no touch button and no touch button lies on it; what it does not
//    show scrolls into view (its last line ends inside it once it is scrolled to its end); and it stays off the brain
//    (the box the touch list of movements keeps clear of) and under the look-around hint, as it did.
//    (6 December 2026) At 375x667, 360x640 and 320x568 that left the card, short and opened with Info, 36 px tall: one
//    line of its title. Held upright, the card, short and opened with Info, now shows at least three lines of its text
//    (all of them where it has fewer), at 360x640 too, and the opened card keeps the same rules as the short one.
//  - The ways in. The command box, the only way to type a movement on a phone, opened from a link 103 by 21 px in the
//    bottom line; Skip step was 76 by 28 px; the bottom line's other links were 12 to 14 px tall. Now the touch set has
//    a Command button at least 44 px each way, which opens the box; Skip step is at least 44 px tall and lies on none
//    of the card's line above it; and on the pause page of a touch page the bottom line's links are at least 40 px
//    tall, under the pause page's card.
//  - A desktop page (1600x900, mouse) is as it was: no touch set, a small Skip step, the bottom line in one small line,
//    and the card in its corner, not scrolling.
//  - (8 December 2026, a play-test on phones) The status card. In a wide window it stands in the bottom left corner,
//    where the touch set's Out, In, Left and Right stand: at the full reading level at 844x390 the four buttons were
//    drawn on its words (card y 90-358, buttons y 188-280). Now, at every size here, the status card and the colour key
//    lie on no touch button, and a status card that is cut shows the rest by scrolling, under a finger too.
//  - (8 December 2026) The look-around hint. Held upright it stood at the top of the information band, 36 % of the
//    height up, and View and Pause stand 270 px up whatever the height: at 360x640 the hint (y 352-392) lay on View
//    (950 px2) and Pause (1503 px2) from the start. Now, at the start, with the card open and at the full reading
//    level, the hint lies on no touch button.
//    (8 December 2026) At the full reading level the colour key stands on the information band, lifted clear of the
//    limb buttons: at 390x844 the hint (y 482-522) lay on the key's last line of credits and on its "Sources and
//    rights" link (x 24-124, y 499-513), at 360x640 too. Now the hint lies on no line and no link of the status card,
//    the colour key and the information card, at the start, with the card open and at the full reading level.
//    Where the key stands in the hint's place the hint is not lifted over the key, onto the brain's areas (it would
//    lie at y 266-306 at 390x844): it stands between the two groups of touch buttons, under the key.
//  - (8 December 2026) The pause page's own controls. "Reset brain view" was 126 by 36 px on a row of its own, the
//    tutorial's "Hide" 49 by 30, the lists to choose from 25 px tall, the tick boxes 18 by 18. Now every button, list,
//    slider, heading that opens and tick box's row in the pause page's card is at least 44 px each way, and none lies
//    on another. A desktop page keeps the small sizes.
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
  // (6 December 2026) the card's rows of text that lie wholly inside it, unscrolled, and all its rows: line boxes whose
  // middles lie within 6 px of each other are one row (a title and the key cap beside it)
  let rows = null;
  if (cardShown) {
    const cb = card.getBoundingClientRect(), mids = [], inside = [];
    const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim() || !shown(n.parentElement)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) {
        if (!(r.height > 4 && r.height < 40 && r.width > 0)) continue;
        mids.push((r.top + r.bottom) / 2);
        if (r.top >= cb.top - 1 && r.bottom <= cb.bottom + 1) inside.push((r.top + r.bottom) / 2);
      }
    }
    const count = v => { let k = 0, last = -Infinity; for (const y of v.sort((a, b) => a - b)) { if (y - last > 6) k++; last = y; } return k; };
    rows = { shown: count(inside), all: count(mids) };
  }
  const toast = document.querySelector('.ns-shell-toast');
  const fit = s.moveChooser && s.moveChooser.fit && Array.isArray(s.moveChooser.fit.brain) ? s.moveChooser.fit.brain : null;
  const brain = fit ? { x0: fit[0], y0: fit[1], x1: fit[2], y1: fit[3] } : null;
  const skip = document.querySelector('button.ns-prompt-skip'), words = document.querySelector('.ns-prompt-words');
  const note = document.querySelector('.preview-note');
  return { mode: s.shell.mode, read: document.querySelector('#ns-app').dataset.nsRead, card: c, cardOnButtons: c ? buttons.reduce((n, b) => n + meet(c, b), 0) : 0, onTop, scroll, rows,
    toast: shown(toast) ? box(toast) : null, brain, cardOnBrain: meet(c, brain), buttons, skip: shown(skip) ? box(skip) : null,
    skipOnWords: shown(skip) && shown(words) ? meet(box(skip), box(words)) : 0,
    note: shown(note) ? box(note) : null, links: [...note.querySelectorAll('a, button')].filter(shown).map(e => ({ t: e.textContent.trim(), ...box(e) })),
    shellCard: (e => (shown(e) ? box(e) : null))(document.querySelector('.ns-shell-card')), dialog: document.querySelector('#ns-classic-command')?.open === true };
});
const size = b => `${Math.round(b.x1 - b.x0)}x${Math.round(b.y1 - b.y0)}`;
// (8 December 2026) what a finger can press in the pause page's card: buttons, links, lists, sliders, headings that
// open, and the row of each tick box (a tap anywhere on the row ticks the box)
const targets = page => page.evaluate(() => {
  const shown = e => { if (!e) return false; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.closest('[hidden]') && !e.closest('details:not([open]) > :not(summary)') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const card = document.querySelector('.ns-shell-card');
  if (!card) return [];
  return [...card.querySelectorAll('button, a[href], select, summary, input[type="range"], label:has(input[type="checkbox"])')].filter(shown).map(e => { const r = e.getBoundingClientRect(); return { t: /^(select|input)$/i.test(e.tagName) ? e.tagName.toLowerCase() + ' ' + (e.name || e.type) : (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30), x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; });
});
// (8 December 2026) the status card, the colour key and the look-around hint against the touch buttons and against the
// words of the cards: each `...On...` lists what is shared, as "name px2"
const around = page => page.evaluate(() => {
  const shown = e => { if (!e) return false; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); const shut = e.closest('details:not([open])'); if (shut && !e.closest('summary')) return false; return !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0; };
  const box = e => { const r = e.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; };
  const meet = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const on = (b, list) => list.filter(q => meet(b, q) >= 1).map(q => `${q.t} ${Math.round(meet(b, q))}`);
  const buttons = [...document.querySelectorAll('#ns-device-touch button')].filter(shown).map(b => ({ t: b.textContent.trim(), ...box(b) }));
  // the lines of words of a card as drawn (only what its own box shows of them), and its links and other controls
  const words = el => {
    const out = []; if (!shown(el)) return out;
    const own = box(el), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const keep = (t, r) => { const b = { t: t.trim().replace(/\s+/g, ' ').slice(0, 28), x0: Math.max(r.left, own.x0), y0: Math.max(r.top, own.y0), x1: Math.min(r.right, own.x1), y1: Math.min(r.bottom, own.y1) }; if (b.x1 - b.x0 > 1 && b.y1 - b.y0 > 1) out.push(b); };
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim() || !shown(n.parentElement)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 4) keep(n.textContent, r);
    }
    for (const a of el.querySelectorAll('a, summary, button')) if (shown(a)) keep(a.textContent, a.getBoundingClientRect());
    return out;
  };
  const status = document.querySelector('.ns-hud .ns-panel-info'), key = document.querySelector('.ns-hud .ns-panel-legend');
  const card = document.querySelector('.ns-infopanel'), toast = document.querySelector('.ns-shell-toast');
  const res = { toast: shown(toast) ? box(toast) : null, keyDocked: !!(key && key.getAttribute('data-ns-docked') === 'band') };
  res.toastOnButtons = res.toast ? on(res.toast, buttons) : [];
  res.toastOnWords = res.toast ? [...on(res.toast, words(status)), ...on(res.toast, words(key)), ...on(res.toast, words(card))] : [];
  for (const [k, el] of [['status', status], ['key', key]]) {
    if (!shown(el)) { res[k] = null; continue; }
    const b = box(el), cs = getComputedStyle(el), before = el.scrollTop;
    const onButtons = on(b, buttons), wordsOnButtons = words(el).flatMap(w => on(w, buttons).map(q => `${w.t}/${q}`));
    el.scrollTop = el.scrollHeight;
    const parts = [...el.querySelectorAll('*')].filter(e => shown(e) && e.children.length === 0 && e.textContent.trim());
    const last = parts.length ? Math.max(...parts.map(e => e.getBoundingClientRect().bottom)) : 0;
    res[k] = { box: [b.x0, b.y0, b.x1, b.y1].map(Math.round), onButtons, wordsOnButtons, overflowY: cs.overflowY, client: el.clientHeight, height: el.scrollHeight, lastBottom: Math.round(last), bottom: Math.round(b.y1), middle: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] };
    el.scrollTop = before;
  }
  return res;
});

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const [W, H] of [[390, 844], [844, 390], [375, 667], [360, 640], [320, 568]]) for (const edition of ['full', 'lite']) {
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
    // (12 December 2026) the startup card of the controls keeps the look-around hint unseen while it is there (quiet.css)
    // and stays its time from the page's start; a game that comes to play sooner keeps it longer after play begins (2.8 s
    // on a phone that plays 1.5 s sooner), so the start is measured once that card has gone
    await page.waitForFunction(() => !document.querySelector('.ns-keys.ns-ctl'), null, { timeout: 15_000 });
    const start = await measure(page);
    // the ways in, at the start: the touch set's Command button and Skip step
    const command = start.buttons.find(b => b.t === 'Command');
    rec.command = command ? size(command) : null;
    check(command && command.x1 - command.x0 >= 44 && command.y1 - command.y0 >= 44, `${name}: the touch set has a Command button at least 44 px each way (${rec.command})`);
    rec.skip = start.skip ? size(start.skip) : null;
    check(start.skip && start.skip.y1 - start.skip.y0 >= 44 && start.skip.x1 - start.skip.x0 >= 44, `${name}: Skip step is a finger's size (${rec.skip}; 76x28 before)`);
    // (a first form of the larger Skip step reached 8 px up into the line above it: a tap on that line skipped the step)
    check(start.skipOnWords === 0, `${name}: Skip step lies on none of the line above it (${Math.round(start.skipOnWords)} px2)`);
    // (8 December 2026) the look-around hint lies on no touch button: at the start, with the card open and at the full
    // reading level (hintRules, below)
    const hintRules = (a, when) => {
      if (H > W) check(a.toast, `${name}: the look-around hint shows ${when}`);
      check(a.toastOnWords.length === 0, `${name}: the look-around hint lies on no line and no link of a card ${when} (${a.toastOnWords.slice(0, 8).join(', ')})`);
      check(a.toastOnButtons.length === 0, `${name}: the look-around hint lies on no touch button ${when} (${a.toastOnButtons.join(', ')}; hint ${a.toast && [a.toast.x0, a.toast.y0, a.toast.x1, a.toast.y1].map(Math.round)})`);
    };
    const startAround = await around(page);
    rec.hint = startAround.toast && [startAround.toast.x0, startAround.toast.y0, startAround.toast.x1, startAround.toast.y1].map(Math.round);
    hintRules(startAround, 'at the start');
    // (and the hint is not put on the middle mark to clear the buttons: at 320x568, lifted over them, it would cover it)
    check(!(startAround.toast && startAround.toast.x0 < W / 2 && startAround.toast.x1 > W / 2 && startAround.toast.y0 < H / 2 && startAround.toast.y1 > H / 2), `${name}: the look-around hint does not cover the middle of the picture at the start (hint ${rec.hint})`);
    // the tutorial's first two taps on the ringed motor area; the card of that area opens
    let ring = await page.evaluate(() => { const m = document.querySelector('.ns-guide-mark-motor'); if (!m || m.hidden) return null; const r = m.getBoundingClientRect(); return r.width > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
    // (9 December 2026: the tutorial rings only a motor area that a tap there really presses. At 320x568 none is: the
    // strip is about 50 px wide behind the mirror body and the area names, so no ring shows, a sign points to the areas
    // and the step can only be skipped, which is an open fault of the layout. This case is about the card, so there it
    // opens the card as it did before that change: two taps on the place where the nearest area is drawn, the sign's
    // target, which press the mirror body's muscle in front of it and open the card of its area.)
    rec.opened = ring ? 'ring' : null;
    if (!ring && W <= 320) {
      const cue = await page.evaluate(() => window.__nsQA.inspect().motorCue ?? null);
      check(cue && cue.edge, `${name}: with no area a tap reaches, a sign points to the motor areas (${JSON.stringify(cue)})`);
      if (cue && Array.isArray(cue.to)) { ring = cue.to; rec.opened = 'sign'; }
    }
    assert.ok(ring, `${name}: the card's ring marks a motor area`);
    await tap(ring); await page.waitForTimeout(1500);
    await tap(ring); await page.waitForTimeout(2500);
    const m = await measure(page);
    rec.card = m.card && { box: [m.card.x0, m.card.y0, m.card.x1 - m.card.x0, m.card.y1 - m.card.y0].map(Math.round), scroll: m.scroll, rows: m.rows, onButtons: Math.round(m.cardOnButtons), onBrain: Math.round(m.cardOnBrain) };
    assert.ok(m.card, `${name}: the card of the tapped area shows`);
    // (the same rules for the card opened with Info, below)
    const cardRules = (m, what) => {
      check(m.cardOnButtons === 0, `${name}: the ${what} lies on no touch button (${Math.round(m.cardOnButtons)} px2; ${JSON.stringify(m.onTop)})`);
      const s = m.scroll;
      const whole = s.height <= s.client + 1, scrolls = /^(auto|scroll)$/.test(s.overflowY) && s.lastBottom <= s.cardBottom + 1;
      check(whole || scrolls, `${name}: the ${what} shows all its text, or scrolls it into view (${JSON.stringify(s)})`);
      check(m.cardOnBrain === 0, `${name}: the ${what} stays off the brain (${Math.round(m.cardOnBrain)} px2)`);
      // (8 December 2026: or over it, where the hint stands between the two groups of buttons, under the docked colour key)
      if (H > W && m.toast) check(m.card.y0 >= m.toast.y1 - 1 || m.toast.y0 >= m.card.y1 - 1, `${name}: the ${what} stands under the look-around hint, or clear over it (card ${Math.round(m.card.y0)}-${Math.round(m.card.y1)}, hint ${Math.round(m.toast.y0)}-${Math.round(m.toast.y1)})`);
      // (6 December 2026: at 375x667, 360x640 and 320x568 it was 36 px tall, one line of its title)
      if (H > W) check(m.rows && m.rows.shown >= Math.min(3, m.rows.all), `${name}: the ${what} shows at least three lines of its text, or all of them (${m.rows && m.rows.shown} of ${m.rows && m.rows.all}; ${Math.round(m.card.y1 - m.card.y0)} px tall)`);
    };
    cardRules(m, 'card');
    hintRules(await around(page), 'with the card open');
    // the card opened with Info ("more"), then the short card again (Info steps through more, off and back)
    const infoButton = m.buttons.find(b => b.t === 'Info');
    assert.ok(infoButton, `${name}: an Info button`);
    await tap(centre(infoButton));
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsRead === 'more', null, { timeout: 5000 });
    await page.waitForTimeout(1500);
    const more = await measure(page);
    rec.more = more.card && { box: [more.card.x0, more.card.y0, more.card.x1 - more.card.x0, more.card.y1 - more.card.y0].map(Math.round), rows: more.rows, onButtons: Math.round(more.cardOnButtons), onBrain: Math.round(more.cardOnBrain) };
    assert.ok(more.card, `${name}: the card opened with Info shows`);
    cardRules(more, 'card opened with Info');
    // (8 December 2026) at the full reading level the status card and the colour key show too: neither lies under a
    // touch button, and a status card that is cut shows its last line by scrolling, under a finger too
    const full = await around(page);
    rec.hintFull = full.toast && [full.toast.x0, full.toast.y0, full.toast.x1, full.toast.y1].map(Math.round);
    hintRules(full, 'at the full reading level');
    // (and it is not lifted over a docked colour key, onto the brain's areas)
    rec.hintFull = full.toast && [full.toast.x0, full.toast.y0, full.toast.x1, full.toast.y1].map(Math.round);
    rec.keyDocked = full.keyDocked;
    if (full.toast && full.key && full.keyDocked) check(full.toast.y0 >= full.key.box[1], `${name}: at the full reading level the look-around hint does not stand above the docked colour key (hint ${rec.hintFull}, key ${full.key.box})`);
    rec.status = full.status && { box: full.status.box, onButtons: full.status.onButtons, client: full.status.client, height: full.status.height, overflowY: full.status.overflowY };
    rec.key = full.key && { box: full.key.box, onButtons: full.key.onButtons };
    assert.ok(full.status, `${name}: the status card shows at the full reading level`);
    check(full.status.onButtons.length === 0, `${name}: the status card lies under no touch button (${full.status.onButtons.join(', ')}; its words: ${full.status.wordsOnButtons.slice(0, 6).join(', ')})`);
    check(!full.key || full.key.onButtons.length === 0, `${name}: the colour key lies under no touch button (${full.key && full.key.onButtons.join(', ')})`);
    if (full.status.height > full.status.client + 1) {
      check(/^(auto|scroll)$/.test(full.status.overflowY) && full.status.lastBottom <= full.status.bottom + 1, `${name}: a status card that is cut scrolls its last line into view (${JSON.stringify(rec.status)}, last line ${full.status.lastBottom} against ${full.status.bottom})`);
      // a finger's drag upward on the card scrolls it
      const [fx, fy] = full.status.middle;
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fx, y: fy + 30, id: 1 }] });
      for (let i = 1; i <= 6; i++) { await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: fx, y: fy + 30 - 10 * i, id: 1 }] }); await page.waitForTimeout(30); }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(500);
      rec.statusDragged = await page.evaluate(() => { const e = document.querySelector('.ns-hud .ns-panel-info'), v = e.scrollTop; e.scrollTop = 0; return v; });
      check(rec.statusDragged > 10, `${name}: a finger's drag scrolls the status card (${rec.statusDragged} px)`);
    }
    for (const next of ['off', 'read']) { await tap(centre(infoButton)); await page.waitForFunction(v => document.querySelector('#ns-app')?.dataset.nsRead === v, next, { timeout: 5000 }); await page.waitForTimeout(400); }
    await page.waitForTimeout(600);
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
    // (8 December 2026) every control of the pause page's card is a finger's size, and none lies on another
    const ts = await targets(page);
    rec.paused.targets = ts.map(t => `${t.t} ${size(t)}`);
    const small = ts.filter(t => t.x1 - t.x0 < 43.5 || t.y1 - t.y0 < 43.5);
    check(ts.length >= 8 && small.length === 0, `${name}: on the pause page every control is at least 44 px each way (${ts.length} controls; too small: ${small.map(t => `${t.t} ${size(t)}`).join(', ')})`);
    const shared = [];
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i], b = ts[j], v = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)); if (v >= 1) shared.push(`${a.t} / ${b.t}: ${Math.round(v)} px2`); }
    check(shared.length === 0, `${name}: on the pause page no control lies on another (${shared.join('; ')})`);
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
    // (8 December 2026) the pause page's controls keep their desktop sizes
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused');
    await page.waitForTimeout(800);
    const ts = await targets(page);
    rec.targets = ts.map(t => `${t.t} ${size(t)}`);
    const lists = ts.filter(t => /^select/.test(t.t)), hide = ts.find(t => t.t === 'Hide');
    check(lists.length >= 2 && lists.every(t => t.y1 - t.y0 < 34) && hide && hide.y1 - hide.y0 < 36, `${name}: the pause page's lists and the tutorial's Hide keep their desktop sizes (${rec.targets.join(', ')})`);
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

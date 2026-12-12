// 2 December 2026 (a phone check at 390x844 with touch): the tutorial played to its end with a finger alone, in Chromium
// with touch emulation and a phone's user agent (the game picks its software drawing there by itself). Before: the
// first step could not be done by touch, no step could be skipped by touch, step 4 showed the up and down arrow keys
// while the touch arrows move the limb, the last step ("Press R") could not be done by touch and its card came back
// after every reload, the tip lay on the hint line, the brain arrows' captions lay on the hint line and on the tip, and
// every line named keys or the mouse. Now:
//  - the game marks the touch set (data-ns-touch) and its words name the finger actions and the touch buttons: the hint,
//    the card's line and its skip button (the touch tutorial's own words, ns-text GUIDE.touchGoals and SHELL, read here
//    from the tree under test), the pause page;
//  - a tap on the area the card's ring marks does step 1, a second tap step 2, a limb button step 3, a drag of empty
//    space step 4; the Info button does step 10 and steps the information read, more, off, read;
//  - the touch arrows do step 5 (Draw in held until the card asks for a swing, then the left swing arrow held); the skip
//    button skips step 6; step 7 is done with the aim first, as its line says: empty space is dragged until the
//    crosshair is on the brain (at the step's start it is on the mirror body, which Grip would take), then Grip is held
//    with one finger while a second finger's drag carries the brain; a drag that starts on the brain does step 8; View,
//    a second in the view from behind, and View again do step 9;
//  - the step is saved, and after a reload no step card comes back;
//  - the tip at step 4 lies on none of the hint line, the information card, the touch buttons and the limb buttons; step
//    8 shows no arrow captions (3 December 2026: the brain's arrows and their captions went with dbdad5c, and the brain
//    is turned by a drag).
// 9 December 2026 (a play-test of the tutorial on phones):
//  - the list of an area's movements that the taps of steps 1 and 2 open is put away when the card goes on to step 3,
//    and is not shown when the tutorial is complete (it stayed open to the end, over the last line and the status card);
//  - in step 7, after the second finger's carry, Left is held for 1.2 s with Grip still held, as a first-time player may
//    do it; the brain then still shows its ring in the picture at step 8 (the carry took it out of the picture, 4.5 m
//    to the side, and step 8 had no brain to drag).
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
const NT = await import(pathToFileURL(resolve(root, 'scene/src/ns-text.mjs')));
const TOUCH = NT.GUIDE.touchGoals;
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
// Words a touch player cannot act on: keys, the mouse, a click.
const KEY_WORDS = /\b(?:Press|press|Enter|Esc|Space|Shift|[Cc]lick|mouse)\b|\bM:|W A S D|(?:^|[\s(])[WASDERM](?=[\s,).:]|$)/;
const errors = [];
const report = { errors, steps: [] };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: PHONE_UA });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(String(error)));
  const client = await context.newCDPSession(page);
  const send = (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const tap = async ([x, y]) => { await send('touchStart', [{ x, y, id: 1 }]); await page.waitForTimeout(60); await send('touchEnd', []); };
  const drag = async (x, y0, y1, x1 = x) => {
    await send('touchStart', [{ x, y: y0, id: 1 }]);
    for (let i = 1; i <= 14; i++) { await send('touchMove', [{ x: x + (x1 - x) * i / 14, y: y0 + (y1 - y0) * i / 14, id: 1 }]); await page.waitForTimeout(50); }
    await page.waitForTimeout(80);
    await send('touchEnd', []);
  };
  const centre = async sel => { const b = await page.locator(sel).first().boundingBox(); assert.ok(b, `${sel} is on the page`); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const count = () => page.evaluate(() => { const p = document.querySelector('.ns-prompt'); return p && !p.hidden ? document.querySelector('.ns-prompt-count').textContent : ''; });
  const waitCount = async (want, what) => {
    try { await page.waitForFunction(w => { const p = document.querySelector('.ns-prompt'); return p && !p.hidden && document.querySelector('.ns-prompt-count').textContent === w; }, want, { timeout: 12_000 }); }
    catch { assert.fail(`${what}: the card should read ${want}, it reads "${await count()}"`); }
    report.steps.push(want);
  };
  const card = () => page.evaluate(() => {
    const p = document.querySelector('.ns-prompt'), c = document.querySelector('.ns-prompt-count');
    const button = document.querySelector('button.ns-prompt-skip');
    return { count: c.textContent, words: document.querySelector('.ns-prompt-words').textContent, keys: [...p.querySelectorAll('kbd')].map(k => k.textContent),
      skip: document.querySelector('.ns-prompt-skip').textContent, skipButton: Boolean(button && button.isConnected && button.getBoundingClientRect().height > 0),
      gesture: p.dataset.nsGesture || null, picture: getComputedStyle(c, '::after').backgroundImage };
  });
  // the boxes of what a caption or the tip must not lie on, and the overlaps (CSS px2)
  const overlaps = (sel, against) => page.evaluate(([sel, against]) => {
    const shown = e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const out = [], items = [...document.querySelectorAll(sel)].filter(shown);
    for (const a of items) for (const b of [...document.querySelectorAll(against)].filter(shown)) {
      if (a === b) continue;
      const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
      const ox = Math.min(p.right, q.right) - Math.max(p.left, q.left), oy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (ox > 0.5 && oy > 0.5) out.push(`${a.textContent.trim().slice(0, 40)} on ${(b.className || b.tagName).toString().slice(0, 30)} ${b.textContent.trim().slice(0, 20)}: ${Math.round(ox * oy)} px2`);
    }
    return { n: items.length, out };
  }, [sel, against]);
  const CARDS = '.ns-shell-toast, .ns-infopanel, #ns-device-touch button, .ns-limbs';
  // a finger held on a touch button until the page says so (at most ms), then lifted; true when the page said so
  const holdUntil = async (sel, done, arg, ms) => {
    const [x, y] = await centre(sel);
    await send('touchStart', [{ x, y, id: 1 }]);
    let ok = true;
    try { await page.waitForFunction(done, arg, { timeout: ms }); } catch { ok = false; }
    await send('touchEnd', []);
    return ok;
  };
  // the card's line once its short word of praise for the step before has gone
  const waitWords = async want => {
    try { await page.waitForFunction(w => document.querySelector('.ns-prompt-words').textContent === w, want, { timeout: 8000 }); }
    catch { assert.fail(`the card should say "${want}", it says "${(await card()).words}"`); }
    return card();
  };
  const cardReads = want => { const p = document.querySelector('.ns-prompt'); return Boolean(p && !p.hidden && document.querySelector('.ns-prompt-count').textContent === want); };
  // what the crosshair is on (what Grip would take), and the centre of the ring the card puts on the brain
  const aim = () => page.evaluate(() => { const t = window.__nsQA.inspect().controlTargets; return { front: t.front, arrow: t.arrow === true, at: t.at }; });
  const brainRing = () => page.evaluate(() => { const m = document.querySelector('.ns-guide-mark-brain'); if (!m || m.hidden) return null; const r = m.getBoundingClientRect(); return r.width > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
  // a finger's drag of empty space by (dx, dy) from between the two groups of buttons: it turns the look
  const lookDrag = async (dx, dy) => {
    await send('touchStart', [{ x: 192, y: 690, id: 1 }]);
    for (let i = 1; i <= 8; i++) { await send('touchMove', [{ x: 192 + dx * i / 8, y: 690 + dy * i / 8, id: 1 }]); await page.waitForTimeout(30); }
    await send('touchEnd', []);
    await page.waitForTimeout(250);
  };

  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.removeItem('neurosurge.guide.v1'); } catch { /* none */ } });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
  await page.waitForTimeout(2500);

  // 1. the touch set and its words
  const start = await page.evaluate(() => ({
    touch: document.querySelector('#ns-app').dataset.nsTouch || null,
    hint: document.querySelector('.ns-shell-toast')?.textContent || '',
    buttons: [...document.querySelectorAll('#ns-device-touch button')].map(b => [b.textContent.trim(), b.getAttribute('aria-label') || '']),
    caption: document.querySelector('.ns-touch-caption')?.textContent || ''
  }));
  report.start = start;
  assert.equal(start.touch, 'true', 'the game marks the touch set on a phone');
  assert.equal(start.hint, NT.SHELL.touchLookHint, 'the hint is the touch hint');
  assert.doesNotMatch(start.hint, KEY_WORDS, `the hint: ${start.hint}`);
  assert.match(start.hint, /\bPause\b/, 'the hint names the Pause button');
  assert.ok(start.buttons.some(([t]) => t === 'Info'), 'an Info button');
  // (the movement buttons carry their words, Out, In, Left and Right; the arrows' caption is gone with the arrows)
  assert.deepEqual(start.buttons.filter(([t]) => /^(?:Out|In|Left|Right)$/.test(t)).map(([t]) => t), ['Out', 'In', 'Left', 'Right']);
  assert.equal(start.caption, '');
  let c = await card();
  report.card1 = c;
  assert.equal(c.count, '1/10');
  assert.doesNotMatch(c.words, KEY_WORDS, `step 1: ${c.words}`);
  assert.equal(c.words, TOUCH.lookStrip);
  assert.equal(c.skip, TOUCH.skip);
  assert.doesNotMatch(c.skip, KEY_WORDS, `the skip words: ${c.skip}`);
  assert.ok(c.skipButton, 'the skip is a button');
  // (its size is written to the report and not checked: the touch tutorial's button is lower than the other touch buttons)
  report.skipButton = await page.evaluate(() => { const r = document.querySelector('button.ns-prompt-skip').getBoundingClientRect(); return { width: Math.round(r.width), height: Math.round(r.height) }; });
  const cardOn = await overlaps('.ns-prompt', `${CARDS}, .ns-tip`);
  assert.deepEqual(cardOn.out, [], 'the step card lies on no other card, the hint line or a touch button');
  assert.equal(c.gesture, null, 'beside the touch words the card shows no picture of a mouse');

  // 2. steps 1 and 2: a tap on the area the card's ring marks, twice
  const ring = await page.evaluate(() => { const m = document.querySelector('.ns-guide-mark-motor'); if (!m || m.hidden) return null; const r = m.getBoundingClientRect(); return r.width > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
  assert.ok(ring, 'the card\'s ring marks a motor area');
  await tap(ring);
  await waitCount('2/10', 'a tap on the coloured area');
  await page.waitForTimeout(1200);
  const listShown = () => page.evaluate(() => { const b = document.querySelector('.ns-move-chooser'); if (!b || b.hidden) return null; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; });
  report.list2 = await listShown();
  assert.ok(report.list2, 'the tap on the area lists its movements');
  await tap(ring);
  await waitCount('3/10', 'a second tap on it');
  try { await page.waitForFunction(() => { const b = document.querySelector('.ns-move-chooser'); return !b || b.hidden; }, null, { timeout: 3000 }); } catch { /* said below */ }
  report.list3 = await listShown();
  assert.equal(report.list3, null, `on to step 3, the list of the area's movements is put away (${JSON.stringify(report.list3)})`);

  // 3. step 3: the Left leg button; step 4's card and the tip beside the crosshair. (The taps made the pointer the aim; a
  // small drag of empty space sideways and back gives the aim back to the crosshair, where the chosen limb's tip shows.)
  await drag(192, 690, 690, 222);
  await drag(222, 690, 690, 192);
  await page.waitForTimeout(800);
  await tap(await centre('.ns-limbs button[aria-label="Left leg"]'));
  await waitCount('4/10', 'the Left leg button');
  await page.waitForTimeout(1500);
  c = await card();
  report.card4 = c;
  assert.equal(c.keys.filter(k => /[↑↓]/.test(k)).length, 0, 'step 4 shows no up or down arrow key');
  assert.equal(c.words, TOUCH.aimJoint);
  assert.doesNotMatch(c.words, KEY_WORDS, `step 4: ${c.words}`);
  assert.equal(c.gesture, null);
  const tip4 = await overlaps('.ns-tip', CARDS);
  report.tip4 = tip4;
  assert.equal(tip4.n, 1, 'the chosen limb\'s tip shows beside the crosshair');
  assert.deepEqual(tip4.out, [], 'the tip lies on no card, the hint line or a touch button');
  const tipWords = await page.evaluate(() => [...document.querySelectorAll('.ns-tip')].filter(e => !e.hidden).map(e => e.textContent).join(' '));
  assert.doesNotMatch(tipWords, KEY_WORDS, `the tip: ${tipWords}`);

  // 4. step 4: a finger drags empty space up, between the two groups of buttons
  await drag(192, 690, 610);
  await waitCount('5/10', 'a drag of empty space up');
  c = await card();
  report.card5 = c;
  assert.deepEqual(c.keys, [], 'step 5 names the arrows in words and draws no key');
  assert.doesNotMatch(c.words, KEY_WORDS, `step 5: ${c.words}`);
  await page.waitForTimeout(1200);
  const tip5 = await overlaps('.ns-tip', CARDS);
  report.tip5 = tip5;
  assert.deepEqual(tip5.out, [], 'looked up, the tip lies on no card either');

  // 5. step 5 with the touch arrows: Draw in is held until the card asks for a swing, then the left swing arrow until
  // the step is done (the card asks for a side arrow). The left arrow swings the left leg out, past the left arm, which the
  // lift and the draw-in have left it leaning on: held there the leg once stayed where it was (its end moved 2 cm in
  // 3 s in 4 of 6 fresh pages) and only the right arrow finished the step. Where the left arrow did finish it then,
  // the leg crept: 2.5 to 5.6 s at 0.7 to 1.4 cm a second. Now the step takes about a second, at 6 to 9 cm a second,
  // so the pace is checked too.
  assert.ok(await holdUntil('#ns-device-touch [data-hold="back"]', want => document.querySelector('.ns-prompt-words').textContent === want, TOUCH.moveHandNeedX, 8000),
    `Draw in, held: the card asks for a swing (${(await card()).words})`);
  const legEnd = () => page.evaluate(() => window.__nsQA.inspect().limbs.ends.leftLeg.end);
  const endBefore = await legEnd(), swingStart = Date.now();
  const swung = await holdUntil('#ns-device-touch [data-hold="left"]', cardReads, '6/10', 6000);
  const endAfter = await legEnd();
  report.swing = { side: 'left', done: swung, ms: Date.now() - swingStart, endMovedMm: Math.round(Math.hypot(endAfter[0] - endBefore[0], endAfter[1] - endBefore[1], endAfter[2] - endBefore[2]) * 1000) };
  assert.ok(swung, `the left swing arrow, held, finishes step 5 (the leg's end moved ${report.swing.endMovedMm} mm in ${report.swing.ms} ms)`);
  assert.ok(report.swing.endMovedMm * 1000 >= 20 * report.swing.ms, `held, the left swing arrow moves the leg's end at least 2 cm a second (${report.swing.endMovedMm} mm in ${report.swing.ms} ms)`);
  await waitCount('6/10', 'the touch arrows');

  // step 6 skipped with the card's button
  await page.waitForTimeout(400);
  await tap(await centre('button.ns-prompt-skip'));
  await waitCount('7/10', 'the skip button');

  // step 7 with the aim first, as its line says. The crosshair starts on the mirror body, so empty space is dragged until the crosshair is
  // on the brain (the card's ring shows where it is; an arrow tip in front of it does not count), then Grip is held with
  // one finger and a second finger's drag turns the look, which carries the brain.
  c = await waitWords(TOUCH.dragBrain);
  report.card7 = c;
  assert.ok(c.words.indexOf('brain') < c.words.indexOf('Grip'), 'the line names the aim before Grip');
  assert.ok(c.keys.length > 0 && c.keys.every(k => k === 'Grip'), 'step 7 draws the Grip button it names as a cap');
  const card7On = await overlaps('.ns-prompt', `${CARDS}, .ns-tip, .ns-guide-mark`);
  assert.deepEqual(card7On.out, [], 'the longer line keeps the step card off the other cards and the marks');
  const view0 = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  report.aim7 = [];
  const gain = [-1.6, -1.6]; // how far the picture moves for a finger's drag, measured again after each drag
  // (the ring is found over a few frames, at a place where a press takes the brain: after a long swing the drawn-in leg
  // covers part of the brain and the ring takes longer, so it is waited for, at most 3 s)
  const ringSoon = async () => { for (let k = 0; k < 15; k++) { const r = await brainRing(); if (r) return r; await page.waitForTimeout(200); } return null; };
  for (let i = 0; i < 8; i++) {
    const a = await aim(), ring7 = /^brain/.test(a.front || '') && !a.arrow ? await brainRing() : await ringSoon();
    report.aim7.push({ ...a, ring: ring7 && ring7.map(Math.round) });
    if (/^brain/.test(a.front || '') && !a.arrow) break;
    assert.ok(ring7, 'the card\'s ring marks the brain');
    let need = [view0[0] - ring7[0], view0[1] - ring7[1]];
    if (Math.hypot(...need) < 8) need = [0, 16]; // on the ring, yet an arrow tip is in front: a little lower
    const by = need.map((n, k) => Math.max(-150, Math.min(150, n / gain[k])));
    await lookDrag(by[0], by[1]);
    const now = await brainRing();
    if (now) for (const k of [0, 1]) { const g = Math.abs(by[k]) > 10 ? (now[k] - ring7[k]) / by[k] : 0; if (Math.abs(g) > 0.15) gain[k] = g; }
  }
  const aimed = await aim();
  assert.ok(/^brain/.test(aimed.front || '') && !aimed.arrow, `drags of empty space put the crosshair on the brain (${JSON.stringify(report.aim7)})`);
  const grip = await centre('#ns-device-touch [data-hold="grip"]');
  const brainAt = () => page.evaluate(() => { const s = window.__nsQA.inspect().state; return { held: s.objectCarry.held === true ? s.objectCarry.target : null, yaw: s.activity.brainPlacement.yaw }; });
  const before7 = await brainAt();
  await send('touchStart', [{ x: grip[0], y: grip[1], id: 1 }]);
  try { await page.waitForFunction(() => window.__nsQA.inspect().state.objectCarry.held === true, null, { timeout: 5000 }); } catch { /* the check below says what is held */ }
  assert.equal((await brainAt()).held, 'brain', 'Grip, held with the crosshair on the brain, takes the brain');
  await send('touchStart', [{ x: grip[0], y: grip[1], id: 1 }, { x: 192, y: 690, id: 2 }]);
  for (let i = 1; i <= 10; i++) { await send('touchMove', [{ x: grip[0], y: grip[1], id: 1 }, { x: 192 - 6 * i, y: 690, id: 2 }]); await page.waitForTimeout(40); }
  await page.waitForTimeout(120);
  const carried7 = await brainAt();
  // (9 December 2026) then, Grip still held, Left is held for 1.2 s: the keys' carry to the side. (A third finger: the
  // drag's finger stays where it stopped, so no finger is lifted before Grip is.)
  const left = await centre('#ns-device-touch [data-hold="left"]');
  await send('touchStart', [{ x: grip[0], y: grip[1], id: 1 }, { x: 132, y: 690, id: 2 }, { x: left[0], y: left[1], id: 3 }]);
  await page.waitForTimeout(1200);
  const keyed7 = await page.evaluate(() => { const c = window.__nsQA.inspect().state.objectCarry; return { held: c.held === true ? c.target : null, offset: (c.brainKeyOffset || []).map(v => Math.round(v * 100) / 100) }; });
  await send('touchEnd', [{ x: grip[0], y: grip[1], id: 1 }]);
  await send('touchEnd', []);
  report.carry7 = { from: before7.yaw, to: carried7.yaw, keyed: keyed7 };
  assert.equal(carried7.held, 'brain', 'the brain stays held while the second finger drags');
  assert.ok(Math.abs(carried7.yaw - before7.yaw) >= 0.12, `the second finger's drag carries the brain (${before7.yaw} to ${carried7.yaw} rad)`);
  assert.equal(keyed7.held, 'brain', 'and while Left is held');
  assert.ok(Math.hypot(...keyed7.offset) >= 0.5, `Left, held with Grip, carries the brain to the side (${JSON.stringify(keyed7.offset)} m)`);
  await waitCount('8/10', 'Grip let go after the carry');
  assert.equal((await brainAt()).held, null, 'Grip lifted: nothing is held');
  // the brain is still in the picture: the card's ring stands on it, inside the window (it waits for a place where a press
  // takes the brain, at most 3 s)
  report.ring8 = null;
  for (let k = 0; k < 15 && !report.ring8; k++) { report.ring8 = await brainRing(); if (!report.ring8) await page.waitForTimeout(200); }
  report.ring8 = report.ring8 && report.ring8.map(Math.round);
  assert.ok(report.ring8 && report.ring8[0] >= 0 && report.ring8[0] <= 390 && report.ring8[1] >= 0 && report.ring8[1] <= 844,
    `after Grip with Left the brain's ring is in the picture at step 8 (${JSON.stringify(report.ring8)}; the brain's offset ${JSON.stringify(keyed7.offset)} m)`);
  // and most of the brain, not a strip of it at the edge: the share of its sample points in the picture, as the scene counts
  // them for the lost-brain tips
  report.seen8 = await page.evaluate(() => { const l = window.__nsQA.inspect({ labels: true }).scene?.labels; return l && l.brainSeen && Number.isFinite(l.brainSeen.share) ? Math.round(l.brainSeen.share * 100) / 100 : null; });
  assert.ok(report.seen8 !== null && report.seen8 >= 0.5, `most of the brain is in the picture at step 8 (the share of it seen: ${report.seen8})`);

  // 6. step 8 with the look lowered so that the whole brain shows above the hint line, and with it raised so that the
  // brain is low in the picture. (3 December 2026: until dbdad5c, "Control and activate limbs directly in first-person
  // play", the step showed the brain arrows' captions, and none could lie on a card, the tip or another caption. The
  // arrows went with that change and the brain is turned by a drag, so the step shows no caption at all.)
  report.captions = {};
  for (const [name, dy] of [['carried', 0], ['look lowered', 100], ['look raised', -140]]) {
    if (dy) await lookDrag(0, dy);
    await page.waitForTimeout(2200);
    assert.equal(await count(), '8/10', `still at step 8 (${name})`);
    const caps = await overlaps('.ns-arrow-tip', `${CARDS}, .ns-tip, .ns-arrow-tip`);
    report.captions[name] = caps;
    assert.equal(caps.n, 0, `no arrow caption is shown (${name}: ${caps.n})`);
  }

  // 7. the pause page, opened and closed by touch
  await tap(await centre('#ns-device-touch [data-control="pause"]'));
  await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'paused');
  const pause = await page.evaluate(() => {
    const shown = e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.closest('[hidden]') && cs.display !== 'none' && r.width > 0; };
    const card = document.querySelector('.ns-shell-card');
    return [...card.querySelectorAll('.ns-shell-actions button, .ns-menu')].filter(shown).map(e => e.innerText.replace(/\s+/g, ' ')).join(' | ');
  });
  report.pause = pause.slice(0, 400);
  assert.doesNotMatch(pause, /Capture mouse|\(Esc\)/, 'no Capture mouse, and Resume names no key');
  assert.doesNotMatch(pause, KEY_WORDS, 'the pause page names no key');
  for (const name of ['View', 'Info', 'Pause', 'Grip', 'Turn', 'Drag empty space']) assert.ok(pause.includes(name), `the pause page names ${name}`);
  await tap(await centre('.ns-shell-actions .ns-shell-play'));
  await page.waitForFunction(() => window.__nsQA.inspect().shell.mode === 'playing');
  await page.waitForTimeout(800);

  // 8. step 8: a finger's drag that starts on the brain turns the brain and leaves the look alone. With the look raised
  // the brain fills the lower half of the picture, so the drag starts between the two groups of buttons, unless the
  // drawn-in thigh is seen there in front of the brain (it is after the swing to the left, and a drag that starts on it
  // turns the leg): then at the first of a few other points clear of the buttons where the page says a press would turn
  // the brain. A press anywhere else is taken away again as a cancelled touch, which is no tap and no drag.
  // (5 December 2026: the lifted left thigh can cover all of those other points, and the check then failed where the
  // step could be done. Where none of them turns the brain, the search goes on round the ring the card puts on the brain,
  // out to 200 px, and then over the whole picture in steps of 30 px, as browser-limb-stuck searches for a limb: only
  // where the picture itself takes the press (not a button, a card or a label), at most 120 presses. The check still
  // fails where no press anywhere would turn the brain.)
  const lookNow = () => page.evaluate(() => { const c = window.__nsQA.inspect().controls; return [c.yaw, c.pitch]; });
  const look8 = await lookNow();
  let start8 = null;
  report.press8 = [];
  const onPicture = ([x, y]) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return Boolean(e && e.tagName === 'CANVAS'); }, [x, y]);
  const pressTurns = async ([x, y]) => {
    await send('touchStart', [{ x, y, id: 1 }]);
    await page.waitForTimeout(120);
    const turns = await page.evaluate(() => { const d = window.__nsQA.inspect().controls.drag; return d ? d.target : null; });
    report.press8.push([x, y, turns]);
    if (turns === 'brain') return true;
    await send('touchCancel', []);
    await page.waitForTimeout(200);
    return false;
  };
  for (const at of [[192, 690], [192, 640], [80, 480], [130, 495], [40, 500], [250, 490], [330, 500], [160, 720], [225, 720]]) if (await pressTurns(at)) { start8 = at; break; }
  if (!start8) {
    const tried = new Set(report.press8.map(([x, y]) => `${x},${y}`)), wider = [];
    const ring8 = await brainRing();
    if (ring8) for (let r = 20; r <= 200; r += 20) for (let k = 0; k < 8; k++) wider.push([Math.round(ring8[0] + r * Math.cos(k * Math.PI / 4)), Math.round(ring8[1] + r * Math.sin(k * Math.PI / 4))]);
    for (let y = 150; y <= 780; y += 30) for (let x = 15; x <= 375; x += 30) wider.push([x, y]);
    let presses = 0;
    for (const at of wider) {
      if (presses >= 120) break;
      if (at[0] < 4 || at[0] > 386 || at[1] < 4 || at[1] > 840 || tried.has(`${at[0]},${at[1]}`)) continue;
      tried.add(`${at[0]},${at[1]}`);
      if (!(await onPicture(at))) continue;
      presses++;
      if (await pressTurns(at)) { start8 = at; break; }
    }
    report.press8wider = { ring: ring8 && ring8.map(Math.round), presses };
  }
  assert.ok(start8, `a press at one of the points would turn the brain (${JSON.stringify(report.press8)})`);
  const dx8 = start8[0] > 330 ? -5 : 5; // (a point found near the right edge drags to the left, within the page)
  for (let i = 1; i <= 10; i++) { await send('touchMove', [{ x: start8[0] + dx8 * i, y: start8[1], id: 1 }]); await page.waitForTimeout(40); }
  await send('touchEnd', []);
  await waitCount('9/10', 'a drag that starts on the brain');
  report.look8 = [look8, await lookNow()];
  assert.deepEqual(report.look8[1], look8, 'the drag turned the brain, not the look');

  // step 9: View shows the body from behind, the card then says how to go back, and after a second there (the step asks
  // for one, in the game's own time) View again finishes it
  c = await waitWords(TOUCH.thirdPerson);
  const viewButton = await centre('#ns-device-touch [data-control="view"]');
  await tap(viewButton);
  await page.waitForFunction(want => document.querySelector('.ns-prompt-words').textContent === want, TOUCH.thirdPersonBack, { timeout: 8000 });
  const behindAt = await page.evaluate(() => window.__nsQA.inspect().state.t);
  assert.ok(Number.isFinite(behindAt), 'the game\'s time can be read');
  await page.waitForFunction(t0 => window.__nsQA.inspect().state.t - t0 >= 1.1, behindAt, { timeout: 20_000 });
  await tap(viewButton);
  await waitCount('10/10', 'View, a second from behind, View again');

  // step 10 done with the Info button, which steps the information read, more, off, read
  c = await waitWords(TOUCH.readInfo);
  report.card10 = c;
  assert.deepEqual(c.keys, ['Info']);
  const reads = [await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead)];
  const info = await centre('#ns-device-touch [data-control="info"]');
  for (let i = 0; i < 3; i++) {
    await tap(info);
    await page.waitForFunction(was => document.querySelector('#ns-app').dataset.nsRead !== was, reads[reads.length - 1]);
    reads.push(await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead));
  }
  report.reads = reads;
  assert.deepEqual(reads, ['read', 'more', 'off', 'read'], 'Info steps the information as R does');
  await page.waitForFunction(() => /readInfo/.test(localStorage.getItem('neurosurge.guide.v1') || ''));
  report.saved = await page.evaluate(() => JSON.parse(localStorage.getItem('neurosurge.guide.v1')).done.length);
  assert.equal(report.saved, 10, 'all ten steps are saved');
  // (9 December 2026) the tutorial is complete: no list of movements lies over its last line or the status card
  report.listEnd = await listShown();
  assert.equal(report.listEnd, null, `the tutorial complete, no list of movements is shown (${JSON.stringify(report.listEnd)})`);

  // 9. after a reload no step card comes back
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 240_000 });
  await page.waitForTimeout(2500);
  report.afterReload = await count();
  assert.equal(report.afterReload, '', 'no step card after a reload');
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

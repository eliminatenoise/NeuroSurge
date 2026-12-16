// 2 December 2026 (ns-app TOUCH_CHOOSER), in Chromium as a 390x844 phone (touch, an iPhone's user agent, the software
// drawing it chooses by itself), the tutorial skipped. Every movement place on a phone was smaller than a fingertip (the
// hip's 10 to 25 square px, with no 3 by 3 spot), so a tap a few px off started a neighbour or nothing. Now the area the
// aim is on lists its movements by name. Checked: after a tap on the right hip, the list (at the top right) names its six
// movements, each name is tall enough for a finger, and the list lies on no movement place; a tap on each name starts
// that movement, the part returns and the list stays; the view does not move; a tap on no area takes the list away.
// With a mouse there is no list (tests/touch-chooser.test.mjs).
// The check of the list added four more windows. A phone held sideways (844x390 and 667x375), where the one-column list
// reached under the touch buttons (at 844x390 half of "Turn thigh inward" lay under View and a tap on it changed the
// view; at 667x375 the last two names were 35 % and 42 % covered): for the hip, the right shoulder (six names) and the
// lips (five), the list meets no touch button, every name is the top thing at its own middle, and a tap on the last name
// starts its movement. The tutorial on at 390x844: the list is off the tutorial's card and the cue's name is off the
// list (the list began at x = 234 over the card's right end at 252, and "Motor area - Right shoulder" stayed under it).
// A window with a mouse whose screen is also touched (1280x800): a tap lists the area's movements and the next mouse
// click puts the list away (it stayed for good after one touch). And in every window the page keeps the same number of listeners however often the list is drawn.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const { placeSpots, placeSpotsClear } = await import(pathToFileURL(resolve(root, 'tests/place-spots.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const errors = [];
const report = { errors, chooser: [], windows: [] };
let browser;

const meet = (a, b) => Boolean(a && b && Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]));

/** One window: { page, tap, state, settle, readList, spots, close }. phone: an iPhone's context; else a desktop window
 * whose pointer is a mouse (its screen is touched all the same, through the debugger), with the software drawing.
 * tutorial: left on. */
async function open({ width, height, phone = true, tutorial = false }) {
  const context = await browser.newContext(phone ? { viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: IPHONE } : { viewport: { width, height } });
  const page = await context.newPage();
  // (the look follows the pointer by default now, cursorLook; the desktop window points at places with the free mouse
  // pointer, so it turns cursorLook off in the stored settings, as the pause page's switch does)
  if (!phone) await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(120_000);
  page.on('pageerror', error => errors.push(`${width}x${height}: ${String(error)}`));
  await page.goto('http://' + host + '/scene/example/preview.html' + (phone ? '' : '?graphics=software'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 300_000 });
  await page.waitForTimeout(2000);
  if (!tutorial) { for (let i = 0; i < 12 && (await page.evaluate(() => document.querySelector('.ns-prompt-count')?.textContent ?? '')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } }
  await page.waitForTimeout(500);
  const cdp = await context.newCDPSession(page);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const state = () => page.evaluate(() => { const s = window.__nsQA.inspect(); return { seq: s.state.trigger.seq, act: s.state.trigger.actionId, region: s.state.trigger.regionId, cam: [s.camera.pose.yaw, s.camera.pose.pitch], pill: s.pillPress,
    listeners: s.moveChooser.listeners, touched: s.moveChooser.touched, fit: s.moveChooser.fit,
    step: document.querySelector('.ns-prompt-count')?.textContent || '', words: document.querySelector('.ns-prompt-words')?.textContent || '' }; });
  const settle = async () => { await page.waitForFunction(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length === 0 && !m.lit; }, null, { polling: 100, timeout: 15_000 }); await page.waitForTimeout(600); };
  // the list as drawn: its box, each name (words, height, middle, and whether the name is the top thing at its own
  // middle), the touch buttons shown, the tutorial's card and the cue's name
  const readList = () => page.evaluate(() => {
    const bx = e => { if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; };
    const b = document.querySelector('.ns-move-chooser');
    const panel = document.getElementById('ns-device-touch');
    const out = { buttons: panel && !panel.hidden ? [...panel.querySelectorAll('button')].map(e => ({ words: e.textContent.trim(), box: bx(e) })).filter(q => q.box) : [],
      card: bx(document.querySelector('.ns-quiet > .ns-prompt')), cue: bx(document.querySelector('.ns-guide-mark-name')), cueWords: document.querySelector('.ns-guide-mark-name')?.textContent || '' };
    if (!b || b.hidden) return { ...out, list: null };
    return { ...out, list: { region: b.dataset.region, cols: b.dataset.cols, rows: b.dataset.rows, box: bx(b), moves: [...b.querySelectorAll('button')].map(e => { const q = e.getBoundingClientRect(), c = [Math.round((q.left + q.right) / 2), Math.round((q.top + q.bottom) / 2)];
      return { id: e.dataset.actionId, words: e.textContent, h: Math.round(q.height), c, top: document.elementFromPoint(c[0], c[1]) === e }; }) } };
  });
  // (a finger's tap on an area label goes to that label's own areas, ns-app PILL_PRESS: a phone taps the part of each
  // place that no label covers)
  const spots = phone ? await placeSpotsClear(page, { box: [0, 0, width - 1, height - 1], drop: true }) : await placeSpots(page, { box: [0, 0, width - 1, height - 1] });
  await settle();
  // (the place of a movement, read again just before the tap on a phone, as the labels move when a list comes and goes;
  // where the labels of other areas cover it wholly, a place of another movement of the same area, whose tap lists the
  // same area's movements)
  // (16 December 2026: read again only when the labels or the view have moved since the last reading; each reading asks
  // the game's picker for every pixel of the window, and asked before every tap they took most of this test's 13 minutes)
  let lastSig = null, lastSpots = spots;
  const sigNow = () => page.evaluate(() => {
    const L = [...document.querySelectorAll('.ns-region-label')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0)
      .map(e => { const r = e.getBoundingClientRect(); return [e.dataset.nsRegions || '', Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)].join(','); });
    const c = window.__nsQA.inspect().controls || {};
    return JSON.stringify([L, c.yaw, c.pitch, window.innerWidth, window.innerHeight]);
  });
  if (phone) lastSig = await sigNow();
  const at = async key => {
    let s = spots;
    if (phone) {
      const sig = await sigNow();
      if (sig !== lastSig) { lastSpots = await placeSpotsClear(page, { box: [0, 0, width - 1, height - 1], drop: true }); lastSig = sig; }
      s = lastSpots;
    }
    return s[key] || (Object.entries(s).find(([k]) => k.split('/')[0] === key.split('/')[0]) || [])[1] || null;
  };
  return { page, tap, state, settle, readList, spots, at, close: () => context.close() };
}

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();

  // 1. a phone held upright, 390x844
  {
    const w = await open({ width: 390, height: 844 });
    const { page, tap, state, settle } = w;
    const cam0 = (await state()).cam;
    const hip = await w.at('lh_hip/lh_hip_flex');
    assert.ok(hip, 'the right hip has a place');
    await tap(...hip); await page.waitForTimeout(800);
    const seen = await w.readList(), list = seen.list;
    report.list = list;
    assert.ok(list, 'after a tap on a hip place its movements are listed');
    assert.equal(list.region, 'lh_hip');
    assert.equal(list.moves.length, 6, 'all six hip movements');
    assert.ok(list.moves.every(m => m.h >= 28), 'each name is tall enough for a finger');
    assert.ok(list.moves.every(m => m.top), 'each name is the top thing at its own middle');
    assert.ok(!meet(list.box, seen.card), `the list ${list.box} is off the card ${seen.card}`);
    assert.ok(seen.buttons.every(b => !meet(list.box, b.box)), 'the list meets no touch button');
    const under = await page.evaluate(b => window.__nsQA.inspect({ placesAudit: { box: b, step: 2 } }).placesAudit, list.box);
    report.listCovers = under && under.rows ? under.rows.map(r => r.key) : null;
    assert.deepEqual(report.listCovers, [], 'the list lies on no movement place');
    const listeners0 = (await state()).listeners;
    for (const m of list.moves) {
      await settle();
      const before = await state();
      await tap(...m.c);
      await page.waitForTimeout(600);
      const after = await state();
      await settle();
      const back = await page.evaluate(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length === 0; });
      const still = await page.evaluate(() => { const b = document.querySelector('.ns-move-chooser'); return Boolean(b && !b.hidden && b.dataset.region); });
      const row = { id: m.id, words: m.words, started: after.seq > before.seq ? after.act : null, back, listStays: still };
      report.chooser.push(row);
      console.log(JSON.stringify(row));
      assert.equal(row.started, m.id, `"${m.words}" starts its own movement`);
      assert.ok(back, `"${m.words}": the part returns`);
      assert.ok(still, `"${m.words}": the list stays for the next choice`);
    }
    const end = await state();
    assert.ok(Math.abs(end.cam[0] - cam0[0]) < 1e-6 && Math.abs(end.cam[1] - cam0[1]) < 1e-6, 'the view never moved');
    // a tap on empty space takes the list away
    await tap(20, 140); await page.waitForTimeout(700);
    assert.equal((await w.readList()).list, null, 'a tap on no area takes the list away');
    // the list drawn again for other areas: the page holds no more listeners than before (each drawing added two per name)
    for (const key of ['lh_shoulder/lh_r_shoulder_flex', 'lh_hip/lh_hip_flex', 'lh_wrist/lh_r_wrist_flex']) { await tap(...(await w.at(key))); await page.waitForTimeout(700); await settle(); await tap(20, 140); await page.waitForTimeout(500); }
    report.listeners = [listeners0, (await state()).listeners];
    assert.equal(report.listeners[1], listeners0, 'the list keeps one pair of listeners however often it is drawn');
    await w.close();
  }

  // 2. and 3. a phone held sideways: the touch buttons stand at the right, below the list or (with main's taller column
  // of buttons, CHOOSER_FIT beside) left of the list
  for (const [width, height, least] of [[844, 390, 30], [667, 375, 26]]) {
    const w = await open({ width, height });
    const { page, tap, state, settle } = w;
    const cam0 = (await state()).cam;
    const row = { window: `${width}x${height}`, areas: [] };
    report.windows.push(row);
    for (const key of ['lh_hip/lh_hip_flex', 'lh_shoulder/lh_r_shoulder_flex', 'lh_lips/lh_lip_purse']) {
      assert.ok(await w.at(key), `${row.window}: ${key} has a place`);
      await tap(...(await w.at(key))); await page.waitForTimeout(800);
      const seen = await w.readList(), list = seen.list, where = `${row.window} ${key}`;
      assert.ok(list, `${where}: the movements are listed`);
      assert.equal(list.region, key.split('/')[0]);
      assert.ok(seen.buttons.length >= 7, `${where}: the touch buttons are shown`);
      const on = seen.buttons.filter(b => meet(list.box, b.box)).map(b => b.words);
      const gap = Math.min(...seen.buttons.filter(b => b.box[2] > list.box[0] && b.box[0] < list.box[2]).map(b => b.box[1] - list.box[3]));
      const a = { key, cols: list.cols, rows: list.rows, box: list.box, heights: list.moves.map(m => m.h), onButtons: on, gapToButtons: gap, covered: list.moves.filter(m => !m.top).map(m => m.words) };
      row.areas.push(a);
      console.log(JSON.stringify({ window: row.window, ...a }));
      assert.deepEqual(on, [], `${where}: the list ${list.box} meets no touch button`);
      assert.ok(list.box[3] <= height - 8, `${where}: the list is inside the window`);
      assert.deepEqual(a.covered, [], `${where}: every name is the top thing at its own middle`);
      assert.ok(list.moves.every(m => m.h >= least), `${where}: names at least ${least} px high (${a.heights})`);
      // the last name: the one that lay under View and Grip
      const last = list.moves[list.moves.length - 1];
      await settle();
      const before = await state();
      await tap(...last.c); await page.waitForTimeout(600);
      const after = await state();
      a.last = { words: last.words, started: after.seq > before.seq ? after.act : null };
      assert.equal(a.last.started, last.id, `${where}: a tap on the last name "${last.words}" starts its movement`);
      await settle();
      await tap(20, 140); await page.waitForTimeout(600);
      assert.equal((await w.readList()).list, null, `${where}: a tap on no area takes the list away`);
    }
    if (width === 844) assert.ok(row.areas[0].heights.every(h => h >= 44), `844x390: the hip's names are finger-high (${row.areas[0].heights})`);
    const end = await state();
    assert.ok(Math.abs(end.cam[0] - cam0[0]) < 1e-6 && Math.abs(end.cam[1] - cam0[1]) < 1e-6, `${row.window}: the view never moved`);
    await w.close();
  }

  // 4. the tutorial on, 390x844: the list beside the tutorial's card, the cue's name off the list
  {
    const w = await open({ width: 390, height: 844, tutorial: true });
    const { page, tap } = w;
    assert.match((await w.state()).step, /^1\//, 'the tutorial is at its first step');
    await tap(...(await w.at('lh_shoulder/lh_r_shoulder_flex'))); await page.waitForTimeout(1200);
    const seen = await w.readList();
    report.tutorial = { card: seen.card, list: seen.list && seen.list.box, cue: seen.cue, cueWords: seen.cueWords };
    console.log(JSON.stringify(report.tutorial));
    assert.ok(seen.list && seen.card, 'the list and the tutorial\'s card are both shown');
    assert.ok(!meet(seen.list.box, seen.card), `the list ${seen.list.box} is off the tutorial's card ${seen.card}`);
    assert.ok(seen.list.moves.every(m => m.top), 'each name is the top thing at its own middle');
    assert.match(seen.cueWords, /Right shoulder/, 'the cue names the area the tap was on');
    assert.ok(seen.cue && !meet(seen.list.box, seen.cue), `the cue's name ${seen.cue} is off the list ${seen.list.box}`);
    await w.close();
  }

  // 5. a window that takes a finger and a mouse: a tap lists, the next mouse click puts the list away
  {
    const w = await open({ width: 1280, height: 800, phone: false });
    const { page, tap, state, settle } = w;
    const hip = await w.at('lh_hip/lh_hip_flex'), shoulder = await w.at('lh_shoulder/lh_r_shoulder_flex');
    assert.ok(hip && shoulder);
    assert.equal((await w.readList()).list, null, 'no list before a touch');
    await page.mouse.move(...hip); await page.waitForTimeout(500);
    assert.equal((await w.readList()).list, null, 'the mouse on an area lists nothing');
    await tap(...hip); await page.waitForTimeout(800);
    const listed = await w.readList();
    report.both = { afterTap: listed.list && listed.list.region, touched: (await state()).touched };
    assert.equal(report.both.afterTap, 'lh_hip', 'a tap lists the area\'s movements');
    assert.equal(report.both.touched, true);
    await settle();
    await page.mouse.move(...shoulder); await page.waitForTimeout(600);
    await settle();
    const before = await state();
    await page.mouse.click(...shoulder); await page.waitForTimeout(800);
    const after = await state(), gone = await w.readList();
    report.both.afterClick = { list: gone.list && gone.list.region, touched: after.touched, started: after.seq > before.seq ? after.region : null };
    console.log(JSON.stringify(report.both));
    assert.equal(after.touched, false, 'a mouse click ends the touch');
    assert.equal(gone.list, null, 'and the list is put away');
    assert.equal(report.both.afterClick.started, 'lh_shoulder', 'the click itself is the ordinary press');
    await w.close();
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

// 2 December 2026, in Chromium as a 390x844 phone (touch, an iPhone's user agent, the software drawing it chooses by
// itself), with the tutorial on as a newcomer meets it. The fault of a touch screen checked here: at the first step the
// coloured "Left arm" label was the obvious thing to tap, and the tap moved nothing (the labels let a press through,
// and its middle lay on no movement place).
// Checked here: a tap on the middle of each label shown presses a movement of that label's own areas; a tap on a place
// under no label still presses that place; the view does not move. (3 December 2026: since main's latest change the
// phone's labels lie on places, of their own areas or of others: "Right arm" lay on the neck's. A finger lit nothing
// under the label, so the tap presses the place under it only when it is one of the label's own areas, recorded as
// kept, and else the nearest place of its own areas.) A mouse in a 1600x900 desk window is checked too,
// since the same rule answers its click: where the pointer has lit an area the click presses that area, label or not,
// and where it has lit nothing (the "Left arm" label's middle there) the click goes to the label's own areas a few
// pixels away, as a tap does. (An area that moves nothing can stay lit under the pointer on a label, as the strip
// between the leg and hand zones did at (688, 126) under "Belly and back" after the pointer came down from the leg
// label: the click then presses that lit area, and nothing moves, as before.) (The list of an area's movements by name:
// tests/browser-touch-chooser.mjs. The tutorial's words and steps on a touch screen are not checked here.)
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
const report = { errors, windows: [] };
let browser;

/** (12 December 2026) Where a finger presses an area on the phone: the middle of the largest square of the area's own
 *  pixels (any of its movements' places, as the look's picker names them) within `radius` px of `near`, at least
 *  marginPx from the shown labels of other areas; { spot: [x, y], square } or null. On the phone the right knee's part
 *  that no label covers is a strip about two pixels wide. The places inside an area are cut again as the labels settle
 *  after the presses on them (a run makes one to three such fits by the time the knee is pressed, depending on how fast
 *  its frames come), and in some of those cuts the knee's bending place there is one pixel wide; the press itself names
 *  the area from its meshes, which on such a one-pixel edge named the neighbouring toes. The area's own outline does
 *  not change with those cuts, so its middle is pressed. */
async function kneeAreaSpot(page, near, regionId, { radius = 8, marginPx = 6 } = {}) {
  return page.evaluate(({ near, regionId, radius, marginPx }) => {
    const others = [...document.querySelectorAll('.ns-region-label')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0
      && !String(e.dataset.nsRegions || '').split(' ').includes(regionId)).map(e => e.getBoundingClientRect());
    const x0 = Math.floor(near[0]) - radius, y0 = Math.floor(near[1]) - radius, n = 2 * radius + 2;
    const on = new Uint8Array(n * n), dp = new Int32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i, y = y0 + j;
      if (others.some(r => x >= r.left - marginPx && x <= r.right + marginPx && y >= r.top - marginPx && y <= r.bottom + marginPx)) continue;
      const a = window.__nsQA.inspect({ placesAudit: { box: [x, y, x, y], step: 1 } }).placesAudit;
      const key = a && Array.isArray(a.rows) && a.rows[0] ? String(a.rows[0].key) : '';
      if (key.split('/')[0] === regionId) on[j * n + i] = 1;
    }
    let best = null;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i;
      if (!on[o]) continue;
      const v = i > 0 && j > 0 ? 1 + Math.min(dp[o - 1], dp[o - n], dp[o - n - 1]) : 1;
      dp[o] = v;
      const x = x0 + i - (v - 1) / 2, y = y0 + j - (v - 1) / 2, d = Math.hypot(x - near[0], y - near[1]);
      if (!best || v > best.square || (v === best.square && d < best.d)) best = { spot: [x, y], square: v, d };
    }
    return best ? { spot: best.spot, square: best.square } : null;
  }, { near, regionId, radius, marginPx });
}

/** One window: `phone` true is a 390x844 phone pressed by touch; false is a 1600x900 desk window pressed by the mouse
 *  (software drawing, as the phone has, so the check does not need a graphics card). */
async function check({ width, height, phone }) {
  const rep = { window: `${width}x${height}`, by: phone ? 'touch' : 'mouse', labels: [] };
  report.windows.push(rep);
  const context = await browser.newContext(phone ? { viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: IPHONE } : { viewport: { width, height } });
  const page = await context.newPage();
  // (the look follows the pointer by default now, cursorLook; the mouse's window here points at the labels with the
  // free pointer and checks that the view never moves, so it turns cursorLook off in the stored settings, as the pause
  // page's switch does)
  if (!phone) await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(120_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html' + (phone ? '' : '?graphics=software'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 300_000 });
  await page.waitForTimeout(2500);
  const cdp = await context.newCDPSession(page);
  const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const click = async (x, y) => { await page.mouse.move(x, y, { steps: 4 }); await page.waitForTimeout(250); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up(); };
  const press = phone ? tap : click;
  const state = () => page.evaluate(() => { const s = window.__nsQA.inspect(); return { seq: s.state.trigger.seq, act: s.state.trigger.actionId, region: s.state.trigger.regionId, cam: [s.camera.pose.yaw, s.camera.pose.pitch], pill: s.pillPress, lit: s.state.gaze && s.state.gaze.kind === 'region' ? s.state.gaze.regionId : null,
    step: document.querySelector('.ns-prompt-count')?.textContent || '', words: document.querySelector('.ns-prompt-words')?.textContent || '' }; });
  const settle = async () => { await page.waitForFunction(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length === 0 && !m.lit; }, null, { polling: 100, timeout: 15_000 }); await page.waitForTimeout(600); };
  const s0 = await state();
  rep.start = { step: s0.step, words: s0.words };
  assert.equal(s0.step, '1/10', 'the tutorial starts at its first step');
  const cam0 = s0.cam;

  // 1. a press on the middle of each label shown
  const shownGroups = () => page.evaluate(() => [...document.querySelectorAll('.ns-region-label')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0).map(e => e.dataset.nsRegionGroup));
  const groups = await shownGroups();
  assert.ok(groups.includes('right:leftArm'), 'the "Left arm" label is shown');
  // (12 December 2026: the labels give way to the tutorial's ring and its words, and the ring now stands on a motor area
  // as drawn, in the second step on the area just pressed. On the phone the first step's ring lay on the neck's area, with
  // both "Face and neck" labels hidden, and after the tap on "Left arm" the two leg labels were no longer shown when their
  // turn came: a list read once at the start ran out after two labels. The labels shown are read again before each press,
  // and each label shown is pressed once, "Left arm" first.)
  const pressed = new Set();
  const nextGroup = async () => { if (!pressed.size) return 'right:leftArm'; return (await shownGroups()).find(g => !pressed.has(g)) || null; };
  let sent = 0, kept = 0;
  const moves = Object.keys(await placeSpots(page)).map(k => k.split('/')[0]); // (the areas that have a movement place)
  for (let n = 0; n < 12; n++) {
    await settle();
    const g = await nextGroup();
    if (!g) break;
    pressed.add(g);
    const at = await page.evaluate(g => { const e = document.querySelector(`.ns-region-label[data-ns-region-group="${g}"]`); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return [Math.round((r.left + r.right) / 2), Math.round((r.top + r.bottom) / 2)]; }, g);
    if (!at) continue;
    const before = await state();
    let lit = null;
    if (!phone) { await page.mouse.move(...at, { steps: 4 }); await page.waitForTimeout(300); lit = (await state()).lit; }
    await press(...at);
    await page.waitForTimeout(700);
    const after = await state();
    const fresh = Boolean(after.pill && after.pill.t !== (before.pill ? before.pill.t : null));
    const redirected = fresh && after.pill.kept !== true, keptOwn = fresh && after.pill.kept === true;
    const row = { group: g, at, lit, started: after.seq > before.seq ? after.act : null, region: after.seq > before.seq ? after.region : null, redirected, kept: keptOwn, pill: fresh ? after.pill : null, step: after.step };
    rep.labels.push(row);
    console.log(JSON.stringify(row));
    if (phone) {
      // a tap presses a movement of that label's own areas: the place under it when that is one of them (kept), else
      // the nearest of them (redirected)
      assert.ok(after.seq > before.seq, `${g}: a tap on the label's middle starts a movement`);
      assert.ok(fresh && after.pill.group === g && after.pill.regionId === after.region && (after.pill.regionIds || []).includes(after.region), `${g}: the movement is one of that label's own areas (${JSON.stringify(after.pill)}, ${after.region})`);
      assert.ok(Math.hypot(after.pill.to[0] - at[0], after.pill.to[1] - at[1]) <= 120, `${g}: on its areas near the label`);
      if (g === 'right:leftArm') assert.match(after.region, /^rh_/, 'the left arm is moved by the brain\'s right half');
      if (redirected) sent += 1; else kept += 1;
    } else if (redirected) {
      // the mouse's pointer lay on no movement place (nothing lit, or an area that moves nothing): the click is sent to
      // the nearest place of the label's own areas, as a tap is
      sent += 1;
      assert.ok(after.seq > before.seq && after.pill.group === g && after.pill.regionId === after.region, `${g}: the click moves one of that label's own areas (${JSON.stringify(after.pill)}, ${after.region})`);
      assert.ok(Math.hypot(after.pill.to[0] - at[0], after.pill.to[1] - at[1]) <= 60, `${g}: on its areas beside the pointer`);
      assert.ok(lit === null || !moves.includes(lit), `${g}: the pointer had lit no area that moves (${lit})`);
    } else {
      // the pointer had lit an area (the label turns see-through and may give way under it): the click presses that
      // area and is sent nowhere else
      kept += 1;
      if (after.seq > before.seq) assert.equal(after.region, lit, `${g}: the click pressed the area the pointer had lit`);
      else assert.ok(lit === null || !moves.includes(lit), `${g}: nothing that moves was lit and nothing was pressed (${lit})`);
    }
  }
  assert.ok(rep.labels.length >= 3, `${rep.by}: presses on ${rep.labels.length} labels`);
  // (on the phone the labels' places vary a little from run to run: in some runs every label's middle lies on a place
  // of its own areas, and every tap is kept there; each tap is checked above all the same)
  if (!phone) assert.ok(sent >= 1, `${rep.by}: at least one label's middle lay on no movement place and the press went to the label's own areas (${sent})`);
  if (!phone) assert.ok(kept >= 1, `mouse: at least one click on a label pressed the area lit under it (${kept})`);
  rep.sent = sent; rep.kept = kept;

  // 2. a press on a place that lies under no label presses that place, as before
  await settle();
  const spots = phone ? await placeSpotsClear(page) : await placeSpots(page); // (a finger: the part of the place that no label covers)
  let knee = spots['lh_knee/lh_knee_flex'];
  assert.ok(knee, 'the right knee has a place');
  let kneeSquare = null;
  if (phone) {
    // (12 December 2026) a finger presses the middle of the knee's whole area there, not of the one movement's place:
    // see kneeAreaSpot
    const k = await kneeAreaSpot(page, knee, 'lh_knee');
    assert.ok(k, 'the right knee\'s area shows beside its place');
    knee = k.spot; kneeSquare = k.square;
  }
  {
    const before = await state();
    await press(...knee); await page.waitForTimeout(700);
    const after = await state();
    rep.knee = { at: knee, started: after.act, ...(kneeSquare ? { square: kneeSquare } : {}) };
    assert.ok(after.seq > before.seq && after.region === 'lh_knee', `${rep.by}: a press on the right knee's place presses it (${after.act})`);
    assert.ok(!after.pill || after.pill.t === before.pill?.t, `${rep.by}: no label redirected it`);
  }

  const end = await state();
  assert.ok(Math.abs(end.cam[0] - cam0[0]) < 1e-6 && Math.abs(end.cam[1] - cam0[1]) < 1e-6, `${rep.by}: the view never moved`);
  await context.close();
}

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  await check({ width: 390, height: 844, phone: true });
  // a mouse in a desk window: a click on a label presses what the pointer had lit, or else the label's own areas
  await check({ width: 1600, height: 900, phone: false });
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

// 2 December 2026 (ns-move-mark), in Chromium with the software drawing (the phone's default), the eye view at the start.
// Several movements carry their part only a few pixels across the picture with their real joint ranges: at 1600x900
// "Turn right sole outward" moved the foot 2.4 px on your own body and 2.7 px on the mirror body, the toes 5 to 10 px;
// at 1280x720 "Bring left fingers together" moved a fingertip 2.1 / 1.2 px and the mirror body's finger bends 5 to 8 px;
// on a 390x844 phone the soles moved 1 to 3 px. The software drawing renders about 68,000 pixels, so such a movement is
// under two drawn pixels and nothing seemed to move. Now a ring in the area's colour is drawn round the part on each
// body where it moves less than 12 px, for the movement and a fade after it.
// Every frame from the press, the bones of both bodies are read from the game (inspect({ bonePx })) and put on screen
// with that frame's camera, and the rings are read from the page (.ns-move-mark, as drawn). For each movement and body:
//   - where the part moves less than 11 px: the ring shows for 1.2 s or more, its middle within 12 px of the moving
//     part's middle (the bones that moved half as far as the furthest or more, weighted by how far, on frames where the
//     part is at half its largest travel or more) with the furthest-moved bone inside the ring, and it is gone 2.5 s
//     after the movement started;
//   - where the part moves 14 px or more: no ring on that body at any time;
//   - the camera does not move, and the part is back where it started at the end.
// And a movement pressed again while it is under way (a click 0.45 s after the first, as when the look has switched the
// area on and the click follows): the ring goes on, shown in every frame for 1.2 s from the second press, and is gone
// 2.5 s after it. (Before, the second press read the part's places while it stood at its end, found that nothing moved
// from there, and took the ring away for the rest of the movement.)
// And the face (3 December 2026). The face moves skin, not bones: raised eyebrows, a wrinkled nose and the lips move no
// bone at all, so the ring, which was found from the bones, never showed for them (at 1600x900 the mirror body's
// eyebrow rises 3.7 px, its nose wrinkles 2.8 px and its lips purse 0.6 px; on the phone 1.8, 1.3 and 0.3 px). Now each
// face shape's most-moved vertex is read as a bone is. For each face movement here: the mirror body's ring shows for
// 1.2 s or more, it is found from the skin (not a bone), the vertex is inside it, it is gone 2.5 s after the start,
// and the camera does not move. Your own head is not drawn in the eye view, so there is no ring on your own body
// there; from outside (key E) your own face is drawn, larger than the mirror body's, and has its ring as well.
// The words beside the pointer keep off the ring (on the phone they lay on the mirror body's head at five of the
// face's places, over the ring, for as long as it showed): they make way once and stay there.
// A movement of the neck is still read from the bones alone: the head carries the face with it, and that is not a
// movement of the face.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const { placeSpots, placeSpotsClear, dotSpots } = await import(pathToFileURL(resolve(root, 'tests/place-spots.mjs')));
const { MOVE_MARK } = await import(pathToFileURL(resolve(root, 'scene/src/ns-move-mark.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const SMALL = 11, LARGE = 14, NEAR_PX = 12, SHOWN_S = 1.2, GONE_S = 2.5, RUN_MS = 3200, AGAIN_MS = 450, AGAIN_RUN_MS = 3800;
// the sizes and movements read (key: area/movement as the place audit names them)
const CASES = [
  { size: '1600x900', park: [300, 700], again: ['lh_ankle/lh_ankle_evert', 'lh_toes/lh_toes_curl'], keys: ['lh_ankle/lh_ankle_evert', 'rh_ankle/rh_ankle_evert', 'lh_ankle/lh_ankle_invert', 'lh_toes/lh_toes_curl', 'lh_toes/lh_big_toe_curl',
    'lh_toes/lh_toes_lift', 'lh_ankle/lh_ankle_dorsiflex', 'lh_knee/lh_knee_extend', 'lh_hip/lh_hip_flex'],
    face: ['lh_brow/lh_brow_raise', 'lh_nose/lh_nose_wrinkle', 'lh_lips/lh_lip_purse', 'lh_lower_face/lh_smile', 'lh_eyelid/lh_eye_close'], neck: ['lh_neck/lh_neck_side', 'lh_neck/lh_neck_flex'] },
  { size: '1280x720', park: [100, 600], keys: ['rh_hand/fingers_together', 'rh_hand/spread_fingers', 'rh_thumb/thumb_opposition', 'rh_index/index_flexion', 'rh_wrist/wrist_radial_deviation', 'rh_hand/open_hand'] },
  { size: 'phone', again: ['lh_ankle/lh_ankle_evert'], keys: ['lh_ankle/lh_ankle_evert', 'lh_toes/lh_toes_curl'], face: ['lh_brow/lh_brow_raise', 'lh_lips/lh_lip_purse', 'lh_nose/lh_nose_wrinkle'], neck: ['lh_neck/lh_neck_side'] },
  // from outside (key E): your own head is drawn, so the face's ring shows on both bodies
  { size: '1600x900 from outside', outside: true, park: [300, 700], keys: [], face: ['lh_brow/lh_brow_raise', 'lh_nose/lh_nose_wrinkle', 'lh_lips/lh_lip_purse'], neck: ['lh_neck/lh_neck_side'] }
];
const errors = [];
const report = { errors, again: [], moves: [], face: [] };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const C of CASES) {
    const phone = C.size === 'phone';
    const [width, height] = phone ? [390, 844] : C.size.split('x').map(n => parseInt(n, 10));
    const context = await browser.newContext(phone ? { viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: IPHONE } : { viewport: { width, height } });
    const page = await context.newPage();
    // (the look follows the pointer by default now, cursorLook; this check aims with the free pointer and turns the look
    // with a drag, so it turns cursorLook off in the stored settings, as the pause page's switch does)
    if (!phone) await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
    page.setDefaultTimeout(120_000);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto('http://' + host + '/scene/example/preview.html' + (phone ? '' : '?graphics=software'), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 300_000 });
    await page.waitForTimeout(1500);
    for (let i = 0; i < 12 && (await page.evaluate(() => document.querySelector('.ns-prompt-count')?.textContent ?? '')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
    if (!phone) { await page.mouse.move(width - 40, height - 150); await page.waitForTimeout(1200); }
    if (C.outside) { await page.keyboard.press('KeyE'); await page.waitForTimeout(1500); }
    const spots = phone ? await placeSpotsClear(page) : await placeSpots(page), dots = await dotSpots(page); // (a finger's tap on a label goes to that label's areas, ns-app PILL_PRESS: the phone taps the part of a place no label covers)
    const cdp = phone ? await context.newCDPSession(page) : null;
    const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await page.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    // per frame: each body's furthest-moved bone (on screen, this frame's camera) from where it stood before the press,
    // the rings as drawn, the trigger and the camera
    await page.evaluate(() => {
      const proj = (vp, p, w, h) => { const [x, y, z] = p; const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13], cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; return cw > 0 ? [(cx / cw + 1) / 2 * w, (1 - cy / cw) / 2 * h] : null; };
      window.__mmBase = () => { const s = window.__nsQA.inspect({ bonePx: true }); window.__mmB = s.bonePx; return { seq: s.state.trigger.seq, cam: [s.camera.pose.yaw, s.camera.pose.pitch] }; };
      window.__mmRun = ms => new Promise(res => {
        const B = window.__mmB, rows = [], t0 = performance.now();
        const f = () => {
          const s = window.__nsQA.inspect({ bonePx: true, moveMark: true }), b = s.bonePx, row = { t: performance.now() - t0, seq: s.state.trigger.seq, act: s.state.trigger.actionId, cam: [s.camera.pose.yaw, s.camera.pose.pitch] };
          // what each body's ring was found from, and for a face shape where its vertex rests on screen
          const mk = s.moveMark || {}, mid = mk.mirror && mk.mirror.shown ? mk.mirror.id : null, fv = mid && mid.startsWith('face:') && b.face ? b.face[mid.slice(5)] : null;
          const oid = mk.own && mk.own.shown ? mk.own.id : null, ov = oid && oid.startsWith('face:') && b.face ? b.face[oid.slice(5)] : null;
          const te = document.querySelector('.ns-quiet > .ns-tip'), tb = te && !te.hidden ? te.getBoundingClientRect() : null;
          row.tip = tb && tb.width > 0 ? [tb.left, tb.top, tb.right, tb.bottom].map(Math.round) : null; // (the words beside the pointer)
          row.mark = { id: mid, peak: mk.peak && mk.peak.mirror ? mk.peak.mirror.id : null, decided: Boolean(mk.decided), rest: fv && fv.mirror ? proj(b.vp, fv.mirror[0], b.w, b.h) : null,
            ownId: oid, ownPeak: mk.peak && mk.peak.own ? mk.peak.own.id : null, ownRest: ov && ov.own ? proj(b.vp, ov.own[0], b.w, b.h) : null };
          for (const who of ['own', 'mirror']) {
            let best = [0, null];
            const moved = [];
            for (const id of Object.keys(b[who] || {})) {
              const p0 = B[who] && B[who][id], p1 = b[who][id];
              if (!p0 || !p1[4]) continue; // (drawn bones only)
              const a = proj(b.vp, p0, b.w, b.h), c = proj(b.vp, p1, b.w, b.h);
              if (!a || !c || c[0] < 0 || c[1] < 0 || c[0] > b.w || c[1] > b.h) continue;
              const d = Math.hypot(c[0] - a[0], c[1] - a[1]);
              if (d > best[0]) best = [d, c];
              if (d > 0) moved.push([d, c]);
            }
            let sx = 0, sy = 0, sw = 0;
            for (const [d, c] of moved) if (d >= best[0] / 2) { sx += c[0] * d; sy += c[1] * d; sw += d; }
            const e = document.querySelector(`.ns-move-mark-${who}`);
            const r = e && !e.hidden && Number(getComputedStyle(e).opacity) > 0.01 ? e.getBoundingClientRect() : null;
            row[who] = { d: best[0], at: best[1], part: sw > 0 ? [sx / sw, sy / sw] : null, ring: r ? [(r.left + r.right) / 2, (r.top + r.bottom) / 2, r.width] : null };
          }
          rows.push(row);
          if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(rows);
        };
        requestAnimationFrame(f);
      });
    });
    const settle = async () => { await page.waitForFunction(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length === 0 && !m.lit; }, null, { polling: 100, timeout: 15_000 }); await page.waitForTimeout(700); };
    // a movement pressed again while it is under way: its ring goes on
    for (const key of C.again || []) {
      const id = key.split('/')[1]; let spot = dots[id] || spots[key]; const fresh = phone && !dots[id];
      assert.ok(spot, `${C.size} ${key}: a place to aim at`);
      if (!phone) await page.mouse.move(...C.park, { steps: 2 });
      await settle();
      // (a finger's tap on a label goes to that label's areas, and the labels are laid out again as lists come and go:
      // on a phone the part of the place no label covers is read just before the tap)
      if (fresh) spot = (await placeSpotsClear(page))[key] || spot;
      const base = await page.evaluate(() => window.__mmBase());
      const run = page.evaluate(ms => window.__mmRun(ms), AGAIN_RUN_MS);
      await page.waitForTimeout(40);
      const press = async () => { if (phone) await tap(...spot); else { await page.mouse.down(); await page.mouse.up(); } };
      if (!phone) await page.mouse.move(...spot, { steps: 2 });
      await press();
      await page.waitForTimeout(AGAIN_MS);
      await press();
      const rows = await run;
      const i0 = rows.findIndex(r => r.seq > base.seq), i1 = i0 < 0 ? -1 : rows.findIndex(r => r.seq > rows[i0].seq);
      assert.ok(i0 >= 0 && i1 > i0, `${C.size} ${key}: the second press starts the movement again`);
      assert.equal(rows[i1].act, id, `${C.size} ${key}: the same movement`);
      const t1 = rows[i1].t, last = rows[rows.length - 1];
      const row = { size: C.size, key, againAfterS: Math.round(t1 - rows[i0].t) / 1000 };
      for (const who of ['own', 'mirror']) {
        const travel = Math.max(...rows.slice(i0).map(r => r[who].d));
        const after = rows.slice(i1), shown = after.filter(r => r[who].ring);
        const missing = after.filter(r => !r[who].ring && r.t - t1 <= SHOWN_S * 1000).length;
        const lateS = shown.length ? (shown[shown.length - 1].t - t1) / 1000 : 0;
        row[who] = { travelPx: Math.round(travel * 10) / 10, framesWithoutRing: missing, lastRingS: Math.round(lateS * 100) / 100, endPx: Math.round(last[who].d * 10) / 10 };
        if (travel < SMALL && travel >= 0.6) {
          assert.equal(missing, 0, `${C.size} ${key} ${who}: pressed again, the ring shows in every frame for ${SHOWN_S} s (missing in ${missing}, last seen at ${lateS.toFixed(2)} s)`);
          assert.ok(lateS >= SHOWN_S && lateS <= GONE_S, `${C.size} ${key} ${who}: and is gone ${GONE_S} s after the second press (last seen at ${lateS.toFixed(2)})`);
        }
        assert.ok(last[who].d < 1, `${C.size} ${key} ${who}: the part is back where it started (${last[who].d.toFixed(2)} px)`);
      }
      report.again.push(row);
      console.log(JSON.stringify(row));
    }
    for (const key of C.keys) {
      const id = key.split('/')[1]; let spot = dots[id] || spots[key]; const fresh = phone && !dots[id];
      assert.ok(spot, `${C.size} ${key}: a place to aim at`);
      if (!phone) await page.mouse.move(...C.park, { steps: 2 });
      await settle();
      // (a finger's tap on a label goes to that label's areas, and the labels are laid out again as lists come and go:
      // on a phone the part of the place no label covers is read just before the tap)
      if (fresh) spot = (await placeSpotsClear(page))[key] || spot;
      const base = await page.evaluate(() => window.__mmBase());
      const run = page.evaluate(ms => window.__mmRun(ms), RUN_MS);
      await page.waitForTimeout(40);
      if (phone) await tap(...spot);
      else { await page.mouse.move(...spot, { steps: 2 }); await page.mouse.down(); await page.mouse.up(); }
      const rows = await run;
      const i0 = rows.findIndex(r => r.seq > base.seq);
      assert.ok(i0 >= 0, `${C.size} ${key}: a movement starts`);
      assert.equal(rows[i0].act, id, `${C.size} ${key}: its own movement starts`);
      const t0 = rows[i0].t, R = rows.slice(i0), last = rows[rows.length - 1];
      const cam = Math.max(...rows.map(r => Math.max(Math.abs(r.cam[0] - base.cam[0]), Math.abs(r.cam[1] - base.cam[1]))));
      assert.ok(cam < 1e-6, `${C.size} ${key}: the camera does not move (${cam})`);
      const row = { size: C.size, key, cam };
      for (const who of ['own', 'mirror']) {
        const travel = Math.max(...R.map(r => r[who].d));
        const shown = R.filter(r => r[who].ring);
        const spanS = shown.length ? (shown[shown.length - 1].t - shown[0].t) / 1000 : 0;
        const lateS = shown.length ? (shown[shown.length - 1].t - t0) / 1000 : 0;
        // (3 December 2026: the ring is measured against the part on its way out. Since dbdad5c a press goes out in
        // CLICK_HALF_S and comes straight back in as long; a frame of the way back, where the ring stays round the place the
        // part reached, counted the part's later place, 19 to 20 px off the ring. The frames counted run up to the frame of
        // the part's furthest travel; on a slow page, where the ring is first drawn after that frame, up to the first frame
        // with the ring, as long as that comes before MOVE_MARK.retakeS, until when the ring is taken from the part's
        // furthest travel so far.)
        const peakAt = R.reduce((a, r) => (r[who].d > a[who].d ? r : a), R[0]).t, ringAt = shown.length ? shown[0].t : Infinity;
        const outTo = Math.max(peakAt, Math.min(ringAt, t0 + MOVE_MARK.retakeS * 1000));
        const nearRows = shown.filter(r => r.t <= outTo && r[who].at && r[who].part && r[who].d >= travel / 2);
        const off = nearRows.length ? Math.max(...nearRows.map(r => Math.hypot(r[who].ring[0] - r[who].part[0], r[who].ring[1] - r[who].part[1]))) : null;
        const outside = nearRows.length ? Math.max(...nearRows.map(r => Math.hypot(r[who].ring[0] - r[who].at[0], r[who].ring[1] - r[who].at[1]) - r[who].ring[2] / 2)) : null;
        row[who] = { travelPx: Math.round(travel * 10) / 10, ringFromS: shown.length ? Math.round((shown[0].t - t0)) / 1000 : null, ringForS: Math.round(spanS * 100) / 100, lastRingS: Math.round(lateS * 100) / 100,
          offPx: off === null ? null : Math.round(off * 10) / 10, ringPx: shown.length ? Math.round(shown[0][who].ring[2]) : null, furthestOutPx: outside === null ? null : Math.round(outside * 10) / 10, endPx: Math.round(last[who].d * 10) / 10 };
        if (travel < SMALL && travel >= 0.6) {
          assert.ok(spanS >= SHOWN_S, `${C.size} ${key} ${who}: moves ${travel.toFixed(1)} px, and its ring shows for ${SHOWN_S} s or more (${spanS.toFixed(2)})`);
          assert.ok(nearRows.length > 0, `${C.size} ${key} ${who}: a frame of the part's way out shows the ring (the part furthest out ${((peakAt - t0) / 1000).toFixed(3)} s after the start, the ring first ${shown.length ? ((ringAt - t0) / 1000).toFixed(3) + ' s' : 'never'}, its retake time ${MOVE_MARK.retakeS} s)`);
          assert.ok(off <= NEAR_PX, `${C.size} ${key} ${who}: the ring is round the moving part (${off})`);
          assert.ok(outside <= 2, `${C.size} ${key} ${who}: the furthest-moved bone is inside the ring (${outside})`);
          assert.ok(lateS <= GONE_S, `${C.size} ${key} ${who}: the ring is gone ${GONE_S} s after the start (last seen at ${lateS.toFixed(2)})`);
        } else if (travel >= LARGE) assert.equal(shown.length, 0, `${C.size} ${key} ${who}: moves ${travel.toFixed(1)} px, which shows by itself: no ring`);
        assert.ok(last[who].d < 1, `${C.size} ${key} ${who}: the part is back where it started (${last[who].d.toFixed(2)} px)`);
      }
      report.moves.push(row);
      console.log(JSON.stringify(row));
    }
    // the face: found from the skin, on the mirror body (and on your own where your head is drawn)
    for (const key of [...(C.face || []), ...(C.neck || [])]) {
      const id = key.split('/')[1]; let spot = dots[id] || spots[key]; const fresh = phone && !dots[id], neck = (C.neck || []).includes(key);
      assert.ok(spot, `${C.size} ${key}: a place to aim at`);
      if (!phone) await page.mouse.move(...C.park, { steps: 2 });
      await settle();
      // (a finger's tap on a label goes to that label's areas, and the labels are laid out again as lists come and go:
      // on a phone the part of the place no label covers is read just before the tap)
      if (fresh) spot = (await placeSpotsClear(page))[key] || spot;
      const base = await page.evaluate(() => window.__mmBase());
      const run = page.evaluate(ms => window.__mmRun(ms), RUN_MS);
      await page.waitForTimeout(40);
      if (phone) await tap(...spot);
      else { await page.mouse.move(...spot, { steps: 2 }); await page.mouse.down(); await page.mouse.up(); }
      const rows = await run;
      const i0 = rows.findIndex(r => r.seq > base.seq);
      assert.ok(i0 >= 0, `${C.size} ${key}: a movement starts`);
      assert.equal(rows[i0].act, id, `${C.size} ${key}: its own movement starts`);
      const t0 = rows[i0].t, R = rows.slice(i0);
      const cam = Math.max(...rows.map(r => Math.max(Math.abs(r.cam[0] - base.cam[0]), Math.abs(r.cam[1] - base.cam[1]))));
      assert.ok(cam < 1e-6, `${C.size} ${key}: the camera does not move (${cam})`);
      const shown = R.filter(r => r.mirror.ring), bones = Math.max(...R.map(r => r.mirror.d));
      const spanS = shown.length ? (shown[shown.length - 1].t - shown[0].t) / 1000 : 0, lateS = shown.length ? (shown[shown.length - 1].t - t0) / 1000 : 0;
      const decided = R.find(r => r.mark.decided), from = shown.length ? shown[0].mark.id : null;
      const out = shown.filter(r => r.mark.rest).map(r => Math.hypot(r.mirror.ring[0] - r.mark.rest[0], r.mirror.ring[1] - r.mark.rest[1]) - r.mirror.ring[2] / 2);
      const row = { size: C.size, key, bonesPx: Math.round(bones * 100) / 100, ringFrom: from, furthest: decided ? decided.mark.peak : null, ringForS: Math.round(spanS * 100) / 100, lastRingS: Math.round(lateS * 100) / 100,
        vertexOutPx: out.length ? Math.round(Math.max(...out) * 10) / 10 : null, ownRingFrames: R.filter(r => r.own.ring).length };
      // the words beside the pointer do not lie on the ring: they make way once, within 0.4 s, and stay there
      const on = (g, t) => Boolean(g && t && g[0] + g[2] / 2 > t[0] && g[0] - g[2] / 2 < t[2] && g[1] + g[2] / 2 > t[1] && g[1] - g[2] / 2 < t[3]);
      const under = r => on(r.mirror.ring, r.tip) || on(r.own.ring, r.tip);
      const firstRing = shown.length ? shown[0].t : null, places = [...new Set(R.filter(r => r.tip).map(r => r.tip.join(',')))];
      row.ringUnderWordsFrames = R.filter(under).length;
      row.ringUnderWordsLateFrames = R.filter(r => under(r) && firstRing !== null && r.t - firstRing > 400).length;
      row.wordsPlaces = places.length;
      assert.equal(row.ringUnderWordsLateFrames, 0, `${C.size} ${key}: the words beside the pointer are off the ring 0.4 s after it shows`);
      assert.ok(places.length <= 2, `${C.size} ${key}: and they move once at most (${places.join(' | ')})`);
      report.face.push(row);
      console.log(JSON.stringify(row));
      assert.ok(decided, `${C.size} ${key}: the travel is read`);
      if (neck) {
        assert.ok(decided.mark.peak && !decided.mark.peak.startsWith('face:'), `${C.size} ${key}: a movement of the neck is read from the bones (${decided.mark.peak})`);
        assert.ok(!String(decided.mark.ownPeak).startsWith('face:'), `${C.size} ${key}: on your own body too (${decided.mark.ownPeak})`);
        assert.ok(R.every(r => !String(r.mark.id).startsWith('face:') && !String(r.mark.ownId).startsWith('face:')), `${C.size} ${key}: and its ring, where it has one, is round bones`);
        if (bones >= LARGE) assert.equal(shown.length, 0, `${C.size} ${key}: moves ${bones.toFixed(1)} px, which shows by itself: no ring`);
        continue;
      }
      assert.ok(from && from.startsWith('face:'), `${C.size} ${key}: the ring is found from the skin of the face (${from}; the bones moved ${bones.toFixed(2)} px)`);
      assert.ok(spanS >= SHOWN_S, `${C.size} ${key}: the mirror body's ring shows for ${SHOWN_S} s or more (${spanS.toFixed(2)})`);
      assert.ok(lateS <= GONE_S, `${C.size} ${key}: and is gone ${GONE_S} s after the start (last seen at ${lateS.toFixed(2)})`);
      assert.ok(out.length && Math.max(...out) <= 0, `${C.size} ${key}: the part of the face that moves is inside the ring (${out.length ? Math.max(...out) : 'not read'})`);
      if (!C.outside) { assert.equal(row.ownRingFrames, 0, `${C.size} ${key}: your own head is not drawn in the eye view: no ring there`); continue; }
      // from outside your own face is drawn: its ring shows as well, found from the skin, round the part that moves
      const mine = R.filter(r => r.own.ring), mineS = mine.length ? (mine[mine.length - 1].t - mine[0].t) / 1000 : 0, mineLateS = mine.length ? (mine[mine.length - 1].t - t0) / 1000 : 0;
      const mineOut = mine.filter(r => r.mark.ownRest).map(r => Math.hypot(r.own.ring[0] - r.mark.ownRest[0], r.own.ring[1] - r.mark.ownRest[1]) - r.own.ring[2] / 2);
      Object.assign(row, { ownRingFrom: mine.length ? mine[0].mark.ownId : null, ownRingForS: Math.round(mineS * 100) / 100, ownLastRingS: Math.round(mineLateS * 100) / 100, ownVertexOutPx: mineOut.length ? Math.round(Math.max(...mineOut) * 10) / 10 : null });
      console.log(JSON.stringify({ size: C.size, key, ownRingFrom: row.ownRingFrom, ownRingForS: row.ownRingForS, ownLastRingS: row.ownLastRingS, ownVertexOutPx: row.ownVertexOutPx }));
      assert.ok(row.ownRingFrom && row.ownRingFrom.startsWith('face:'), `${C.size} ${key}: your own face's ring is found from the skin (${row.ownRingFrom})`);
      assert.ok(mineS >= SHOWN_S && mineLateS <= GONE_S, `${C.size} ${key}: it shows for ${SHOWN_S} s or more and is gone ${GONE_S} s after the start (${mineS.toFixed(2)}, last seen at ${mineLateS.toFixed(2)})`);
      assert.ok(mineOut.length && Math.max(...mineOut) <= 0, `${C.size} ${key}: the part of your own face that moves is inside it (${mineOut.length ? Math.max(...mineOut) : 'not read'})`);
    }
    await context.close();
  }
  assert.ok(report.face.filter(f => f.ringFrom && f.ringFrom.startsWith('face:')).length >= 11, 'face rings were checked at both sizes and from outside');
  assert.ok(report.face.filter(f => f.ownRingFrom && f.ownRingFrom.startsWith('face:')).length >= 3, 'and on your own face from outside');
  // the movements the rule is for were all small, and the ones that show by themselves were all large
  const small = report.moves.flatMap(m => ['own', 'mirror'].filter(w => m[w].travelPx < SMALL && m[w].travelPx >= 0.6));
  assert.ok(small.length >= 20, `rings were checked on ${small.length} bodies`);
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

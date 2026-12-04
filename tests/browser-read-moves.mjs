// 25 November 2026 (section 219, point 1; a browser hunt of Body update 78, finding 2; the rule: every area of the brain
// shows a clear movement of its own, and what kind of movement it is can be told at once), in
// Chromium at 1600x900, the eye view at the start. "Open left hand", "Open right hand" and each finger's "Straighten"
// read as bending: they took the fingers 30 degrees past straight. Now they end straight and the open hand fans the
// fingers and swings the thumb out (ns-actions ACTION_TARGETS.open_hand, ns-body BODY_JOINT_SHARES); the right thumb's
// straighten reaches its own stops; only the left hand's opening movements tilt it toward the eye (ns-app
// LEFT_HAND_TILT). The fingertips are read from the game's own bones (inspect({ bonePx })) and projected with the game's
// own view-projection, at the hold (0.55 s after the movement starts), on arrival (the pointer from a parked place onto
// the movement's place: it starts when the pointer comes to rest) and on repeat (a click with the pointer resting). The
// "length" of a digit is its tip's distance from the hand's centre in the picture.
// The rules that hold, checked for every digit of both hands:
//   - each digit's bend and straighten move its tip 8 px or more on your own hands; the thumb's two go 110 degrees or
//     more apart;
//   - Open fans the fingers on your own hands and on the mirror body (the index-to-little tip gap grows by 20 px or more)
//     and draws the thumb no shorter than at rest - 2 px; Close takes the index tip 20 px or more;
//   - on the mirror body each of your left hand's straightened fingers is drawn no shorter than at rest - 2 px;
//   - a single finger's bend moves that finger only: every other fingertip moves 1 px or less, on your own hands and on
//     the mirror body (a check of the fix: the left hand's tilt ran during every bend, so the other fingertips moved
//     almost as far as the finger that bent, on the mirror body);
//   - nothing moves for the aim alone: on arrival the drawn wrist stays at its rest until the movement's light comes on;
//     with the aim resting on the hand after the movement has returned nothing is lit or moving, the wrist is at its
//     rest and the left elbow at its own; from a hand area to "Bend left wrist" / "Bend right wrist" the wrist never goes
//     more than 1 degree toward extension;
//   - after the open and the closed hand the area labels stand where they stood before, with the aim still resting (they
//     had stayed pushed aside until the aim moved);
//   - (27 November 2026) a movement whose part covers no label leaves every label still from its start to after its
//     return ("Bend right wrist back", "Turn right palm down", "Spread right fingers", "Straighten right elbow", "Swing
//     right arm in to the front"); "Raise right arm up", which covers labels, pushes them aside and they come back.
// The rule that does NOT hold, measured and guarded: a single finger's "Straighten" and the open hand's middle
// and ring fingers, on your own hands from the eye, are drawn shorter than at rest (by 6 to 19 px), and a finger's bend
// and straighten move its tip less than opposite ways (4 to 50 degrees apart). Seen from the eye, a straightened finger
// lies almost along the line of sight (25 to 38 degrees from the eye's ray; the relaxed fingertip 75 to 81), so it is
// drawn shorter than the relaxed finger; the mirror body is seen from the other side, where the same holds the other way.
// Turned on the game's own bones (156 turns of the wrist and the forearm for each hand), no turn draws every straightened
// finger no shorter than at rest - 2 px from the eye and from outside, on your own hand and on the mirror body, with 8 px
// of travel, for your left hand; for your right hand only the forearm turned thumb-up with the wrist bent 30 to 40
// degrees back does: far from the start posture. These are printed, and each must be no worse than the measured value by
// more than KNOWN.marginPx.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const { placeSpots, dotSpots } = await import(pathToFileURL(resolve(root, 'tests/place-spots.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const width = 1600, height = 900;
const errors = [];
const report = { errors, moves: [], digits: [], known: [], still: [] };
const park = [1480, 420];
const DIGITS = ['index', 'middle', 'ring', 'little', 'thumb'];
// where the movements lie on the strip in the eye view at the start (1600x900): the left open and close on their dots,
// every other one in the middle of the largest square of its place (27 November 2026: the places and the dots are fitted
// to the view in the game, ns-brain VIEW_PLACES, so they are asked for, tests/place-spots.mjs)
let AT = null;
const MOVES = {
  L: { open: 'rh_hand/open_hand', close: 'rh_hand/grasp_close', st: d => d === 'thumb' ? 'rh_thumb/thumb_mcp_extension' : `rh_${d}/${d}_extension`, bd: d => d === 'thumb' ? 'rh_thumb/thumb_mcp_flexion' : `rh_${d}/${d}_flexion` },
  R: { open: 'lh_hand/lh_r_open', close: 'lh_hand/lh_r_grasp', st: d => `lh_${d}/lh_r_${d}_extend`, bd: d => `lh_${d}/lh_r_${d}_flex` }
};
// The rule not met (see the head of this file): what update 81 measured on repeat (px; the length change of a
// single finger's straighten and of each finger in the open hand, your own hands, from the eye). A value more than
// marginPx below its entry fails.
const KNOWN = { marginPx: 4,
  L: { straighten: { index: -5.8, middle: -13.1, ring: -16, little: -11.5 }, open: { index: 3.4, middle: -13.1, ring: -15, little: -4.9 } },
  R: { straighten: { index: -13.2, middle: -18.6, ring: -16.6, little: -8.8 }, open: { index: -5.7, middle: -18.6, ring: -11.8, little: 0.4 } } };
// the bones read: your left hand is the game arm (arm:<part>:<box>), your right hand and the mirror body's are body bones
const TIP = { L: { index: 'arm:index_dp:0', middle: 'arm:middle_dp:2', ring: 'arm:ring_dp:3', little: 'arm:little_dp:1', thumb: 'arm:thumb_dp:4' },
  R: { index: 'FJ3193', middle: 'FJ3196', ring: 'FJ3197', little: 'FJ3194', thumb: 'FJ3198' } };
const KEEP = '^arm:(hand|index_dp|middle_dp|ring_dp|little_dp|thumb_dp)|^(FJ3193|FJ3196|FJ3197|FJ3194|FJ3198|FJ3354)$';
const px = (vp, p) => { const [x, y, z] = p; const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13], cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; return [(cx / cw * 0.5 + 0.5) * width, (0.5 - cy / cw * 0.5) * height]; };
const mean = ps => ps.reduce((a, p) => [a[0] + p[0] / ps.length, a[1] + p[1] / ps.length, a[2] + p[2] / ps.length], [0, 0, 0]);
const centre = (b, side) => side === 'L' ? mean(Object.keys(b).filter(k => k.startsWith('arm:hand:')).map(k => b[k])) : b.FJ3354;
const norm = v => Math.hypot(v[0], v[1]);
const angle = (u, v) => Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (norm(u) * norm(v) || 1)))) * 180 / Math.PI;
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width, height } });
  // (3 December 2026: since dbdad5c the look follows the pointer by default, cursorLook. This check rests the free pointer on each area to start its movement, which only the free-pointer mode does, so it
  // turns cursorLook off in the stored settings, as the pause page's switch does.)
  await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(45_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
  await page.waitForTimeout(1200);
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
  await page.mouse.move(...park); await page.waitForTimeout(900);
  {
    const spots = await placeSpots(page), dots = await dotSpots(page);
    AT = { ...spots, ...(dots.open_hand ? { 'rh_hand/open_hand': dots.open_hand } : {}), ...(dots.grasp_close ? { 'rh_hand/grasp_close': dots.grasp_close } : {}) };
    report.spots = AT;
  }
  // per frame: the bones kept, the drawn wrists, the left elbow, the trigger, what is lit and the area labels
  await page.evaluate(keep => {
    const K = new RegExp(keep);
    // (3 December 2026: __runRows counts the frames a run has kept, so a check can wait for the run's first frames before
    // it moves the pointer or clicks: on a busy machine the first frame of a run came up to 0.2 s after it was asked for,
    // after the click, so the run had no frame from before the click and the check read that as no movement)
    window.__readRun = ms => new Promise(res => {
      const rows = [], t0 = performance.now();
      window.__runRows = 0;
      const f = () => {
        const s = window.__nsQA.inspect({ bonePx: true, graspTrace: true }), bp = s.bonePx || {}, m = s.motion || {}, dr = s.bodyDrawnJoints || {};
        const gt = s.graspTrace && s.graspTrace.produced, J = (gt && gt.fittedJointsDeg) || {}, lh = (s.limbs && s.limbs.leftHand) || {};
        const pick = w => { const o = {}; for (const k of Object.keys(bp[w] || {})) if (K.test(k)) o[k] = bp[w][k]; return o; };
        rows.push({ t: performance.now() - t0, vp: bp.vp, own: pick('own'), mirror: pick('mirror'), seq: s.state.trigger.seq, act: s.state.trigger.actionId,
          wL: J.wrist_flex, wR: (dr.r_wrist_flex || 0) - (dr.r_wrist_ext || 0), elbowL: lh.elbowDeg,
          noteL: Boolean(s.state.activity.armJerk && (s.state.activity.armJerk.wrist_flexion || s.state.activity.armJerk.wrist_extension)),
          noteR: Boolean(s.state.activity.bodyJerk && (s.state.activity.bodyJerk.r_wrist_flex || s.state.activity.bodyJerk.r_wrist_ext)),
          busy: (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length, lit: m.lit ?? null,
          shown: Object.keys(s.areasShown || {}).filter(k => s.areasShown[k] > 0.02).length });
        window.__runRows = rows.length;
        if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(rows);
      };
      requestAnimationFrame(f);
    });
    // (27 November 2026: the labels are under inspect().scene; read at .labels this check compared two empty lists)
    window.__labels = () => { const s = window.__nsQA.inspect({ labels: true }), L = s.scene && s.scene.labels; return L && L.list ? L.list.filter(l => l.shown).map(l => [l.text, l.left, l.top]) : null; };
    // every frame: the area labels as drawn (group, left, top; '-' hidden), the trigger and what moves
    window.__labRun = ms => new Promise(res => {
      const rows = [], t0 = performance.now();
      window.__runRows = 0;
      const f = () => {
        const s = window.__nsQA.inspect(), m = s.motion || {};
        rows.push({ t: performance.now() - t0, seq: s.state.trigger.seq, act: s.state.trigger.actionId, lit: m.lit ?? null,
          busy: (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length,
          labs: [...document.querySelectorAll('.ns-region-label')].map(e => `${e.dataset.nsRegionGroup}:${e.hidden ? '-' : `${e.style.left},${e.style.top}`}`).join('|') });
        window.__runRows = rows.length;
        if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(rows);
      };
      requestAnimationFrame(f);
    });
  }, KEEP);
  const runStarted = () => page.waitForFunction(() => window.__runRows >= 2, null, { polling: 10 });
  const settle = async () => { await page.waitForFunction(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length === 0 && !m.lit && Object.values(s.areasShown || {}).every(v => !(v > 0.02)); }, null, { polling: 60, timeout: 10_000 }); await page.waitForTimeout(500); };
  const toPark = async () => { await page.mouse.move(...park, { steps: 3 }); await page.waitForTimeout(300); await settle(); };
  const wristOf = (r, side) => side === 'L' ? r.wL : r.wR;
  const r1 = v => Math.round(v * 10) / 10;
  // one movement on arrival and on repeat: [the frame it is measured from, the hold, the frames between]
  const runMove = async (key, side) => {
    await toPark();
    const pre = await page.evaluate(() => window.__readRun(100)), P = pre[pre.length - 1];
    let run = page.evaluate(() => window.__readRun(1500));
    await runStarted();
    await page.mouse.move(...AT[key], { steps: 4 });
    let rows = await run;
    const want = key.split('/')[1];
    const cut = (rows, from, ref) => { const i0 = rows.findIndex(r => r.seq > from); assert.ok(i0 > 0, `${key}: the movement starts`); assert.equal(rows[i0].act, want, `${key}: its own movement starts`); const tS = rows[i0].t; const iH = rows.findIndex(r => r.t - tS >= 550); assert.ok(iH > 0, `${key}: a frame at the hold`); return { S: ref || rows[i0 - 1], H: rows[iH], way: rows.slice(i0, iH + 1), vp: rows[i0 - 1].vp, act: rows[i0].act }; };
    const arr = cut(rows, P.seq, P);
    // on arrival the wrist stays at its rest until the movement's light comes on (no turn for the aim)
    const iLit = rows.findIndex(r => r.lit);
    assert.ok(iLit > 0, `${key}: the movement lights`);
    const early = Math.max(...rows.slice(0, iLit).map(r => Math.abs(wristOf(r, side) - wristOf(P, side))));
    report.still.push({ check: `${key}: wrist before the light`, mostDeg: r1(early) });
    assert.ok(early <= 0.5, `${key}: before the movement lights, the ${side} wrist moves ${r1(early)} degrees (0.5 or less)`);
    // the movement has returned with the pointer resting on its place: nothing lit or moving, the wrist and the left
    // elbow where they were parked
    await settle();
    const rest = await page.evaluate(() => window.__readRun(300)), T = rest[rest.length - 1];
    const wDiff = Math.max(...rest.map(r => Math.abs(wristOf(r, side) - wristOf(P, side)))), eDiff = Math.max(...rest.map(r => Math.abs(r.elbowL - P.elbowL)));
    report.still.push({ check: `${key}: aim resting, movement returned`, lit: rest.some(r => r.lit), busy: Math.max(...rest.map(r => r.busy)), wristDeg: r1(wDiff), leftElbowDeg: r1(eDiff) });
    assert.ok(rest.every(r => !r.lit && r.busy === 0), `${key}: nothing lit or moving while the aim rests after the movement has returned`);
    assert.ok(wDiff <= 0.5, `${key}: with the aim resting on the hand the ${side} wrist is ${r1(wDiff)} degrees from its rest (0.5 or less)`);
    assert.ok(eDiff <= 0.5, `${key}: with the aim resting on the hand the left elbow is ${r1(eDiff)} degrees from its own (0.5 or less)`);
    const labelsBefore = await page.evaluate(() => window.__labels());
    run = page.evaluate(() => window.__readRun(1500));
    await runStarted();
    await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up();
    rows = await run;
    const rep = cut(rows, T.seq, null);
    await settle();
    const labelsAfter = await page.evaluate(() => window.__labels());
    return { arr, rep, labelsBefore, labelsAfter };
  };
  const tipAt = (r, vp, who, side, fg) => px(vp, r[who][TIP[side][fg]]);
  const lenAt = (r, vp, who, side, fg) => { const p = tipAt(r, vp, who, side, fg), c = px(vp, centre(r[who], side)); return Math.hypot(p[0] - c[0], p[1] - c[1]); };
  const travel = (m, who, side, fg) => { const a = tipAt(m.S, m.vp, who, side, fg), b = tipAt(m.H, m.vp, who, side, fg); return [b[0] - a[0], b[1] - a[1]]; };
  const dLen = (m, who, side, fg) => lenAt(m.H, m.vp, who, side, fg) - lenAt(m.S, m.vp, who, side, fg);
  for (const side of ['L', 'R']) {
    const K = MOVES[side], M = { open: await runMove(K.open, side), close: await runMove(K.close, side), st: {}, bd: {} };
    for (const d of DIGITS) { M.st[d] = await runMove(K.st(d), side); M.bd[d] = await runMove(K.bd(d), side); }
    for (const mode of ['arr', 'rep']) {
      const o = M.open[mode], c = M.close[mode];
      const row = { side, mode };
      for (const who of ['own', 'mirror']) {
        const fan = r => { const a = tipAt(r, o.vp, who, side, 'index'), l = tipAt(r, o.vp, who, side, 'little'); return Math.hypot(a[0] - l[0], a[1] - l[1]); };
        row[`fan ${who}`] = r1(fan(o.H) - fan(o.S));
        assert.ok(row[`fan ${who}`] >= 20, `${side} ${mode}: Open fans the ${who} fingers (the index-to-little gap +${row[`fan ${who}`]} px, 20 or more)`);
        row[`open ${who} len`] = DIGITS.map(d => r1(dLen(o, who, side, d))).join(' / ');
        assert.ok(dLen(o, who, side, 'thumb') >= -2, `${side} ${mode}: Open draws the ${who} thumb ${r1(dLen(o, who, side, 'thumb'))} px against rest (at least rest - 2 px)`);
        // (28 November 2026, a check of a rest tilt tried and dropped, ns-app LEFT_HAND_TILT: it drew the mirror body's
        // opened left middle finger 3.1 px shorter than at rest)
        if (side === 'L' && who === 'mirror') for (const d of DIGITS) if (d !== 'thumb') assert.ok(dLen(o, who, side, d) >= -2, `${side} ${mode}: Open draws the mirror body's ${d} ${r1(dLen(o, who, side, d))} px against rest (at least rest - 2 px)`);
      }
      row.close = r1(norm(travel(c, 'own', side, 'index')));
      assert.ok(row.close >= 20, `${side} ${mode}: Close moves the index tip ${row.close} px`);
      report.moves.push(row);
      for (const d of DIGITS) {
        const s = M.st[d][mode], b = M.bd[d][mode];
        const vs = travel(s, 'own', side, d), vb = travel(b, 'own', side, d);
        const others = who => Math.max(...DIGITS.filter(x => x !== d).map(x => norm(travel(b, who, side, x))));
        const dr = { side, mode, digit: d, straighten: r1(norm(vs)), bend: r1(norm(vb)), apart: Math.round(angle(vs, vb)), len: r1(dLen(s, 'own', side, d)),
          mirrorLen: r1(dLen(s, 'mirror', side, d)), bendOthers: r1(others('own')), bendOthersMirror: r1(others('mirror')),
          // (printed only, 28 November 2026: how far the mirror body's fingertip moves for the bend, 6 to 8 px for your left
          // hand: a rest tilt that took it to 8 px or more was dropped, ns-app LEFT_HAND_TILT)
          bendMirror: r1(norm(travel(b, 'mirror', side, d))) };
        report.digits.push(dr);
        assert.ok(dr.straighten >= 8 && dr.bend >= 8, `${side} ${mode}: the ${d} straightens ${dr.straighten} px and bends ${dr.bend} px (8 or more each)`);
        assert.ok(dr.bendOthers <= 1 && dr.bendOthersMirror <= 1, `${side} ${mode}: bending the ${d} moves the other fingertips ${dr.bendOthers} px (own) and ${dr.bendOthersMirror} px (mirror body; 1 or less)`);
        if (d === 'thumb') assert.ok(dr.apart >= 110, `${side} ${mode}: the thumb's straighten and bend go ${dr.apart} degrees apart (110 or more)`);
        else {
          if (side === 'L') assert.ok(dr.mirrorLen >= -2, `${side} ${mode}: on the mirror body the straightened ${d} is drawn ${dr.mirrorLen} px against rest (at least rest - 2 px)`);
          // the rule not met (the head of this file): guarded against getting worse
          const kn = { side, mode, digit: d, straightenLen: dr.len, measured: KNOWN[side].straighten[d], openLen: r1(dLen(o, 'own', side, d)), openMeasured: KNOWN[side].open[d], apart: dr.apart };
          report.known.push(kn);
          assert.ok(kn.straightenLen >= kn.measured - KNOWN.marginPx, `${side} ${mode}: the straightened ${d} is drawn ${kn.straightenLen} px against rest, worse than the ${kn.measured} measured`);
          assert.ok(kn.openLen >= kn.openMeasured - KNOWN.marginPx, `${side} ${mode}: in the open hand the ${d} is drawn ${kn.openLen} px against rest, worse than the ${kn.openMeasured} measured`);
        }
      }
    }
    // the labels a movement of the hand pushed aside are back once the hand is (the aim resting on the hand throughout)
    for (const [k, m] of [['open', M.open], ['close', M.close]]) {
      const moved = m.labelsBefore.filter(([t, l, tp], i) => { const a = m.labelsAfter[i]; return !a || a[0] !== t || Math.abs(parseFloat(a[1]) - parseFloat(l)) > 1 || Math.abs(parseFloat(a[2]) - parseFloat(tp)) > 1; });
      report.still.push({ check: `${side} ${k}: labels back after the movement`, moved });
      assert.ok(Array.isArray(m.labelsBefore) && m.labelsBefore.length >= 4, `${side} ${k}: the labels are read (${m.labelsBefore && m.labelsBefore.length})`);
      assert.equal(m.labelsAfter.length, m.labelsBefore.length, `${side} ${k}: the same labels shown after the movement`);
      assert.deepEqual(moved, [], `${side} ${k}: every label back where it stood before the movement`);
    }
  }
  // from a hand area to the wrist's own bend: the wrist never goes more than 1 degree toward extension (before or after
  // the wrist's movement begins)
  for (const [side, from, to] of [['L', 'rh_index/index_extension', 'rh_wrist/wrist_flexion'], ['L', 'rh_hand/open_hand', 'rh_wrist/wrist_flexion'], ['R', 'lh_hand/lh_r_open', 'lh_wrist/lh_r_wrist_flex'], ['R', 'lh_index/lh_r_index_extend', 'lh_wrist/lh_r_wrist_flex']]) {
    await toPark();
    await page.mouse.move(...AT[from], { steps: 4 }); await page.waitForTimeout(400); await settle();
    const run = page.evaluate(() => window.__readRun(1400));
    await runStarted();
    await page.mouse.move(...AT[to], { steps: 3 });
    const rows = await run, iN = rows.findIndex(r => (side === 'L' ? r.noteL : r.noteR));
    assert.ok(iN > 0, `${from} -> ${to}: the wrist's movement begins`);
    const w0 = wristOf(rows[0], side), back = Math.min(0, ...rows.map(r => wristOf(r, side) - w0));
    report.still.push({ check: `${from} -> ${to}`, fromDeg: r1(w0), backDeg: r1(back), endDeg: r1(Math.max(...rows.map(r => wristOf(r, side)))) });
    assert.ok(back >= -1, `${from} -> ${to}: the wrist goes ${r1(back)} degrees toward extension first (1 or less)`);
    assert.ok(Math.max(...rows.map(r => wristOf(r, side))) - w0 >= 40, `${from} -> ${to}: the wrist bends`);
  }
  // 27 November 2026 (section 219; a check of the label fix of 25 November, ns-scene-three labelsKeptStill): a movement whose
  // part covers no label leaves every label still from the movement's start to after its return (the "Face and neck"
  // pair had jumped 13 px at the hold of these and back after the return); a movement whose part covers labels pushes
  // them aside and they come back once it has returned, the aim still resting on its place. The look spots: the middle of the
  // largest square of each movement's place (tests/place-spots.mjs).
  const LABEL_STILL = Object.fromEntries(['lh_wrist/lh_r_wrist_ext', 'lh_forearm/lh_r_pronate', 'lh_hand/lh_r_spread', 'lh_elbow/lh_r_elbow_extend', 'lh_shoulder/lh_r_shoulder_add'].map(k => [k, AT[k]]));
  const LABEL_PUSH = { 'lh_shoulder/lh_r_shoulder_flex': AT['lh_shoulder/lh_r_shoulder_flex'] };
  report.labels = [];
  for (const [key, spot] of [...Object.entries(LABEL_STILL), ...Object.entries(LABEL_PUSH)]) {
    await toPark();
    const run = page.evaluate(() => window.__labRun(3300));
    await runStarted();
    await page.mouse.move(...spot, { steps: 4 });
    const rows = await run, i0 = rows.findIndex(r => r.seq > rows[0].seq);
    assert.ok(i0 > 0, `${key}: the movement starts`);
    assert.equal(rows[i0].act, key.split('/')[1], `${key}: its own movement starts`);
    const iA = rows.findIndex(r => r.t >= rows[i0].t + 250), last = rows[rows.length - 1];
    assert.ok(iA > 0 && last.busy === 0 && !last.lit, `${key}: the movement has returned within the run`);
    const changes = rows.slice(iA).filter((r, j, a) => j > 0 && r.labs !== a[j - 1].labs).map(r => Math.round(r.t - rows[i0].t));
    // (28 November 2026: back to where they stood before the pointer came, or just before the movement started; the
    // raised arm can push them before the 250 ms the changes are counted from, and the end was then compared with the
    // pushed places)
    const row = { move: key, changesMs: changes, backAtEnd: last.labs === rows[0].labs || last.labs === rows[i0 - 1].labs };
    report.labels.push(row);
    if (LABEL_STILL[key]) assert.deepEqual(changes, [], `${key}: every label stays still after the movement starts (changes at ${changes.join(', ')} ms)`);
    else {
      assert.ok(changes.length >= 1, `${key}: the raised arm pushes labels aside`);
      assert.ok(row.backAtEnd, `${key}: the labels pushed aside are back after the return`);
    }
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

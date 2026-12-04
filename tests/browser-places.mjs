// 26 November 2026 (section 219, point 4; a browser hunt of Body update 78, finding 6: "Pull left foot up" was about 27
// square px against "Curl left big toe" at 1476, and a 7 px grid of the strip met no place for 7 of 142 movements; the
// rule: every area of the brain shows a clear movement). Each movement of an area is now picked in an equal share of
// the area as drawn at the start view, cut across the gyrus (ns-bodymap ACTION_PLACES; 27 November 2026: fitted to
// each view as it settles, the area labels left out, ns-brain VIEW_PLACES).
// In Chromium, at the start view after the tutorial, every pixel of the strip is classified as a fresh look by the
// game's own picker (inspect({ placesAudit })), at 1600x900 and at 1280x720:
//   - every movement has at least a tenth of its area's pixels, and at least 150 px2 at 1600x900 (96 at 1280x720, the
//     same share of the picture), except the right throat's two movements: that whole area is a sliver of about 250 px2
//     at 1600x900 (153 at 1280x720), so its halves are at least 120 (70);
//   - at 1600x900 every movement has a spot whose whole 3x3 neighbourhood picks it, and every alignment of a 7 px lattice
//     meets every movement except the right throat's two;
//   - (27 November 2026) at 1600x900 each of the 11 left-arm dots stands inside its own movement's place and picks it;
//   - (27 November 2026, ns-brain VIEW_PLACES: the places are fitted to the view each time it settles, the labels left
//     out; a check: cut once on the start view, one press of the brain's "back" arrow left 22 movements without a pixel
//     inside the picture and 30 with less than one tenth of their area, and two presses left three out of reach of every
//     look) after one press and after two of "back" and of "forward", the strip being classified inside the picture and
//     out beyond it (700 px above it, 300 px to each side, at every second pixel): each movement with any of its area
//     showing is reachable and has one tenth of its area; after a single press some of each one's pixels are inside
//     the picture too.
// Before (update 80): the smallest share was 1.1 % ("Pull left foot up", 21 px2), 13 movements under a tenth or 150 px2,
// 15 without a 3x3 spot, 2.94 movements missed per 7 px lattice alignment (16 different ones).
//   - (1 December 2026, ns-brain PLACES_STAY) in a tall window, 700 by 900, with more to read: within one view the
//     places stay through three movements (every spot of the start still picks its own movement, no fit, the dots
//     where they stood), and are fitted again after a press of "back" and in a window of another size.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { BODY_MOTOR_MAP } = await import(pathToFileURL(resolve(root, 'scene/src/ns-bodymap.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const errors = [];
const report = { errors, sizes: [] };
const MOVES = BODY_MOTOR_MAP.regions.flatMap(r => r.actions.map(a => `${r.id}/${a.id}`));
const SMALL = new Set(['rh_throat/rh_swallow', 'rh_throat/rh_throat_relax']);
// (3 December 2026: dbdad5c, "Control and activate limbs directly in first-person play", took the brain's turn arrows out
// and turns the brain by a drag, DRAG_TURN.degPerPx a CSS pixel. Where this check pressed the brain's "back" and
// "forward" arrows (15 degrees each) it now drags the brain's own glass up or down by as much. The look follows the
// pointer by default since that change; this check looks at the start view and finds the glass with the free pointer,
// so it turns that off in the stored settings, as the pause page's switch does.)
const { DRAG_TURN } = await import(pathToFileURL(resolve(root, 'scene/src/ns-app.mjs')));
const setOff = page => page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
/** Turns the brain about its own centre by `deg` of its orbit's pitch with a vertical drag that starts on its glass (the
 * free pointer finds the glass with the game's own pick), and puts the pointer back at `park`. Returns the orbit. */
async function tiltBrain(page, deg, park) {
  const vp = page.viewportSize(), orbit = () => page.evaluate(() => window.__nsQA.inspect().state.view.orbit);
  const pts = [];
  for (let y = 20; y < vp.height * 0.6; y += 24) for (let x = 20; x < vp.width - 20; x += 24) pts.push([x, y]);
  pts.sort((p, q) => Math.hypot(p[0] - vp.width / 2, p[1] - vp.height * 0.2) - Math.hypot(q[0] - vp.width / 2, q[1] - vp.height * 0.2));
  let at = null;
  for (const [x, y] of pts) {
    await page.mouse.move(x, y); await page.waitForTimeout(60);
    const t = await page.evaluate(() => window.__nsQA.inspect().controlTargets);
    if (t && t.at === 'pointer' && /^brain:(glass|outline)/.test(t.front || '') && !t.arrow) { at = [x, y]; break; }
  }
  assert.ok(at, 'a place on the brain\'s glass to drag');
  const before = await orbit();
  // (which way a drag down turns the brain's orbit: asked of the game once, by a small drag, then the rest of the turn)
  const drag = async dy => { await page.mouse.move(...at); await page.waitForTimeout(120); await page.mouse.down(); for (let i = 1; i <= 10; i++) { await page.mouse.move(at[0], at[1] + dy * i / 10); await page.waitForTimeout(30); } await page.mouse.up(); await page.waitForTimeout(700); };
  const probePx = 20;
  await drag(probePx);
  const mid = await orbit(), sign = Math.sign(mid.pitch - before.pitch);
  assert.ok(sign !== 0 && Math.abs(mid.yaw - before.yaw) < 1e-6, `a drag down on the brain's glass tilts it (${JSON.stringify(before)} -> ${JSON.stringify(mid)})`);
  const left = deg - (mid.pitch - before.pitch);
  if (Math.abs(left) > 1e-6) await drag(sign * left / DRAG_TURN.degPerPx);
  await page.mouse.move(...park); await page.waitForTimeout(600);
  return orbit();
}
const SIZES = [
  { width: 1600, height: 900, minPx: 150, smallPx: 120, lattice: true },
  { width: 1280, height: 720, minPx: 96, smallPx: 70, lattice: false }
];
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const S of SIZES) {
    const tag = `${S.width}x${S.height}`;
    const page = await browser.newPage({ viewport: { width: S.width, height: S.height } });
    await setOff(page);
    page.setDefaultTimeout(60_000);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
    await page.waitForTimeout(1200);
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
    await page.mouse.move(S.width - 40, S.height - 150); await page.waitForTimeout(800);
    // the strip lies in the top 62 % of the picture at the start view
    const box = [0, 0, S.width - 1, Math.round(S.height * 0.62)];
    const a = await page.evaluate(b => window.__nsQA.inspect({ placesAudit: { box: b, step: 1 } }).placesAudit, box);
    assert.ok(a && Array.isArray(a.rows), `${tag}: the place audit runs (${JSON.stringify(a && a.error)})`);
    const by = new Map(a.rows.map(r => [r.key, r]));
    const rows = MOVES.map(k => by.get(k) || { key: k, px: 0, share: 0, spot3: 0 });
    const small = rows.filter(r => r.share < 0.1 || r.px < (SMALL.has(r.key) ? S.smallPx : S.minPx));
    const min = rows.reduce((m, r) => (r.share < m.share ? r : m)), minPx = rows.reduce((m, r) => (r.px < m.px ? r : m));
    const out = { size: tag, ms: a.ms, movements: rows.length, smallestShare: [min.key, Math.round(min.share * 1000) / 10], smallestPx: [minPx.key, minPx.px] };
    assert.deepEqual(small.map(r => `${r.key} ${r.px} px2 ${Math.round(r.share * 1000) / 10} %`), [], `${tag}: every movement has a tenth of its area and enough pixels`);
    if (S.lattice) {
      const noSpot = rows.filter(r => !(r.spot3 > 0)).map(r => r.key);
      assert.deepEqual(noSpot, [], `${tag}: every movement has a 3x3 spot of its own`);
      const missed = Object.entries(a.missed7 || {}).filter(([k]) => !SMALL.has(k));
      for (const k of MOVES) if (!by.has(k) && !SMALL.has(k)) missed.push([k, 49]);
      assert.deepEqual(missed, [], `${tag}: a 7 px lattice meets every movement but the right throat's, at every alignment`);
      out.missed7 = a.missed7;
      // 27 November 2026 (section 219): the left-arm dots. They were the legacy dots (ns-brain placeRegionMarkers returned
      // null: its MARKERS list names "relax_release", which the map no longer has), most on a neighbouring place. Each of
      // the 11 now stands inside its own movement's place: a look at its centre picks its movement, and without the dots
      // the strip under its centre's 3x3 pixels is that movement's place, and its 5x5 meets no other movement's place
      // (the drawn border between two areas, which picks none, may cross it).
      const dots = await page.evaluate(() => window.__nsQA.inspect({ dots: true }).dots);
      assert.ok(Array.isArray(dots) && dots.length === 11 && !dots.some(d => d.actionId === 'relax_release'), `${tag}: the 11 left-arm dots (${dots && dots.map(d => d.actionId)})`);
      out.dots = [];
      for (const d of dots) {
        assert.ok(d.shown, `${tag}: the ${d.actionId} dot is drawn`);
        const x = Math.round(d.x), y = Math.round(d.y), key = MOVES.find(k => k.endsWith(`/${d.actionId}`) && k.startsWith('rh_'));
        const audit = (r, dots) => page.evaluate(([b, dots]) => window.__nsQA.inspect({ placesAudit: { box: b, step: 1, dots } }).placesAudit.rows, [[x - r, y - r, x + r, y + r], dots]);
        const pick = await audit(0, true), u3 = await audit(1, false), u5 = await audit(2, false);
        const own = rows => (rows.find(q => q.key === key) || { px: 0 }).px;
        out.dots.push({ id: d.actionId, at: [x, y], pick: pick.map(q => q.key), own3: own(u3), own5: own(u5) });
        assert.deepEqual(pick.map(q => q.key), [key], `${tag}: a look at the ${d.actionId} dot picks ${key}`);
        assert.equal(own(u3), 9, `${tag}: under the ${d.actionId} dot: ${JSON.stringify(u3)}`);
        assert.ok(u5.every(q => q.key === key) && own(u5) >= 16, `${tag}: round the ${d.actionId} dot, no other movement's place: ${JSON.stringify(u5)}`);
      }
      // after the brain is tilted back and forward (as by presses of its arrows before): the places fitted to each new view
      out.tilts = [];
      for (const deg of [-15, -15, 45, 15]) {
        const orbit = await tiltBrain(page, deg, [S.width - 40, S.height - 150]);
        const past = await page.evaluate(b => window.__nsQA.inspect({ placesAudit: { box: b, step: 2 } }).placesAudit, [-300, -700, S.width + 299, S.height - 1]);
        const inPic = await page.evaluate(b => window.__nsQA.inspect({ placesAudit: { box: b, step: 2 } }).placesAudit, [0, 0, S.width - 1, S.height - 1]);
        const areaPx = new Map();
        for (const r of past.rows) areaPx.set(r.key.split('/')[0], (areaPx.get(r.key.split('/')[0]) || 0) + r.px);
        const byPast = new Map(past.rows.map(r => [r.key, r])), byPic = new Map(inPic.rows.map(r => [r.key, r]));
        const multi = BODY_MOTOR_MAP.regions.filter(r => r.actions.length >= 2 && (areaPx.get(r.id) || 0) >= 40);
        const keys = multi.flatMap(r => r.actions.map(a => `${r.id}/${a.id}`));
        const unreachable = keys.filter(k => !byPast.has(k)), small = keys.filter(k => byPast.has(k) && byPast.get(k).share < 0.1).map(k => `${k} ${Math.round(byPast.get(k).share * 1000) / 10} %`);
        const outOfPicture = Math.abs(orbit.pitch) <= 15 ? keys.filter(k => byPic.has(k.split('/')[0] + '/' + k.split('/')[1]) === false && [...byPic.keys()].some(q => q.startsWith(k.split('/')[0] + '/'))) : [];
        out.tilts.push({ orbit, unreachable, small, outOfPicture, ms: past.ms + inPic.ms });
        assert.deepEqual(unreachable, [], `${tag} at ${JSON.stringify(orbit)}: every movement can be reached from some look`);
        assert.deepEqual(small, [], `${tag} at ${JSON.stringify(orbit)}: every movement has a tenth of its area`);
        assert.deepEqual(outOfPicture, [], `${tag} at ${JSON.stringify(orbit)}: every movement of an area in the picture has pixels there`);
      }
    }
    report.sizes.push(out);
    await page.close();
  }
  // 1 December 2026 (ns-brain PLACES_STAY; a check of the places fitted to the view): a tall window, 700 by 900, with
  // more to read. The places were cut again in the same view after things that only come and go while playing (a small
  // area's gold ring that pushes the arm labels 28 px, an info card, labels a movement pushed that stay moved): after
  // three movements 13 of the 142 spots of the start no longer picked their own movement (three more fits), and a pass
  // over all movements with those spots started a wrong movement 13 times. Now, within one view: after the same three
  // movements every spot still picks its own movement, no place has been fitted again and the 11 dots stand where they
  // stood. The places are still fitted again when the view changes: a press of the brain's "back" arrow, another size.
  {
    const W = 700, H = 900, tag = `${W}x${H}`, park = [W - 120, Math.round(H * 0.47)];
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    await setOff(page);
    page.setDefaultTimeout(60_000);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
    await page.waitForTimeout(1200);
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
    await page.keyboard.press('r'); await page.waitForTimeout(400); // (more to read: the cards)
    await page.mouse.move(...park);
    const fits = () => page.evaluate(() => window.__nsQA.inspect({ placesFitted: true }).placesFitted.fits);
    // (until no place has been fitted for a second and a half)
    const fitted = async () => { let f = await fits(), since = Date.now(); const t0 = since; while (Date.now() - since < 1500 && Date.now() - t0 < 15000) { await page.waitForTimeout(150); const g = await fits(); if (g !== f) { f = g; since = Date.now(); } } return f; };
    const still = async () => { const t0 = Date.now(); while (Date.now() - t0 < 9000) { const b = await page.evaluate(() => { const s = window.__nsQA.inspect(), m = s.motion || {}; return (m.contracting || []).length + (m.returning || []).length + ((m.arm || {}).contracting || []).length + ((m.arm || {}).returning || []).length + (m.lit ? 1 : 0) + Object.values(s.areasShown || {}).filter(v => v > 0.02).length; }); if (!b) break; await page.waitForTimeout(120); } await page.waitForTimeout(400); };
    const dotsNow = async () => (await page.evaluate(() => window.__nsQA.inspect({ dots: true }).dots)).map(d => [d.actionId, Math.round(d.x * 10) / 10, Math.round(d.y * 10) / 10]);
    await page.waitForTimeout(1500); await still();
    const f0 = await fitted();
    const spots = await page.evaluate(b => { const a = window.__nsQA.inspect({ placesAudit: { box: b, step: 1, spots: true } }).placesAudit, o = {}; for (const r of a.rows) if (Array.isArray(r.spot)) o[r.key] = r.spot; return o; }, [0, 0, W - 1, Math.round(H * 0.72)]);
    const dots0 = await dotsNow();
    assert.deepEqual(MOVES.filter(k => !spots[k]), [], `${tag}: every movement has a spot at the start`);
    const did = [];
    for (const key of ['rh_shoulder/shoulder_abduction', 'lh_hand/lh_r_together', 'lh_jaw/lh_jaw_clench']) {
      const seq = await page.evaluate(() => window.__nsQA.inspect().state.trigger.seq);
      await page.mouse.move(spots[key][0], spots[key][1], { steps: 4 }); await page.waitForTimeout(900);
      const t = await page.evaluate(() => { const s = window.__nsQA.inspect().state; return [s.trigger.seq, s.trigger.actionId]; });
      did.push(t[0] > seq ? t[1] : null);
      await page.mouse.move(...park, { steps: 3 }); await page.waitForTimeout(300); await still();
    }
    assert.deepEqual(did, ['shoulder_abduction', 'lh_r_together', 'lh_jaw_clench'], `${tag}: the three looks start their own movements`);
    const f1 = await fitted();
    const picked = await page.evaluate(sp => { const o = {}; for (const k of Object.keys(sp)) { const [x, y] = sp[k].map(Math.round), a = window.__nsQA.inspect({ placesAudit: { box: [x, y, x, y], step: 1 } }).placesAudit; o[k] = a && a.rows && a.rows[0] ? a.rows[0].key : null; } return o; }, spots);
    const lost = MOVES.filter(k => picked[k] !== k).map(k => `${k} -> ${picked[k]}`);
    const stay = { size: tag, fitsAtStart: f0, fitsAfterThreeMovements: f1, spotsLost: lost, dotsMoved: (await dotsNow()).filter((d, i) => JSON.stringify(d) !== JSON.stringify(dots0[i])) };
    report.stay = stay;
    assert.deepEqual(lost, [], `${tag}: after three movements every spot of the start still picks its own movement`);
    assert.equal(f1, f0, `${tag}: three movements fit no place again (fits ${f0} -> ${f1})`);
    assert.deepEqual(stay.dotsMoved, [], `${tag}: the left-arm dots stand where they stood`);
    // the view changes (the brain tilted back, as by a press of its "back" arrow before): the places are fitted again
    await tiltBrain(page, -15, park);
    const f2 = await fitted();
    assert.ok(f2 > f1, `${tag}: fitted again after the brain is tilted back (fits ${f1} -> ${f2})`);
    await page.setViewportSize({ width: 780, height: 840 }); await page.waitForTimeout(1200);
    const f3 = await fitted();
    assert.ok(f3 > f2, `${tag}: fitted again in a window of another size (fits ${f2} -> ${f3})`);
    Object.assign(stay, { fitsAfterBack: f2, fitsAfterResize: f3 });
    await page.close();
  }
  assert.deepEqual(errors, [], 'no page errors');
  console.log(JSON.stringify(report, null, 1));
  console.log('PASS: every movement has a place large enough to point at');
} catch (e) {
  console.log(JSON.stringify(report, null, 1));
  throw e;
} finally {
  if (browser) await browser.close();
  server.close();
}

// Run with Node and Playwright. NS_PLAYWRIGHT_MODULE and NS_CHROMIUM can point to a local installation.
// NS_ANGLE=vulkan selects an installed Vulkan driver on Linux. The test uses the normal game and its assets.
// NS_RAW=1 refuses the pack index and requires real OBJ responses for every normal game load.
// NS_REDUCED=1 runs the first-person framing check with reduced motion enabled.
import assert from 'node:assert/strict';
import {captureMouse} from './capture-mouse.mjs';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createHandler, HOST } from '../serve-local.mjs';
import { LIMB_KEYS } from '../scene/src/ns-app.mjs';

// 20 November 2026: the view and a newly chosen limb, restated for the current rule (ns-app LIMB_KEYS.view and
// keepInFrameTurn; DESIGN-DECISIONS section 144). This test was written on 19 November for the earlier rule, under which
// choosing a limb turned the view to it and brought its wrist or ankle to the middle of the picture. The owner withdrew
// that the same evening: "Perhaps the problem with the zoom in, zoom out fixes we look up and down is the 3/4 height
// rule. Disregard that rule." Now, after a limb is chosen, its wrist or ankle (its frame point) is inside the picture's
// band, `band` of the half width and `bandUp` of the half height, and the view turns only if it was outside: at the
// start look all four are inside, so choosing a limb there turns nothing.
const { band: limbBand, bandUp: limbBandUp } = LIMB_KEYS.view;
const BAND_SLACK = 0.03; // the turn stops within doneDeg (0.4 degrees) of the band's edge: about 0.014 of the half height
const inLimbBand = (end, slack = 0) => Boolean(end) && Math.abs(end.x) <= limbBand + slack && Math.abs(2 * end.up - 1) <= limbBandUp + slack;
// (24 November 2026, section 204: the mirror body's turn, tilt and push as the arrows set them, from the scene's readback)
const turnOf = state => (state.orbit ? [state.orbit.yawDeg, state.orbit.pitchDeg, state.orbit.pushM] : null);

const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = `${HOST}:${server.address().port}`;
allowedHosts.add(host);
const width = Number(process.env.NS_WIDTH || 1600);
const height = Number(process.env.NS_HEIGHT || 900);
const raw = process.env.NS_RAW === '1';
const reduced = process.env.NS_REDUCED === '1';
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push(`--use-angle=${process.env.NS_ANGLE}`);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  page.setDefaultTimeout(60_000);
  const limbChoices = page.getByRole('group', { name: /Which limb the keys move/ });
  const chosenLimb = limbChoices.locator('[aria-current="true"]');
  const selected = (key, name) => chosenLimb
    .filter({ has: page.getByText(key, { exact: true }) })
    .filter({ hasText: name });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  const assets = { meshPacks: 0, refusedPackIndexes: 0, rawMeshes: 0 };
  page.on('response', response => {
    if (!response.ok()) return;
    const file = new URL(response.url()).pathname;
    if (file.endsWith('.nspack')) assets.meshPacks++;
    if (file.endsWith('.obj')) assets.rawMeshes++;
  });
  if (raw) await page.route('**/packs/PACK-INDEX.json', route => {
    assets.refusedPackIndexes++;
    return route.abort();
  });
  const inspect = () => page.evaluate(() => {
    const s = window.__nsQA.inspect({ arrowTrace: true });
    const compasses = s.arrowTrace.value;
    const mirrorForward = compasses.mirror.dirs.forward;
    // 24 November 2026 (DESIGN-DECISIONS section 204): the tip clear of the strip is the first of the brain's four that is
    // shown and covers no motor area (until then always its forward tip; with main's camera the outside view at the
    // thumb area puts the brain's forward tip over the strip, where it is faded by design, 0.34)
    const brainTips = ['forward', 'back', 'left', 'right'].map(dir => ({ dir, ...compasses.brain.dirs[dir].retainedDraw }));
    const brainForward = brainTips.find(t => t.rootVisible && t.boxOverlapsMotorArea === false) || brainTips[0];
    const tip = document.querySelector('.ns-tip');
    const gl = document.querySelector('#ns-canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      frames: s.frames, healthy: s.phase === 'running' && s.features.bodyRig && !s.placeholder && !s.qa,
      input: s.controlTargets, step: s.areaStep, area: s.state.gaze.regionId, camera: s.camera.pose,
      look: { yaw: s.controls.yaw, pitch: s.controls.pitch, time: s.controls.lookMs },
      tip: tip.getClientRects().length ? { kind: tip.dataset.kind, text: tip.innerText } : null, quietArea: s.quietKeys.regionId,
      status: document.querySelector('#ns-hud .ns-slot-gaze').innerText,
      trigger: s.state.trigger, orbit: s.scene.mirror?.orbit, mirrorCentre: s.scene.mirror?.centre,
      mirrorBox: s.scene.mirror?.onScreen?.box,
      thumbOpposition: s.state.activity.drive.thumb_opposition,
      thumbDrives: Object.fromEntries(['thumb_mcp_flexion', 'thumb_mcp_extension', 'thumb_opposition', 'thumb_reposition'].map(k => [k, s.state.activity.drive[k]])),
      rightArm: ['r_elbow_flex', 'r_shoulder_flex', 'r_shoulder_abd'].map(joint => s.bodyJointTargets[joint]),
      mirrorHover: compasses.mirror.hovered,
      overlapTip: mirrorForward.retainedDraw, overlapClick: mirrorForward.clickPx,
      clearTip: brainForward,
      // each limb's wrist or ankle in the picture (x: -1 .. 1 across, up: 0 .. 1 from the bottom) and the view's turn
      limbs: { turning: s.limbs.turning, ends: Object.fromEntries(Object.entries(s.limbs.ends).map(([limb, e]) => [limb, e && e.inPicture])) },
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
    };
  });
  async function nextFrames(from, count = 4) {
    await page.waitForFunction(({ from, count }) => window.__nsQA.inspect().frames >= from + count, { from, count }, { polling: 80 });
    return inspect();
  }
  async function step(key) {
    const before = await inspect();
    await page.keyboard.press(key);
    await page.waitForFunction(seq => window.__nsQA.inspect().areaStep?.seq > seq,
      before.step?.seq || 0, { polling: 20, timeout: 5_000 });
    const after = await inspect();
    assert.ok(after.step?.to, `${key} did not select an area: ${JSON.stringify(after.step)}`);
    assert.equal(after.area, after.step.to);
    assert.equal(after.tip.kind, 'area');
    assert.equal(after.quietArea, after.area);
    assert.equal(after.input.front, `brain:area:${after.area}`);
    return after;
  }
  async function openPreview() {
    const unloaded = { ...assets };
    await page.goto(`http://${host}/scene/example/preview.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/scene/example/preview.html');
    await page.waitForFunction(() => ['playing', 'error'].includes(document.querySelector('#ns-app')?.dataset.nsPhase));
    if (raw) {
      assert.ok(assets.refusedPackIndexes > unloaded.refusedPackIndexes);
      assert.equal(assets.meshPacks, unloaded.meshPacks);
      assert.ok(assets.rawMeshes > unloaded.rawMeshes);
    } else {
      assert.ok(assets.meshPacks > unloaded.meshPacks);
      assert.equal(assets.rawMeshes, unloaded.rawMeshes);
    }
    const initial = await inspect();
    assert.ok(initial.healthy);
    assert.ok(initial.camera.firstPerson);
    if (process.env.NS_ANGLE === 'vulkan') assert.match(initial.renderer, /Vulkan/);
    return initial;
  }

  async function releasePointer() {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement && window.__nsQA.inspect().shell.mode === 'paused');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement && window.__nsQA.inspect().shell.mode === 'playing');
  }

  async function pointAtMirror() {
    const box = (await inspect()).mirrorBox;
    assert.ok(box?.every(Number.isFinite), 'the current mirror body projects into the view');
    const [x0, y0, x1, y1] = box;
    for (const row of [0.35, 0.2, 0.5, 0.65]) for (const col of [0.5, 0.38, 0.62]) {
      const x = x0 + col * (x1 - x0);
      const y = y0 + row * (y1 - y0);
      if (x <= 0 || x >= width || y <= 0 || y >= height) continue;
      const before = (await inspect()).frames;
      await page.mouse.move(x, y);
      const pointed = await nextFrames(before, 3);
      if (pointed.input.at !== 'pointer' || !pointed.input.front?.startsWith('mirror:') || pointed.input.arrow) continue;
      const stable = await nextFrames(pointed.frames, 4);
      if (stable.input.at === 'pointer' && stable.input.front?.startsWith('mirror:') && !stable.input.arrow) return [x, y];
    }
    assert.fail('no visible mirror-body surface inside its current projected bounds');
  }

  async function waitForMirror() {
    try {
      await page.waitForFunction(() => {
        const carry = window.__nsQA.inspect().state.objectCarry;
        return carry?.held && carry.target === 'mirror';
      }, null, { timeout: 5_000 });
    } catch (error) {
      const info = await page.evaluate(() => {
        const state = window.__nsQA.inspect();
        return { focus: document.activeElement.outerHTML.slice(0, 200), controls: state.controls, carry: state.state.objectCarry, picked: state.controlTargets };
      });
      console.log(JSON.stringify({ case: 'visible mirror hold failed', info }));
      throw error;
    }
  }

  async function moveMirror(dx, dy, returnPoint = null) {
    await releasePointer();
    const [x, y] = await pointAtMirror();
    const before = await inspect();
    await page.keyboard.down('Space');
    await waitForMirror();
    assert.equal(await page.evaluate(() => document.pointerLockElement), null, 'Space keeps the pointer free');
    await page.mouse.move(x + dx, y + dy);
    await nextFrames(before.frames, 8);
    await page.waitForTimeout(300); // Past the tap-to-keep threshold.
    await page.keyboard.up('Space');
    await page.waitForFunction(() => !window.__nsQA.inspect().state.objectCarry.held);
    const displaced = await inspect();
    assert.notDeepEqual(displaced.mirrorCentre, before.mirrorCentre);
    // 24 November 2026 (DESIGN-DECISIONS section 206): until main's drag-to-look start Space captured the pointer, so the
    // move back below turned the look back and the keys that follow were pressed with the crosshair as the aim. Space
    // now leaves the pointer free (the carry above turned the look with it all the same), and a free pointer's move
    // back would turn nothing and would itself be the aim (FREE_AIM). The pointer is captured here, where the carry left
    // it, so the same move back restores the look and the walk goes on with the crosshair, as this path always did.
    await captureMouse(page, x + dx, y + dy);
    // 2 December 2026: the 8 frames are counted from the move back, not from the carry's end. Choosing Capture mouse
    // takes many frames (the pause page and back), so counted from the carry's end they had already passed and the read
    // came at once after the move back, within the pick's lag after a look movement (ns-app PICK_LAG: the controls'
    // answer at the crosshair serves up to two more frames, while the tip's hover is asked every frame). Such a read
    // had the tip hovered but input.arrow false, and the area of the look before the move. On update 81 the tip came
    // under the crosshair at the third correction below, and when that read came too early a fourth correction followed.
    // Since the resting pose of "Five movements no longer go the other way first" (the forearms rest 20 degrees short of
    // palm up, the jaw 3 degrees open) the carries take the mirror body along another path and the tip comes there at the
    // fourth, the last: a read that early failed the walk.
    const captured = await inspect();
    await page.mouse.move(...(returnPoint || [x, y]));
    return nextFrames(captured.frames, 8);
  }

  async function aim() {
    const initial = await openPreview();
    await captureMouse(page, width / 2, height / 2);
    // 24 November 2026 (DESIGN-DECISIONS section 204, CAM70 pass 2): the click at the middle of the window takes the
    // pointer and does nothing else. With the arrows planned from the player camera's eye view but along the brain's
    // placement direction, the mirror body's lower tip lay on the crosshair at the start: this click tilted the mirror
    // body by 15 degrees, and every walk below was made with it tilted.
    const captured = await nextFrames((await inspect()).frames, 6);
    assert.deepEqual(turnOf(captured), turnOf(initial), 'choosing Capture mouse leaves the mirror body as it was');

    // 21 November 2026 (browser hunt of update 62, H6; restated): from a look on no area the first arrow key now goes to
    // the nearest area on ITS side of the crosshair. This walk pressed the RIGHT key first and was taken to the throat
    // area at the lower-LEFT end of the strip (the nearest area of all, whichever key), then went one further left to
    // the left end. The same two areas are now reached with the left key twice.
    // 25 November 2026 (DESIGN-DECISIONS section 217, AREA_START; restated): from the start look, far from every area,
    // the first key goes to the first area on its side of the middle, the toes at the top of the strip's n, and walks
    // outward one area a press. The left key walks the brain's right half down to its lower-left end: the throat area
    // is the 26th area that way and the end the 27th. The rest of this test goes on from those two, as before.
    const start = await step('ArrowLeft');
    assert.equal(start.step.from, null, 'the first key starts from no area');
    assert.equal(start.area, 'rh_toes', 'the first key goes to the top of the n, the first area on its side');
    let firstRight = start;
    for (let i = 0; i < 30 && firstRight.area !== 'rh_throat'; i++) {
      const previous = firstRight.area;
      firstRight = await step('ArrowLeft');
      assert.equal(firstRight.step.from, previous, 'each press goes on from the area the last one reached');
    }
    assert.equal(firstRight.area, 'rh_throat', 'the left key walks down to the throat area');
    const firstLeft = await step('ArrowLeft');
    assert.equal(firstLeft.step.from, firstRight.area);
    assert.notEqual(firstLeft.area, firstRight.area);
    await page.keyboard.press('e');
    await page.waitForFunction(() => {
      const pose = window.__nsQA.inspect().camera.pose;
      return pose.thirdPerson && !pose.moving;
    }, null, { polling: 80 });
    const third = await inspect();
    assert.equal(third.step.to, firstLeft.area);

    // Lift the visible mirror body, then find a motor area whose movement leaves the camera steady.
    await moveMirror(50, -50, [width / 2, height / 2]);

    // 20 November 2026 (ns-app areaWalkCardId): the look is now off the brain, so the walk goes on from the card's area,
    // the area stepped to before the carry (the left end of the walk on the screen). This walk used to go LEFT: it
    // pressed its key 8 frames after the carry, while the Space grip's card (the left hand's area) was still shown
    // for 0.6 s after Space let go, and walked on from the hand's area. On a busy machine 8 frames outlast that window,
    // the walk started at its own end and the key found nothing ("tests 0"). The grip card no longer counts as a place
    // looked at, so the walk starts where it was on any machine, and goes RIGHT to the thumb area (as before the carry
    // was added here). On the way it lands on the neck area, whose movement moves the head for about 1.6 s: the next
    // key waits until the head is still (ns-app AREA_REQUEST_KEEP_MS; it used to be dropped after 1 s).
    // 24 November 2026 (DESIGN-DECISIONS section 204): with the player-controlled camera from GitHub main the outside view
    // looks along the same look from its orbit, so after E the crosshair rests on another place of the strip, which can be
    // an area (rh_jaw, where the eye view's look was on rh_scan_inferior); the walk then goes on from the area under the
    // crosshair, as it does anywhere. With the crosshair on no area it goes on from the card's area, as before.
    const beforeWalk = await inspect();
    let covered = await step('ArrowRight');
    assert.equal(covered.step.from, beforeWalk.area || firstLeft.area, 'after the carry the walk goes on from the area under the crosshair, or else from the area stepped to before it');
    for (let i = 0; i < 20 && covered.area !== 'rh_thumb'; i++) {
      const previous = covered.area;
      covered = await step('ArrowRight');
      assert.equal(covered.step.from, previous);
    }
    assert.equal(covered.area, 'rh_thumb', 'the real outside-view strip walk reaches the left thumb area');
    const gazeLine = page.locator('#ns-hud .ns-slot-gaze').filter({ hasText: /^Looking at \(motor area\): Left thumb\b/ });
    await gazeLine.waitFor({ state: 'attached', timeout: 5_000 });
    // (26 November 2026, ns-bodymap ACTION_PLACES: the thumb area's four movements each have an equal share of it, cut
    // across the gyrus, so the walk's place on the area may now be another thumb movement than the turn: any of them)
    await page.waitForFunction(
      rest => Object.entries(rest).some(([k, v]) => window.__nsQA.inspect().state.activity.drive[k] > v),
      initial.thumbDrives, { polling: 80, timeout: 5_000 });
    covered = await inspect();
    // Move the drawn forward tip toward the same crosshair. A pointer carry restores the previous look on release.
    // Each correction uses part of the measured screen error because the camera moves with the look during a carry.
    // (24 November 2026, section 204, second pass: four corrections, as before the first pass. The first pass allowed 8,
    // for a reason that was wrong: its walks were made with the mirror body tilted by the capture click above. With the
    // mirror body at rest the tip came under the crosshair at the third carry in most walks; in some walks no place of
    // the mirror body puts it there at all (the tip jumps from about y 345 to about y 520 as the mirror body comes
    // down, also with the mirror body's opening plan of the first pass), and then neither 8 carries nor smaller ones
    // reach it: DESIGN-DECISIONS section 204, "Not done". Each carry and the mirror body's centre are logged.)
    for (let n = 0; n < 4 && (!covered.input.arrow || covered.mirrorHover !== 'forward'); n++) {
      assert.ok(covered.overlapClick?.every(Number.isFinite));
      const dx = Math.round((width / 2 - covered.overlapClick[0]) * 0.42);
      const dy = Math.round((height / 2 - covered.overlapClick[1]) * 0.42);
      covered = await moveMirror(dx, dy);
      console.log(JSON.stringify({ case: 'mirror tip correction', n, dx, dy, click: covered.overlapClick, hover: covered.mirrorHover, arrow: covered.input.arrow, area: covered.area, front: covered.input.front, centre: covered.mirrorCentre, orbit: turnOf(covered) }));
    }
    assert.equal(covered.mirrorHover, 'forward', 'the carried mirror tip reaches the actual thumb ray');
    // Pointer movement releases keyboard aim. Step away from the area now under the compass tip and then back to it.
    if (covered.area !== 'rh_thumb') {
      const adjacent = await step('ArrowRight');
      assert.equal(adjacent.step.from, 'rh_thumb');
      assert.equal(adjacent.area, 'rh_index');
      covered = await step('ArrowLeft');
      assert.equal(covered.step.from, adjacent.area);
      // 20 November 2026: read the tip's hover from the next frames, not from the step's own frame. A frame finds the
      // tip under the crosshair (arrowHitAt, for the hover) before it applies the camera of that frame's look, and the
      // outside view's camera turns with the look, so the hover follows a step one frame later; controlTargets is picked
      // again after the camera. Recorded frame by frame on a busy machine: the step back to the thumb area at frame 337
      // with input.arrow true and the hover still null, the hover 'forward' from frame 338 on (and on the step away,
      // frame 333, the hover still 'forward'). This test read the step's own frame when the machine was busy.
      covered = await nextFrames(covered.frames, 2);
    }
    assert.equal(covered.area, 'rh_thumb');
    assert.equal(covered.input.arrow, true, 'the regression path must include an actual orbit tip');
    assert.equal(covered.mirrorHover, 'forward');
    assert.equal(covered.input.front, 'brain:area:rh_thumb');
    assert.equal(covered.overlapTip.rootVisible, true);
    assert.equal(covered.overlapTip.meshVisible, true);
    assert.equal(covered.overlapTip.boxOverlapsMotorArea, true);
    assert.ok(covered.overlapTip.opacityScale > 0 && covered.overlapTip.opacityScale < 0.5);
    assert.equal(covered.clearTip.rootVisible, true);
    assert.equal(covered.clearTip.opacityScale, 1);
    assert.match(covered.tip.text, /Click follows the arrow\. Shift-click presses this area\./);
    assert.match(covered.status, /Looking at \(motor area\)/);
    assert.equal(covered.trigger.source, 'gaze', 'A motor-area look makes a keyboard look activate its area');
    assert.equal(covered.trigger.regionId, covered.area);
    assert.ok(covered.trigger.seq > third.trigger.seq);
    assert.ok(Object.keys(initial.thumbDrives).some(k => covered.thumbDrives[k] > initial.thumbDrives[k]), 'the keyboard look drives a simulated thumb movement');
    return { initial, third, covered };
  }

  async function checkLimbFraming() {
    const initial = await openPreview();
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), reduced);
    await selected('1', 'Left arm').waitFor();
    const framed = [];
    // One choice; `before` was read just before the key. With the pointer free, the pointer is then put on the limb's
    // own wrist or ankle and must find that limb (20 November 2026: it was put at the middle of the picture, 0.6 of the
    // way up, where the earlier rule's turn brought the end).
    // 24 November 2026 (DESIGN-DECISIONS section 204): the player-controlled camera from GitHub main ("The game leaves
    // the view where you set it until you move it again"; ns-app limbView is never started with it) never turns the view
    // to a chosen limb. Until then a limb whose wrist or ankle was outside the picture's band turned the view until it was
    // inside, and this test waited for that turn (it timed out here on the combined branch). Now choosing a limb leaves
    // the view as it was. From the start view the camera stands far enough back for the whole body to be in the picture,
    // so there each wrist and ankle must be in the picture and the pointer put on it must find that limb; from a look
    // elsewhere the player turns the view himself.
    const inPicture = end => Boolean(end) && Math.abs(end.x) <= 1 && end.up >= 0 && end.up <= 1;
    async function chooseAndFrame(key, name, limb, before, pointerFree) {
      await page.keyboard.press(key);
      await selected(key, name).waitFor({ timeout: 5_000 });
      await page.waitForTimeout(950); // (one framing turn of the earlier camera took at most 900 ms)
      let settled = await nextFrames((await inspect()).frames);
      const end = settled.limbs.ends[limb];
      assert.equal(settled.limbs.turning, false, `${name}: choosing a limb never turns the view`);
      assert.deepEqual([settled.look.yaw, settled.look.pitch], [before.look.yaw, before.look.pitch],
        `${name}: choosing it leaves the view where the player put it`);
      if (pointerFree) {
        assert.ok(inPicture(end), `${name}: from the start view its wrist or ankle is in the picture: ${JSON.stringify(end)}`);
        // (CAM70 pass 2: and inside the picture's band, as before the player camera; measured with it: leftLeg (-0.093,
        // 0.55), rightLeg (0.091, 0.55), rightArm (0.202, 0.563), leftArm (-0.209, 0.57). A change that pushes a wrist or
        // an ankle toward the edge of the start picture fails here.)
        assert.ok(inLimbBand(end, BAND_SLACK), `${name}: from the start view its wrist or ankle is inside the picture's band: ${JSON.stringify(end)}`);
        await page.mouse.move((1 + end.x) / 2 * width, (1 - end.up) * height);
        settled = await nextFrames(settled.frames);
        assert.equal(settled.input.at, 'pointer');
        assert.match(settled.input.front, new RegExp(`^own:(?:bone|muscle):${limb}$`));
      }
      assert.equal(settled.camera.firstPerson, true);
      assert.equal(settled.trigger.seq, before.trigger.seq);
      framed.push({ key, inBand: inLimbBand(end, BAND_SLACK), before: before.look, settled: settled.look, end, hit: settled.input.front });
      return settled;
    }
    for (const [key, name, limb] of [
      ['2', 'Left leg', 'leftLeg'], ['3', 'Right leg', 'rightLeg'], ['4', 'Right arm', 'rightArm'], ['1', 'Left arm', 'leftArm']
    ]) {
      const before = await inspect();
      assert.equal(before.trigger.seq, initial.trigger.seq);
      await chooseAndFrame(key, name, limb, before, true);
    }
    // A choice whose wrist or ankle is outside the band leaves the view where it is too (24 November 2026; until then it
    // turned the view, just far enough). Look up (the pointer captured) until both ankles have left the picture's band,
    // then choose the right leg.
    const beforeCapture = await inspect();
    await captureMouse(page, width / 2, height / 2);
    assert.deepEqual(turnOf(await nextFrames((await inspect()).frames, 6)), turnOf(beforeCapture), 'choosing Capture mouse again leaves the mirror body as it was');
    const pointer = { x: width / 2, y: height / 2 };
    async function lookBy(dx, dy, steps = 10) {
      const from = await inspect();
      for (let i = 0; i < steps; i++) {
        pointer.x += dx / steps; pointer.y += dy / steps;
        await page.mouse.move(pointer.x, pointer.y);
      }
      await page.waitForFunction(time => window.__nsQA.inspect().controls.lookMs !== time, from.look.time, { polling: 20 });
      return nextFrames((await inspect()).frames, 8);
    }
    const away = await lookBy(0, -250);
    assert.ok(!inLimbBand(away.limbs.ends.rightLeg), `looking up takes the right ankle out of the band: ${JSON.stringify(away.limbs.ends.rightLeg)}`);
    const reframed = await chooseAndFrame('3', 'Right leg', 'rightLeg', away, false);
    assert.ok(!inLimbBand(reframed.limbs.ends.rightLeg), 'the view did not turn toward the right ankle');
    // The pointer has the look at any moment: look up again so that the left ankle is outside the band (the right leg, now
    // chosen, is aimed by the look's up and down: main's joint aim), choose the left leg (nothing turns), and move the
    // pointer: the choice never takes the look.
    const awayAgain = await lookBy(0, -250);
    assert.ok(!inLimbBand(awayAgain.limbs.ends.leftLeg), `looking up takes the left ankle out of the band: ${JSON.stringify(awayAgain.limbs.ends.leftLeg)}`);
    await page.keyboard.press('2');
    await selected('2', 'Left leg').waitFor({ timeout: 5_000 });
    const automatic = await inspect();
    assert.equal(automatic.limbs.turning, false, 'choosing the left leg does not turn the view');
    pointer.x += 100; pointer.y -= 45;
    await page.mouse.move(pointer.x, pointer.y);
    await page.waitForFunction(time => window.__nsQA.inspect().controls.lookMs !== time, automatic.look.time, { polling: 20 });
    const manual = await inspect();
    assert.notEqual(manual.look.yaw, automatic.look.yaw);
    await page.waitForTimeout(950);
    assert.deepEqual((await inspect()).look, manual.look, 'the selected limb never retakes the look after pointer movement');
    assert.ok(await selected('2', 'Left leg').isVisible());
    console.log(JSON.stringify({ chromium: browser.version(), raw, reduced, case: 'first-person limb framing', framed, automatic: automatic.look, manual: manual.look }));
  }

  async function waitForPress(before, actionId) {
    await page.waitForFunction(({ area, seq, actionId }) => {
      const trigger = window.__nsQA.inspect().state.trigger;
      return trigger.seq > seq && trigger.regionId === area && trigger.source === 'click' && trigger.actionId === actionId;
    }, { area: before.area, seq: before.trigger.seq, actionId }, { polling: 80, timeout: 5_000 });
    return inspect();
  }

  async function orbitForward(before) {
    await page.waitForFunction(pitch => window.__nsQA.inspect().scene.mirror?.orbit?.pitchDeg > pitch, before.orbit.pitchDeg, { polling: 80, timeout: 5_000 });
    const after = await inspect();
    assert.equal(after.orbit.pitchDeg, before.orbit.pitchDeg + 15);
    assert.equal(after.orbit.yawDeg, before.orbit.yawDeg);
    assert.equal(after.trigger.seq, before.trigger.seq, 'clicking the arrow does not press the covered area');
    return after;
  }

  async function checkStrip() {
    // Keep limb selection in the outside view so the eye-view framing turn
    // does not move the camera away from the overlap on the motor strip.
    const selection = await aim();
    if (process.env.NS_SCREENSHOT) await page.screenshot({ path: process.env.NS_SCREENSHOT });
    await selected('1', 'Left arm').waitFor();
    for (const [key, name] of [['2', 'Left leg'], ['3', 'Right leg'], ['1', 'Left arm'], ['4', 'Right arm']]) {
      await page.keyboard.press(key);
      await selected(key, name).waitFor({ timeout: 5_000 });
      const after = await inspect();
      assert.equal(after.camera.thirdPerson, true);
      assert.equal(after.area, selection.covered.area);
      assert.equal(after.trigger.seq, selection.covered.trigger.seq, `Number ${key} selects a limb without pressing a motor area`);
      assert.deepEqual(after.orbit, selection.covered.orbit);
    }

    const left = await step('ArrowLeft');
    assert.equal(left.step.from, selection.covered.area);
    await page.keyboard.down('w');
    await page.waitForFunction(before => {
      const pose = window.__nsQA.inspect().bodyJointTargets;
      return ['r_elbow_flex', 'r_shoulder_flex', 'r_shoulder_abd']
        .some((joint, i) => Math.abs(pose[joint] - before[i]) > 0.5);
    }, left.rightArm, { polling: 80, timeout: 5_000 });
    await page.keyboard.up('w');
    const moved = await inspect();
    assert.ok(await selected('4', 'Right arm').isVisible());
    console.log(JSON.stringify({ chromium: browser.version(), width, height, case: 'limb selection, left step and W', ...selection, left, moved }));

    const shifted = await aim();
    await page.keyboard.down('Shift');
    await page.waitForFunction(() => window.__nsQA.inspect().controlTargets.reach);
    // While captured, mouse.click(x, y) first moves the pointer and therefore the player's look.
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.up('Shift');
    const withShift = await waitForPress(shifted.covered, shifted.covered.trigger.actionId);
    assert.deepEqual(withShift.orbit, shifted.covered.orbit);
    console.log(JSON.stringify({ case: 'Shift-click area', ...shifted, after: withShift }));

    const arrow = await aim();
    await page.keyboard.press('r');
    // 19 November 2026: reading starts ON at its short level (the tip stays with it), so R now goes to the full cards.
    await page.waitForFunction(() => document.querySelector('#ns-app[data-ns-read="more"]') !== null, null, { polling: 80, timeout: 5_000 });
    const withCards = await nextFrames(arrow.covered.frames);
    assert.equal(withCards.area, arrow.covered.area);
    assert.ok(withCards.status.includes(arrow.covered.tip.text.split('\n')[0]));
    assert.ok(await page.locator('#ns-hud .ns-slot-gaze').isVisible(), 'the expanded HUD shows the selected area');
    assert.equal(withCards.tip, null);
    await page.mouse.down();
    await page.mouse.up();
    const withClick = await orbitForward(arrow.covered);
    assert.doesNotMatch(withClick.tip?.text || '', /Shift-click presses this area/);
    await page.keyboard.press('e');
    await page.waitForFunction(() => window.__nsQA.inspect().camera.pose.firstPerson, null, { polling: 80 });
    const returned = await inspect();
    assert.equal(returned.healthy, true);
    assert.doesNotMatch(returned.tip?.text || '', /Shift-click presses this area/);
    console.log(JSON.stringify({ case: 'cards show selected area, plain click turns mirror and E returns', ...arrow, withCards, after: withClick, returned }));

    await aim();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement && window.__nsQA.inspect().shell.mode === 'paused', null, { polling: 80 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.pointerLockElement && window.__nsQA.inspect().shell.mode === 'playing', null, { polling: 80 });
    const freePointer = await inspect();
    assert.ok(freePointer.overlapClick?.every(Number.isFinite), 'the visible mirror tip has a real pointer position');
    await page.mouse.move(...freePointer.overlapClick);
    const hovered = await nextFrames(freePointer.frames);
    assert.equal(hovered.input.arrow, true);
    assert.equal(hovered.mirrorHover, 'forward');
    assert.equal(hovered.overlapTip.opacityScale, freePointer.overlapTip.opacityScale);
    assert.deepEqual(hovered.orbit, freePointer.orbit, 'hovering leaves the mirror still');
    await page.mouse.click(...freePointer.overlapClick);
    const withPointer = await orbitForward(hovered);
    console.log(JSON.stringify({ case: 'free pointer clicks a faded tip at its drawn position', freePointer, hovered, after: withPointer }));
  }

  await checkLimbFraming();
  if (!reduced) await checkStrip();
  console.log(JSON.stringify({ raw, reduced, assets, errors }));
  assert.deepEqual(errors, []);
} finally {
  if (browser) await browser.close();
  server.close();
  await once(server, 'close');
}

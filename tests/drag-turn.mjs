// 3 December 2026: since dbdad5c ("Control and activate limbs directly in first-person play") the brain and the mirror
// body have no turn arrows; each is turned about its own centre by a drag that starts on it (ns-app DRAG_TURN,
// DRAG_TURN_DIRS). Helpers for the browser checks of that (not a test file itself). The page must have the free pointer
// as the aim, the look-follows-pointer setting off (setOff, before the page is opened), so that a resting pointer is
// what the game's own pick reads and moving it turns no look.

/** Turns the look-follows-pointer setting off in the stored settings, as the pause page's switch does. */
export const setOff = page => page.addInitScript(() => {
  try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ }
});

/** The game's own readings for these checks: the two items' orbits, the look, the camera, the last motor press, whether
 * either arrow set is shown and what the free pointer is on. */
export const readTurn = page => page.evaluate(() => {
  const s = window.__nsQA.inspect({ arrowTrace: true }), trace = s.arrowTrace && s.arrowTrace.value;
  const t = s.controlTargets || {};
  return {
    frames: s.frames, healthy: s.phase === 'running' && s.features.bodyRig && !s.placeholder && !s.qa,
    brain: { ...s.state.view.orbit }, mirror: { ...s.features.round5.mirrorOrbit },
    look: [s.controls.yaw, s.controls.pitch], camera: s.camera.pose, trigger: { ...s.state.trigger },
    arrows: trace ? [trace.brain.shown, trace.mirror.shown] : null, compassArrows: s.features.round5.compassArrows,
    front: t.front || null, at: t.at || null, arrow: t.arrow === true, viewport: [innerWidth, innerHeight],
    // the lens of the camera the picture is drawn with, and the mirror body's turn as the scene draws it
    lens: trace && trace.activeCamera ? trace.activeCamera.fovYDeg : null,
    drawnMirror: s.scene.mirror && s.scene.mirror.orbit ? { ...s.scene.mirror.orbit } : null
  };
});

/** Which way a drag turns the brain and the mirror body, as the player sees it (ns-app DRAG_TURN_DIRS: the near surface
 * follows the pointer): a drag down tilts the item's top toward you, its pitch grows (the orbit step 'forward'); a drag
 * to the right turns its near side to the right, its yaw falls (the orbit step 'left'). Written out here, not read from
 * the game, so that a drag that turns an item the other way fails the checks. [axis, sign] for each drag direction. */
export const DRAG_WAY = Object.freeze({ down: Object.freeze(['pitch', 1]), up: Object.freeze(['pitch', -1]), right: Object.freeze(['yaw', -1]), left: Object.freeze(['yaw', 1]) });

/** The signed change of an angle from `from` to `to` (degrees); a yaw is taken the short way round. */
export function turnBy(from, to, axis) {
  const d = to - from;
  return axis === 'yaw' ? ((d % 360) + 540) % 360 - 180 : d;
}

/** A place where the game's own pick at the resting free pointer names `pattern` (a RegExp on controlTargets.front),
 * searched on a grid from `near` outward inside `box` ([x0, y0, x1, y1], CSS px). Returns [x, y] or null. */
export async function findOn(page, pattern, { box = null, near = null, step = 24, waitMs = 60 } = {}) {
  const [w, h] = await page.evaluate(() => [innerWidth, innerHeight]);
  const b = box || [10, 10, w - 10, h - 10], c = near || [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const pts = [];
  for (let y = b[1]; y <= b[3]; y += step) for (let x = b[0]; x <= b[2]; x += step) pts.push([Math.round(x), Math.round(y)]);
  pts.sort((p, q) => Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(q[0] - c[0], q[1] - c[1]));
  for (const [x, y] of pts) {
    await page.mouse.move(x, y); await page.waitForTimeout(waitMs);
    const t = await page.evaluate(() => window.__nsQA.inspect().controlTargets);
    if (t && t.at === 'pointer' && !t.arrow && pattern.test(t.front || '')) return [x, y];
  }
  return null;
}

/** A press at `at`, a drag by (dx, dy) CSS px in `steps` moves, and the release; then `settleMs` of waiting. With
 * `touch` (a CDP session of the page) the drag is made with a finger, by touch events, instead of the mouse. */
export async function dragBy(page, at, dx, dy, { steps = 12, stepMs = 25, settleMs = 600, touch = null } = {}) {
  if (touch) {
    const send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await send('touchStart', at[0], at[1]); await page.waitForTimeout(60);
    for (let i = 1; i <= steps; i++) { await send('touchMove', at[0] + dx * i / steps, at[1] + dy * i / steps); await page.waitForTimeout(stepMs); }
    await send('touchEnd');
    await page.waitForTimeout(settleMs);
    return;
  }
  await page.mouse.move(at[0], at[1]); await page.waitForTimeout(120);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) { await page.mouse.move(at[0] + dx * i / steps, at[1] + dy * i / steps); await page.waitForTimeout(stepMs); }
  await page.mouse.up();
  await page.waitForTimeout(settleMs);
}

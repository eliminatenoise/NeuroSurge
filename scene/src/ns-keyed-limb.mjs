/** A verified keyboard interval for one selected, unheld limb. Times are monotonically increasing milliseconds. */
export function keyedLimbSteps(spans, startMs, endMs, actualAxes) {
  if (!spans || !spans.length || !Number.isFinite(startMs) || !(endMs > startMs)) return null;
  const last = spans.at(-1).axes;
  // A higher-level camera or contact override can veto or alter this frame's command.
  if (last.x !== actualAxes.x || last.z !== actualAxes.z) return null;
  const firstMs = Math.max(startMs, endMs - 500);
  const steps = [];
  let moved = false;
  for (const span of spans) {
    const lo = Math.max(firstMs, span.startMs);
    const duration = span.endMs - lo;
    if (duration <= 0) continue;
    const moving = span.axes.x !== 0 || span.axes.z !== 0;
    const n = moving ? Math.max(1, Math.ceil(duration * 0.06 - 1e-8)) : 1;
    const dt = duration / n / 1000;
    for (let j = 1; j <= n; j++) steps.push({ endMs:lo + j * duration / n, dt, axes:span.axes });
    moved ||= moving;
  }
  // A key newly down at the exact frame boundary contributes no earlier movement.
  // If it is still up and was up throughout, retain the established idle hold path.
  const terminalPress = last.x !== 0 || last.z !== 0;
  return { steps, handle:moved || terminalPress, agedMs:firstMs - startMs };
}

/** Only replay a leg in an otherwise stationary body. A draw-end pose cannot reconstruct
 * the intervening course of a contraction, a moving trunk or a returning adjacent limb.
 */
export function stableLimbSurroundings(previous, accepted) {
  if (!previous || !accepted) return false;
  for (const activity of [previous, accepted]) {
    if (activity.dance?.active || Object.keys(activity.bodyJerk || {}).length ||
        Object.keys(activity.armJerk || {}).length) return false;
    if (Object.values(activity.bodyVel || {}).some(v => !Number.isFinite(v) || Math.abs(v) > 1e-8)) return false;
  }
  const before = previous.bodyJointTargets, after = accepted.bodyJointTargets;
  if (!before || !after) return false;
  const keys = Object.keys(before);
  return keys.length === Object.keys(after).length && keys.every(k =>
    Number.isFinite(before[k]) && Number.isFinite(after[k]) && Math.abs(before[k] - after[k]) <= 1e-8);
}

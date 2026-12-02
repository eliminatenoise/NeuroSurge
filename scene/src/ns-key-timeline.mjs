/** Timestamped, piecewise-constant input axes. Times are milliseconds on one monotonic clock. */
export function createKeyTimeline({ maxEdges = 64 } = {}) {
  if (!Number.isSafeInteger(maxEdges) || maxEdges < 1) {
    throw new RangeError('maxEdges must be a positive safe integer');
  }

  let cursorMs = null;
  let activeAxes = null;
  let lastObservationMs = -Infinity;
  let pending = [];
  let incomplete = true;

  const validTime = value => Number.isFinite(value) && value >= 0;
  const validAxis = value => Number.isFinite(value) && value >= -1 && value <= 1;
  const validAxes = axes => axes != null && validAxis(axes.x) && validAxis(axes.z);
  const copy = axes => ({ x: axes.x, z: axes.z });
  const same = (a, b) => a.x === b.x && a.z === b.z;

  /** Start a fresh input epoch, discarding observations and held state from the old epoch. */
  function reset(timeMs, axes) {
    pending = [];
    const valid = validTime(timeMs) && validAxes(axes);
    cursorMs = valid ? timeMs : null;
    activeAxes = valid ? copy(axes) : null;
    lastObservationMs = valid ? timeMs : -Infinity;
    incomplete = !valid;
    return valid;
  }

  /** Record the complete axes AFTER an input change. Call order breaks timestamp ties. */
  function observe(timeMs, axes) {
    if (cursorMs === null) return false;
    const ordered = validTime(timeMs) && timeMs >= cursorMs && timeMs >= lastObservationMs;
    if (validTime(timeMs)) lastObservationMs = Math.max(lastObservationMs, timeMs);
    if (incomplete || !ordered || !validAxes(axes)) {
      incomplete = true;
      pending = [];
      return false;
    }
    const previous = pending.length ? pending[pending.length - 1].axes : activeAxes;
    if (same(previous, axes)) return true;
    if (pending.length === maxEdges) {
      incomplete = true;
      pending = [];
      return false;
    }
    pending.push({ timeMs, axes: copy(axes) });
    return true;
  }

  // An end snapshot can seed the NEXT interval. If observations beyond that boundary
  // were discarded, continue reporting the gap until an end snapshot covers their time.
  function reanchor(endMs, currentAxes) {
    const discardedThrough = lastObservationMs;
    reset(endMs, currentAxes);
    if (discardedThrough > endMs) {
      incomplete = true;
      lastObservationMs = discardedThrough;
    }
    return null;
  }

  /**
   * Return spans for [startMs,endMs), using the corroborating axes snapshot AT endMs.
   * A zero-length span records an instantaneous state at a tied or terminal edge.
   * A zero-length interval with no edges returns []. An unavailable interval returns
   * null; a valid end snapshot seeds recovery. Endpoint agreement cannot uncover an
   * unobserved press/release pair. Sampled devices must report their observation clock.
   */
  function consume(startMs, endMs, currentAxes) {
    if (!validTime(endMs) || (cursorMs !== null && endMs < cursorMs)) return null;
    if (!validAxes(currentAxes)) {
      incomplete = true;
      pending = [];
      lastObservationMs = Math.max(lastObservationMs, endMs);
      return null;
    }
    if (!validTime(startMs) || startMs > endMs || startMs !== cursorMs || incomplete) {
      return reanchor(endMs, currentAxes);
    }

    let count = 0;
    while (count < pending.length && pending[count].timeMs <= endMs) count++;
    const finalAxes = count ? pending[count - 1].axes : activeAxes;
    if (!same(finalAxes, currentAxes)) return reanchor(endMs, currentAxes);

    const spans = [];
    let from = startMs;
    let axes = activeAxes;
    function append(until) {
      spans.push({ startMs: from, endMs: until, axes: copy(axes) });
    }
    for (let i = 0; i < count; i++) {
      const edge = pending[i];
      if (edge.timeMs > from || i > 0) append(edge.timeMs);
      from = edge.timeMs;
      axes = edge.axes;
    }
    if (endMs > from || count > 0) append(endMs);

    activeAxes = finalAxes;
    cursorMs = endMs;
    pending = pending.slice(count);
    lastObservationMs = Math.max(lastObservationMs, endMs);
    return spans;
  }

  // A speculative reach/camera attempt must not consume, discard or renew any edge.
  function preview(startMs, endMs, axes) {
    const oldCursor=cursorMs, oldAxes=activeAxes, oldObservation=lastObservationMs;
    const oldPending=pending.slice(), oldIncomplete=incomplete;
    try { return consume(startMs,endMs,axes); }
    finally {
      cursorMs=oldCursor;activeAxes=oldAxes;lastObservationMs=oldObservation;
      pending=oldPending;incomplete=oldIncomplete;
    }
  }
  return { observe, reset, consume, preview };
}

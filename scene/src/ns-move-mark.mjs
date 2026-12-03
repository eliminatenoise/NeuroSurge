/** NeuroSurge: a ring round a part whose movement is too small to see (2 December 2026).
 *
 * What was wrong. Several movements carry their part only a few pixels across the picture at the start view, with
 * their real joint ranges: at 1600x900 "Turn right sole outward" moved the foot 2.4 px on your own body and 2.7 px on
 * the mirror body, the toes 5 to 10 px; at 1280x720 "Bring left fingers together" moved a fingertip 2.1 / 1.2 px and
 * the mirror body's single finger bends 5 to 8 px; on a 390x844 phone the soles moved 1 to 3 px. The software drawing
 * renders into a picture of about 68,000 pixels (4.6 CSS px to one drawn pixel at 1600x900), so such a movement is
 * less than two drawn pixels: the player saw the area light up and nothing move. Making the angles larger would show
 * movements the body cannot make, and a close-up or a turn of the view would take the camera from the player.
 *
 * What the player sees now. When a movement starts, the scene notes where every drawn bone of your body and of the
 * mirror body stands. A few frames later (decideS: the part has reached its end in the first two to four frames) it
 * looks at how far each body's bones have moved on screen. On a body whose furthest-moved bone has gone less than
 * smallPx, a ring in the area's own colour is drawn round the bones that moved (those that went moverShare of the
 * furthest or more: a turned sole moves the heel and the front of the foot alike, 50 px apart on the mirror body) and
 * follows them (out, during the hold and back), at full strength for showS from the press and then fading over fadeS. A body whose part travels further, or where
 * nothing moved, gets no ring: the movement shows by itself there. A face movement is read from the skin: each face
 * shape's most-moved vertex stands in as a bone (faceShiftPx). The ring is a page element over the picture, so it
 * is sharp at every picture size and in both drawings; it takes no pointer, changes no camera and holds nothing: the
 * movement and its return are exactly as before.
 *
 * Pure: plain numbers and objects; nothing here touches the page or the scene (ns-scene-three does both).
 */

/** The rules (display choices).
 *  smallPx      a part that moves less than this on screen gets the ring (CSS px)
 *  minPx        a body whose bones moved less than this has nothing to point at (the part out of the picture, or a
 *               clenched jaw that goes nowhere): no ring
 *  faceOn       a face shape counts as moved once it is this share of its full strength away from where it stood at
 *               the press, however little that shows (faceShiftPx)
 *  decideS      the travel is read over this much time from the press (the part reaches its end within about 0.07 s)
 *  retakeS      until this long after the press a farther travel than the one the ring was taken from takes the ring
 *               again, from the bones moving then (markOpen). Since main's latest change a click's movement eases out to
 *               its end in ns-actions CLICK_HALF_S, 0.18 s, and back in as long: at a few frames a second the ring was
 *               taken before the end, round the bones moving then, and in a check of the join it lay 20 px off the
 *               part. (Reading the travel only at 0.2 s instead showed the ring on a phone only once the part was half
 *               way back.)
 *  reducedDecideS  the same under reduced motion, where the part eases out on a soft spring
 *  showS        the ring is at full strength until this long after the press (the movement, its hold and its return
 *               take about 1.3 s)
 *  fadeS        then it fades out over this long (under reduced motion it stays steady for half of it and then goes)
 *  bigShare     a ring whose bone later moves more than smallPx x this is taken away (it moves enough to be seen)
 *  moverShare, maxMovers   the bones the ring goes round: those that moved this share of the furthest or more, at most
 *               this many (the furthest first)
 *  radiusShare, radiusMinPx, radiusMaxPx   the ring's least radius: this share of the picture's shorter side, within
 *               these; padPx, growMax   it is wider where the bones it goes round need it: padPx past the furthest of
 *               them from its middle, at most growMax times the least radius. (3 to 3.5 in a check of the join: since
 *               main's latest change a click turns your own right sole with eight bones of the foot moving half as far
 *               as the furthest or more, 85 px from heel to front at 1600x900, and the ring of 3 times left the
 *               furthest of them 3 px outside it)
 */
export const MOVE_MARK = Object.freeze({
  smallPx: 12, minPx: 0.6, faceOn: 0.25, decideS: 0.12, retakeS: 0.3, reducedDecideS: 0.3, showS: 1.4, fadeS: 0.8, bigShare: 1.5,
  moverShare: 0.5, maxMovers: 12, radiusShare: 0.017, radiusMinPx: 10, radiusMaxPx: 16, padPx: 6, growMax: 3.5
});

export const MARK_BODIES = Object.freeze(['own', 'mirror']);

/** Whether a mark still reads which bones move (pure): before its ring is taken, and until retakeS after the press
 * (the scene then measures every bone, not only the ring's). */
export function markOpen(mark, t, M = MOVE_MARK) {
  return Boolean(mark) && (!mark.decided || t - mark.at < M.retakeS);
}

/** A new mark at time `at` (seconds) for the movement just started. */
export function newMoveMark(at, { reduced = false, regionId = null, actionId = null, color = null } = {}) {
  return {
    at, reduced: reduced === true, regionId, actionId, color,
    decided: false, done: false,
    peak: { own: null, mirror: null },   // the frame its bones had moved furthest so far: { id, px, movers: [{ id, px }] }
    rings: { own: null, mirror: null }    // { ids, weights } once decided: the bones the ring goes round
  };
}

/** A movement starts at time `at` while `mark` is the mark in hand (or null): the mark to go on with, and whether the
 * bones' places noted for `mark` still stand (`keep`). The same movement pressed again while its mark lasts (the look
 * switched the area on and the click follows, or two clicks) goes on with that mark: the places noted at its first
 * press stay, a mark already decided keeps its rings and its time starts again from this press, and one not yet
 * decided goes on reading. Any other movement, or the same one once its mark is over, starts a new mark from the places
 * as they are now. (Before, every press noted the places afresh: a second press found the part standing at its end,
 * nothing moved from there in the next decideS, and the ring was taken away for the rest of the movement: at 1600x900
 * a second click 0.45 s after the first left "Turn right sole outward" with no ring in any frame.) */
export function restartMoveMark(mark, at, opts = {}) {
  const same = Boolean(mark) && mark.done !== true && typeof opts.actionId === 'string' && mark.actionId === opts.actionId
    && typeof opts.regionId === 'string' && mark.regionId === opts.regionId;
  if (!same) return { mark: newMoveMark(at, opts), keep: false };
  return { mark: mark.decided ? { ...mark, at } : mark, keep: true };
}

/** How strongly a mark shows `age` seconds after its press (1 full, 0 gone). */
export function markLevel(age, reduced = false, M = MOVE_MARK) {
  if (!(age >= 0)) return 0;
  if (age < M.showS) return 1;
  if (reduced) return age < M.showS + M.fadeS / 2 ? 1 : 0;
  return Math.max(0, 1 - (age - M.showS) / M.fadeS);
}

/** The ring's radius for a picture of w x h CSS px. */
export function markRadiusPx(w, h, M = MOVE_MARK) {
  const s = Math.min(w, h);
  return Math.min(M.radiusMaxPx, Math.max(M.radiusMinPx, Number.isFinite(s) ? s * M.radiusShare : M.radiusMinPx));
}

/** The bones a ring goes round, from one frame's shifts ([{ id, px }], any order): those that moved moverShare of the
 * furthest or more, at most maxMovers, the furthest first. */
export function markMovers(shifts, M = MOVE_MARK) {
  const list = (Array.isArray(shifts) ? shifts : []).filter(q => q && typeof q.id === 'string' && Number.isFinite(q.px) && q.px > 0).sort((a, b) => b.px - a.px);
  if (!list.length) return [];
  const least = list[0].px * M.moverShare;
  return list.filter(q => q.px >= least).slice(0, M.maxMovers).map(q => ({ id: q.id, px: q.px }));
}

/** How far a face shape's most-moved vertex counts as moved. The face moves skin, not bones: raised eyebrows, a
 * wrinkled nose and the lips move no bone at all, and before they were counted the scene found nothing to point at and
 * drew no ring for them. `px` is how far the vertex has gone on screen within the head (the head's own movement left
 * out, so a turn of the neck is read from the bones as before) and `change` how far its shape's strength is from
 * where it stood at the press (0 to 1). A shape that is on counts as minPx at least: pursed lips move the mirror
 * body's mouth 0.26 px on a 390x844 phone, less than the screen can show, and the ring is what tells where. */
export function faceShiftPx(px, change, M = MOVE_MARK) {
  const d = Number.isFinite(px) && px > 0 ? px : 0;
  return Number.isFinite(change) && Math.abs(change) >= M.faceOn ? Math.max(d, M.minPx) : d;
}

/** Where a ring is drawn (CSS px): the middle of its bones' places now (`points`, [[x, y]], weighted by how far each
 * had moved when the ring was decided), and a radius that takes them in: padPx past the furthest of them from the
 * middle, at least `least` and at most growMax times that. Null without a point. */
export function ringPlace(points, weights, least, M = MOVE_MARK) {
  let sx = 0, sy = 0, sw = 0;
  points.forEach((p, i) => { if (!p) return; const w = Number.isFinite(weights[i]) && weights[i] > 0 ? weights[i] : 1; sx += p[0] * w; sy += p[1] * w; sw += w; });
  if (!(sw > 0)) return null;
  const x = sx / sw, y = sy / sw;
  let far = 0;
  for (const p of points) if (p) far = Math.max(far, Math.hypot(p[0] - x, p[1] - y));
  return { x, y, r: Math.min(least * M.growMax, Math.max(least, far + M.padPx)) };
}

/** One frame of a mark at time `t` (seconds). seen.own / seen.mirror: what the scene measured on that body this frame,
 * { bestId, bestPx (the bone moved furthest on screen from where it stood at the press, and how far), movers (the
 * bones a ring would go round, markMovers), trackedPx (how far the ring's bones are now from their places at the press,
 * the furthest of them; NaN when the body has no ring) }, or null when nothing of that body could be measured. Returns
 * the next mark (a new object; the given one is not changed) with `level` (how strongly the rings show now) and
 * `done` (true once the mark is over). */
export function stepMoveMark(mark, t, seen = {}, M = MOVE_MARK) {
  const next = { ...mark, peak: { ...mark.peak }, rings: { ...mark.rings } };
  const age = t - mark.at, open = markOpen(mark, t, M);
  for (const who of MARK_BODIES) {
    const s = seen[who];
    if (open && s && Number.isFinite(s.bestPx) && typeof s.bestId === 'string' && s.bestPx > (next.peak[who] ? next.peak[who].px : 0)) {
      next.peak[who] = { id: s.bestId, px: s.bestPx, movers: Array.isArray(s.movers) && s.movers.length ? s.movers.map(q => ({ id: q.id, px: q.px })) : [{ id: s.bestId, px: s.bestPx }] };
      // (retakeS: a ring already taken is taken again from this farther travel; one that shows stays while the part
      // moves less than bigShare times smallPx, as below)
      if (next.decided) { const p = next.peak[who], top = next.rings[who] ? M.smallPx * M.bigShare : M.smallPx; next.rings[who] = p.px >= M.minPx && p.px < top ? { ids: p.movers.map(q => q.id), weights: p.movers.map(q => q.px) } : null; }
    }
    // a ring whose part turns out to move far is taken away: that movement shows by itself
    if (next.decided && next.rings[who] && s && Number.isFinite(s.trackedPx) && s.trackedPx > M.smallPx * M.bigShare) next.rings[who] = null;
  }
  if (!next.decided && age >= (mark.reduced ? M.reducedDecideS : M.decideS)) {
    next.decided = true;
    for (const who of MARK_BODIES) {
      const p = next.peak[who];
      next.rings[who] = p && p.px >= M.minPx && p.px < M.smallPx ? { ids: p.movers.map(q => q.id), weights: p.movers.map(q => q.px) } : null;
    }
  }
  next.level = next.decided ? markLevel(age, mark.reduced, M) : 0;
  next.done = next.decided && next.level <= 0;
  return next;
}

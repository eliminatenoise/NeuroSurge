/** NeuroSurge: the pace of your own limbs under the keys, the light of a limb at the end of its range, and limbs that
 * neither stay pushed after a movement from the brain nor pass through each other (22 November 2026, LIMBS2; a browser
 * hunt of Body update 64, findings H1, H2 and H3, and a check of the SEEMOVE rounds: a leg left 87 mm off its place).
 *
 * Pure maths, no DOM, no three.js: points are world metres [x, y, z], angles degrees. The app (ns-app stepLimbHold,
 * stepLimbPush) uses these. Display rules of this game's controls; nothing here is a measured movement, force or speed.
 */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);

/**
 * 25 November 2026 (FIX76; a hunt of Body update 74, finding 7; a limb must never be left stuck).
 * HOLD_DRAWN: the pose the hold's solve starts from has the knee AS IT IS DRAWN. A thigh lifted past where a
 * straight knee lets it go is drawn with its knee giving way (ns-body passiveKneeAngles) while the activity keeps the
 * knee angle it had: a drag of the thigh up to 110 degrees leaves the activity's knee at 6 degrees and the drawn knee at
 * 46. The solve started from the activity's angles, and its combined-range rule (a nearly straight knee lets the hip
 * flex to about 101 degrees only) put that start 15 to 19 cm from the foot on screen. From there every answer was a
 * jump: S's answer went across the keys' way and was refused on every frame, with the same start the frame after (the
 * foot moved 0.0 cm for as long as S was held; A and D likewise), and W's was taken as a 19 cm throw of the foot in a
 * tenth of a second. With the knee as drawn the start is the pose on screen: S folds the knee on from where it is drawn,
 * W lets the hip come down as the knee straightens, A and D swing the lifted leg. Only a knee the drawn pose bends
 * FURTHER is changed; an elbow has no such rule.
 *   start    { jointId: degrees }, the activity's angles the solve starts from
 *   bendId   the limb's bend joint (ns-grasp LIMB_CHAIN bend)
 *   passive  ns-body passiveKneeAngles (targets -> targets as drawn)
 * Returns the bend joint's angle to start from (start's own where nothing differs). Pure. */
export const HOLD_DRAWN = Object.freeze({ on: true });
export function holdBendAsDrawn(start, bendId, passive, o = HOLD_DRAWN) {
  const own = start && bendId ? start[bendId] : undefined;
  if (!o.on || typeof passive !== 'function' || !Number.isFinite(own)) return own;
  const drawn = passive(start)[bendId];
  return Number.isFinite(drawn) && Math.abs(drawn) > Math.abs(own) ? drawn : own;
}

/**
 * 25 November 2026 (FIX76, finding 7). BODY_SLIDE: the place a frame of the keys asks again when its answer was refused
 * for taking the hand deeper into the trunk's keep-out or the head's column (ns-app handKeepOut). The place the keys
 * ask for lies on their own line and may be clear of the body while the hand, a centimetre off that line, is at its
 * surface: the answer then carried the hand 5 to 8 mm in, was refused, and the next frame asked the same. Held W on the
 * right arm folded up beside the neck moved the hand 8 cm and then nothing, with the elbow at 128 degrees.
 *   from   the hand now; to: where the refused answer put it; out: `to` taken out to the surface (handKeepOut(to));
 *   way    the keys' own move this frame (all world m); cut: ns-app keyMoveCut.
 * Returns the place to ask for, `out` moved clearM further out along the way it was taken out, when what is left of the
 * move still goes the keys' way (cut > 0: at most keyFarDeg off it) and is more than minShare of it; else null: the
 * move went straight into the body and the hand stops there, as before. Pure. */
export const BODY_SLIDE = Object.freeze({ on: true, clearM: 0.003, minShare: 0.2 });
export function keyBodySlide(from, to, out, way, cut, o = BODY_SLIDE) {
  if (!o.on || !from || !to || !out || !way || typeof cut !== 'function') return null;
  const n = sub(out, to), nl = len(n), wl = len(way);
  if (!(nl > 1e-6) || !(wl > 1e-9)) return null;
  const T = [out[0] + n[0] / nl * o.clearM, out[1] + n[1] / nl * o.clearM, out[2] + n[2] / nl * o.clearM], m = sub(T, from);
  return len(m) > o.minShare * wl && cut(m, way) > 0 ? T : null;
}

/**
 * LIMB_PACE (the hunt, H1; section 185: the keys never whip a limb; A and D swing a limb about
 * the shoulder or hip with its bend unchanged). The keys move a limb's END (the hand, the ankle) at the keys' pace and
 * the cut of section 185 (ns-app LIMB_KEYS.view keyMost) kept only the end to it. Nothing kept the ELBOW or the KNEE:
 * with the elbow fully bent (after S) the hand lies close to the shoulder, near the line about which the shoulder's
 * forward raise turns the arm; there the two shoulder joints the keys' solve uses turn almost the same way (measured
 * offline on the game's body: their columns went from 58 to 11 degrees apart, the smaller singular value from 1.22 to
 * 0.14 mm a degree, against a damping of 0.81), and the damped step answered a 1 to 2 cm step of the hand with 12 to 24
 * degrees of upper arm a frame. A or D then threw the upper arm round the shoulder, back behind the trunk or up over the
 * head, in a third of a second (the elbow at 2 to 4 m/s, the hand at 0.6), and a short tap kept it swinging after the
 * key was up. Now, on a frame of the keys:
 *   bendMost   the elbow or knee point goes at most this many times the keys' own way this frame, as the end does
 *              (the same keyMost, 1.25): no part of the limb is faster than the keys move its end;
 *   rhoFar, creepMost   and where the elbow or knee goes more than rhoFar times as far as it would if the limb swung
 *              as one piece about the shoulder or hip to carry the end its own way this frame (the throw itself: the
 *              limb spins about its own shoulder-to-hand line, which carries the elbow round but not the hand), that
 *              frame is taken slowly, with the elbow or knee held to creepMost times the keys' way. Where this is the
 *              ONLY way the joints can bring the end along the keys' way (A or D on the folded arm), the limb curls
 *              slowly in that direction, as LIMBFREE lets an end curl away from the keys' line (keyLatFar), but it is
 *              never thrown;
 *   releaseStops  once the keys are released, the place the limb was heading for is set to where its end is: nothing
 *              chases the keys' lead (the place at most 2 cm in front of the end) after the key is up (a tap of 0.1 s
 *              used to keep the arm swinging for 0.9 s).
 * Before the change, measured offline on the game's body over 96 right-arm poses (0.75 s for each key, 13 018 frames
 * with movement): per frame the elbow went 6.0 mm at the median, 16.8 at the 90th percentile, 43.8 at the 99th and
 * 94.4 at most, for the keys' 10; the ratio of its move to the one-piece swing's ("rho") had a 99th percentile of
 * 4.1 under W, 5.5 under S, 3.0 under A, 11.6 under D, and 7 to
 * 25 in the hunt's throw. With these values, offline: S 2.5 s then D 0.6 s turns the upper arm 29 degrees (was 86, to
 * its back end), the elbow at most 12.5 mm a frame (was 108), the hand 31 mm (was 68); after a 0.1 s tap nothing moves;
 * over the same 384 runs of each key the elbow's 90th percentile is 12.5 mm a frame for every key and 58 runs moved the
 * end under 2 cm in 0.75 s (52 before); the project's trap grid (tests/limb-hold.test.mjs, two keys at least 3 mm in
 * 0.1 s from 132 poses) passes. creepMost 0.3 left two folded right-arm poses with W alone (A 2 to 3 mm, D 0 to 1).
 * Tried and dropped: a move whose elbow went more than 4 times as far as the hand WAITS (the folded arm then answered only
 * W: A and D waited, S was at the fold; the project's own test asks for two keys); the cut of the elbow's pace alone (the
 * throw became a 0.6 s sweep of the upper arm behind the trunk for 5 cm of hand); a cut of the out-of-plane part of the
 * elbow's move (the arm's two shoulder joints turn the forearm's plane under W and S too: half of all W and S frames would
 * have been slowed); a damping in proportion to the solve's largest column (it cannot bound a step that answers the 2 cm
 * lead without making the folded arm slow everywhere).
 */
/* 22 November 2026, second pass (a check of LIMBS2: the right arm, folded, still ended behind the trunk after S and D
 * and above the head after S, A and D, just more slowly; and under the creep a folded leg's A and D were about 5 times
 * slower):
 *   swing, foldShare   A or D ALONE on a FOLDED limb (the end nearer the root than foldShare of the limb's full reach)
 *              swings the limb as one piece JUDGED BY ITS UPPER SEGMENT (limbSwingMove): the elbow or knee point turns
 *              toward the body's right or left on its ball round the shoulder or hip, and the end is carried with it
 *              rigidly. A / D turned the shoulder-to-HAND line; with the hand at the shoulder the joints could
 *              only answer that by swinging the whole upper arm round (behind the trunk, over the head). The upper arm
 *              now goes out to the side (abduction, which is what A / D mean) and comes back the same
 *              way. Where that swing cannot be followed (the hanging folded arm brought across: the combined-range rule
 *              allows no crossing that low), the frame falls back to the turn of the shoulder-to-hand line, so A still
 *              brings the folded arm across the chest. A straight or part-bent limb is moved as before.
 *   leg        the legs' own values: a thigh swung out with the knee drawn up moves the knee about twice as far as the
 *              ankle, a sweep and not a throw (rho 2.0 to 2.15, where the arm's throw was 7 to 25), and the arm's values
 *              held a folded leg's A and D to about a fifth of the keys' pace (0.11 m/s for 0.6). A leg's knee may go
 *              bendMost 2.5 times the keys' way and no creep is applied to a leg. And a leg is not swung: its sideways
 *              lift ends at 45 degrees, and a swing judged by the thigh then went on by lowering the thigh, so A took a
 *              left leg drawn up out to the side and on down and back behind you (in the browser, 746 mm of ankle in
 *              2.5 s); the turn of the hip-to-ankle line stops at the lift's end, as before LIMBS2.
 */
export const LIMB_PACE = Object.freeze({ on: true, bendMost: 1.25, rhoFar: 2, creepMost: 0.5, releaseStops: true,
  swing: true, foldShare: 0.6, leg: Object.freeze({ bendMost: 2.5, rhoFar: null, creepMost: null, swing: false }) });

/**
 * LIMB_ACROSS (22 November 2026, round r31, LIMBS4; section 195's "Not done": across the chest, A still only curled
 * slowly as in the first pass; section 185: the keys never whip a limb). After S the right arm is folded, the hand by the
 * shoulder and the forearm out to its side. A (toward the body's other side) asked the joints' solve to turn the
 * shoulder-to-hand line; the cheapest answer was to raise the upper arm forward, which moves the elbow two to three
 * times as far as the hand, so the pace rule (LIMB_PACE creepMost) held the frame to a creep: in the browser on update 68
 * the hand went 0.4 to 0.5 mm a frame for the keys' 10 (2.5 s of A took it 42 mm toward the left; the elbow went 2.6
 * times as far), and the upper arm rose forward while the forearm still pointed out to the right. The movement that
 * brings a folded hand across is the upper arm's own turn about its length (turning it inward): the forearm swings
 * across in front of the body and the elbow stays where it is. Now:
 *   on        A (for the right arm; the side toward the body's other half) alone on a FOLDED limb (LIMB_PACE foldShare)
 *             first turns the upper arm about its length (the solve's `spin` joint, r_shoulder_rot), by the angle
 *             that moves the hand the keys' own step this frame (from the hand's move for one degree, measured on the
 *             drawn pose), as long as that move goes the keys' way (within offDeg) and the turn has range left; the
 *             frame's move is then tested as every key frame is (limbKeyFollow, the pace, the trunk and head keep-out,
 *             the other limbs' stop). The elbow does not move. Where it cannot (the turn's end, the chest), the frame
 *             falls back to the swing and the turn of the line, as before.
 *   back      D afterwards first turns the upper arm back the same way, to where A's turn began, and only then swings
 *             the folded arm out to the side as before (section 195): A then D comes back, not out with a turned arm.
 * The legs have no such joint (and their A and D are not slowed). on false: as before.
 *   open      (23 November 2026, round r32, LIMBS5; a check of update 69: the hand stopped at the chin, before the
 *             middle, and a longer A did not take it further: measured, the turn reached its end, -70 degrees, with the hand
 *             115 mm past the right shoulder (the body's middle is about 170) and 68 mm above it, and the frames after it
 *             found no move: the swing that should take over raised the upper arm, the elbow then went faster than the
 *             pace allows, or the hand into the face's keep-out) once the turn has no range left (or its move is more than
 *             offDeg off the keys' way), A goes on by OPENING the elbow, by the angle that moves the hand the keys' step,
 *             while that move goes the keys' way, at most openMostDeg from where the opening began: the forearm, turned
 *             inward, lies further across the chest and lower (measured on the game's body after S and the turn: 10
 *             degrees open, the hand 157 mm across and 52 mm above the shoulder; 30 degrees, 257 and 26; in the browser after
 *             1 s of A the hand lies over the chest at the other shoulder). openMostDeg 30 is the least that brings the
 *             hand within 30 mm of the shoulder's height (tried 35 first: 280 mm across, the hand at the other shoulder). The elbow point does not move (only the forearm turns at it). D first closes it back to where the
 *             opening began, then turns the upper arm back as before. 0 = no opening (update 69).
 *             (Tried and dropped, on the game's body offline: offDeg 60 -> 30, which the check suggested: the turn's first
 *             frames already climb 42 degrees, so A did not turn the upper arm at all; a cap on the rise during the turn
 *             (riseMostMm): it stopped the turn 82 mm outside the shoulder, and the opening there raised the hand
 *             further; the turn and the opening solved together to keep the hand level: the elbow was already at its
 *             end and the solve stalled at 4 mm a frame. The rise WHILE the forearm turns over (up to about 80 mm above
 *             the shoulder, the hand passing the chin) is the folded arm's own and is left.)
 */
export const LIMB_ACROSS = Object.freeze({ on: true, offDeg: 60, back: true, openMostDeg: 30 });

/** LIMB_ACROSS: the turn (degrees, signed) of the upper arm about its length that moves the end the keys' own way `way`
 * this frame (world m), from `perDeg` (world m: the end's move for +1 degree of the turn, measured), the turn now `rot`
 * and its range [lo, hi] (degrees); `stop` (optional): a value the turn does not go past (D turning back to where A's
 * turn began). 0 when the rule is off, the move would be more than offDeg off the way, or no range is left that way.
 * Pure. */
export function spinStepDeg(perDeg, way, { rot = 0, lo = -Infinity, hi = Infinity, stop = null } = {}, o = LIMB_ACROSS) {
  if (!o || o.on === false || !perDeg || !way) return 0;
  const wl = len(way), pl = len(perDeg);
  if (!(wl > 1e-9) || !(pl > 1e-9)) return 0;
  const c = (perDeg[0] * way[0] + perDeg[1] * way[1] + perDeg[2] * way[2]) / (wl * pl);
  if (Math.abs(c) < Math.cos((Number.isFinite(o.offDeg) ? o.offDeg : 60) * Math.PI / 180)) return 0;
  const sg = c > 0 ? 1 : -1;
  let to = rot + sg * (wl / pl);
  to = Math.min(hi, Math.max(lo, to));
  if (Number.isFinite(stop)) to = sg > 0 ? Math.min(to, Math.max(rot, stop)) : Math.max(to, Math.min(rot, stop));
  const d = to - rot;
  return Math.abs(d) > 1e-6 && Math.sign(d) === sg ? d : 0;
}

/**
 * LIMB_ACROSS: this frame's step of A (D: back) on a folded limb with a `spin` joint. q: the limb's angles now (degrees by
 * joint); chain: ns-grasp LIMB_CHAIN[limb]; across: A (toward the body's other half) rather than D; way: the keys' own move
 * of the end this frame (m, on the sphere about the root); wayLevel: the same step straight along the body's left or right
 * (m; the opening's way: with the hand already across, the sphere's way toward the left points back and down); endAt(q)
 * -> the end (m) for the limb's angles q; limits: by joint; spinRec / openRec: A's turn
 * and A's opening so far ({ from, last }, or null: none, or something else has moved that joint since). D undoes the
 * opening first, then the turn. Returns null (not this frame's way) or { id (the joint), d (degrees), from (where A's turn
 * or opening began), phase ('spin' | 'open'), back, way (the way this step was taken for) }; phase 'end' (id null, d 0):
 * A's own turn and opening are both at their end, so A moves the arm no further. Pure apart from endAt.
 */
export function acrossStep({ q, chain, across, way, wayLevel = null, endAt, limits, spinRec = null, openRec = null }, o = LIMB_ACROSS) {
  if (!o || o.on === false || !chain || !chain.spin || !way || typeof endAt !== 'function') return null;
  const id = chain.spin.joint, rot = q[id], bid = chain.bend, el = q[bid], sg = chain.bendSign || 1;
  if (!Number.isFinite(rot)) return null;
  const spinR = spinRec && Math.abs(spinRec.last - rot) < 0.05 ? spinRec : null;
  const canOpen = Number.isFinite(o.openMostDeg) && o.openMostDeg > 0 && Number.isFinite(el) && limits && limits[bid];
  const openR = canOpen && openRec && Math.abs(openRec.last - el) < 0.05 ? openRec : null;
  if (!across && !(o.back && (spinR || openR))) return null;
  const e0 = endAt(q);
  // (the end's move for +1 degree of joint j, probed the way the step will go: dir -1 probes 1 degree down and turns it
  // round; near a range's end a probe past it moves the end less than a degree's worth and the step came out 5 times
  // too long)
  const per = (j, v, dir = 1) => { const e1 = endAt({ ...q, [j]: v + dir }); return [(e1[0] - e0[0]) * dir, (e1[1] - e0[1]) * dir, (e1[2] - e0[2]) * dir]; };
  // D: the opening is closed back first, to where it began
  const wo = Array.isArray(wayLevel) ? wayLevel : way;
  if (!across && openR) {
    const lim = limits[bid], pe = per(bid, el, sg);
    let d = spinStepDeg(pe, wo, { rot: el, lo: lim[0], hi: lim[1], stop: openR.from }, o);
    // (25 November 2026: the opening's last bit, drawn at the elbow's end (the soft bend), moves the end nothing: it is
    // closed in one step so the opening's record ends and the turn back follows)
    if (!d && !(len(pe) > 1e-6) && Math.abs(openR.from - el) > 1e-3) d = openR.from - el;
    return d ? { id: bid, d, from: openR.from, phase: 'open', back: true, way: wo } : null;
  }
  const lim = limits[id];
  if (!lim) return null;
  const d = spinStepDeg(per(id, rot), way, { rot, lo: lim[0], hi: lim[1], stop: across ? null : spinR.from }, o);
  if (d) return { id, d, from: spinR ? spinR.from : rot, phase: 'spin', back: !across, way };
  if (!across || !canOpen) return null;
  // A at the turn's end: the elbow opens (only opening, at most openMostDeg from where it began)
  const from = openR ? openR.from : el, bl = limits[bid];
  const lo = sg > 0 ? Math.max(bl[0], from - o.openMostDeg) : el, hi = sg > 0 ? el : Math.min(bl[1], from + o.openMostDeg);
  let d2 = spinStepDeg(per(bid, el, -sg), wo, { rot: el, lo, hi }, o);
  // (25 November 2026: with the elbow right at its end the drawn elbow does not open over the first half degree (the
  // soft bend, ns-body softExtensionAngles, keeps it drawn at the end), so the probe saw half a degree's worth, the step
  // came out twice too long and the keys refused it: the arm then swung up toward the face. The step is shortened to the
  // keys' own length when it would carry the end further; the start posture's forearm turn put the keys' S right there.)
  if (d2) { const m = len(sub(endAt({ ...q, [bid]: el + d2 }), e0)), wl = len(wo); if (m > wl && wl > 0) d2 *= wl / m; }
  if (d2) return { id: bid, d: d2, from, phase: 'open', back: false, way: wo };
  // (A's own turn and opening both made and at their end: the arm lies across; A moves it no further this way, and no
  // other way either: the swing that would take over raised the upper arm and the hand to the face, 100 mm above the
  // shoulder, measured on the game's body)
  return spinR && openR ? { id: null, d: 0, from, phase: 'end', back: false, way: wo } : null;
}

/** LIMB_PACE: the values for a limb ('rightArm', 'rightLeg', 'leftLeg'): the legs' own (LIMB_PACE.leg) over the arm's.
 * Pure. */
export function paceFor(limb, o = LIMB_PACE) {
  return o && o.leg && (limb === 'rightLeg' || limb === 'leftLeg') ? { ...o, ...o.leg } : o;
}

/** LIMB_PACE rhoFar: how many times as far the bend point goes as a swing of the limb as one piece about its root would
 * take it for the end's own move (before / after: { root, bend, end }, world m; the end's move counted at least
 * floorM). 1 for such a swing; 0 when the bend point does not move. Pure. */
export function limbBendRho(before, after, floorM = 1e-4) {
  const bm = len(sub(after.bend, before.bend));
  if (!(bm > 0)) return 0;
  const er = len(sub(before.end, before.root)), br = len(sub(before.bend, before.root));
  if (!(er > 1e-6)) return Infinity;
  return bm / (Math.max(len(sub(after.end, before.end)), floorM) * br / er);
}

/** LIMB_PACE: the share (0..1] of a frame's joint change the keys keep so that the bend point goes at most bendMost x
 * the keys' way (wayM, m), and at most creepMost x the way where it goes more than rhoFar x the one-piece swing's
 * (limbBendRho, the end's move counted at least a twentieth of the way). before / after: { root, bend, end } (world m;
 * after: where the whole change would put them). 1 when the rule is off, there is no way, or nothing is over. Pure (the
 * caller measures again after the cut: the pose is not linear in the joints). */
export function limbPaceShare(before, after, wayM, o = LIMB_PACE) {
  if (!o || o.on === false || !(wayM > 1e-9) || !before || !after) return 1;
  const bm = len(sub(after.bend, before.bend));
  let most = Number.isFinite(o.bendMost) ? o.bendMost : Infinity;
  if (Number.isFinite(o.rhoFar) && Number.isFinite(o.creepMost) && limbBendRho(before, after, 0.05 * wayM) > o.rhoFar) most = Math.min(most, o.creepMost);
  return bm > most * wayM ? (most * wayM) / bm : 1;
}

/** LIMB_PACE foldShare: whether a limb is folded: its end nearer its root than foldShare of its full reach (the upper and
 * lower segments' lengths together). pts: { root, bend, end } (world m). Pure. */
export function limbFolded(pts, o = LIMB_PACE) {
  if (!pts || !o || !Number.isFinite(o.foldShare)) return false;
  const reach = len(sub(pts.bend, pts.root)) + len(sub(pts.end, pts.bend));
  return reach > 1e-6 && len(sub(pts.end, pts.root)) < o.foldShare * reach;
}

/** LIMB_PACE swing: where A (ax -1) or D (+1) take `place` (world m; the end, or the place the keys keep ahead of it) on a
 * folded limb: the limb turned as one piece about its root, about the axis that turns the upper segment (root -> bend)
 * toward bodyRight (unit, world) or away from it, by the angle that moves the end stepM (m), at most the angle that moves
 * the bend point bendMost x stepM, and no further than the upper segment pointing straight along the body's right or
 * left. pts: { root, bend, end } (world m) as the limb is drawn now. null when the rule is off or the upper segment
 * already points that way (nothing to swing). Pure; returns a new [x, y, z]. */
export function limbSwingMove(pts, place, bodyRight, ax, stepM, o = LIMB_PACE) {
  if (!o || o.on === false || o.swing === false || !pts || !place || !ax || !(stepM > 0)) return null;
  const b = sub(pts.bend, pts.root), bl = len(b);
  if (!(bl > 1e-6)) return null;
  const u = [b[0] / bl, b[1] / bl, b[2] / bl], d = bodyRight[0] * u[0] + bodyRight[1] * u[1] + bodyRight[2] * u[2];
  const t = [bodyRight[0] - d * u[0], bodyRight[1] - d * u[1], bodyRight[2] - d * u[2]], tl = len(t);
  if (!(tl > 1e-3)) return null;
  const sg = ax > 0 ? 1 : -1, th = [t[0] / tl, t[1] / tl, t[2] / tl];
  const n = [(u[1] * th[2] - u[2] * th[1]) * sg, (u[2] * th[0] - u[0] * th[2]) * sg, (u[0] * th[1] - u[1] * th[0]) * sg]; // (unit: u and th are)
  const e = sub(pts.end, pts.root), ne = len([n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]]);
  const left = Math.atan2(tl, sg * d); // (the angle still to go before the upper segment points along the right or left)
  const bend = Number.isFinite(o.bendMost) ? (o.bendMost * stepM) / bl : Infinity;
  const ang = Math.min(ne > 1e-6 ? stepM / ne : Infinity, bend, left);
  if (!(ang > 0) || !Number.isFinite(ang)) return null;
  const v = sub(place, pts.root), c = Math.cos(ang), sn = Math.sin(ang), k = (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) * (1 - c);
  const x = [n[1] * v[2] - n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1] - n[1] * v[0]];
  return [pts.root[0] + v[0] * c + x[0] * sn + n[0] * k, pts.root[1] + v[1] * c + x[1] * sn + n[1] * k, pts.root[2] + v[2] * c + x[2] * sn + n[2] * k];
}

/**
 * HOLD_LIGHT (the hunt, H2; no blinking or flicker, which is painful to look at; light may rise, hold and fade,
 * slowly). Holding D with the drawn-in right arm at the back end of its range, the
 * keys' solve could not settle: each frame it moved the shoulder's sideways joint back and forth by 0.01 to 0.3 degrees
 * (after the key was up, by 0.0001 to 0.004), every such change counted as a move (over 1e-6 degrees), and each lit the
 * area and action of its own direction: "lift the arm sideways", which lights the big shoulder muscle beside the eye, and
 * "bring it in", which lights muscles out of view, in turn, about 8 times a second, with the light beam to the brain
 * pulsing with them. Now, for the limb the view holds:
 *   minDeg   a frame whose largest joint change is under this is no move: nothing is set, nothing lights, and the hold
 *            stops solving the place it cannot reach (it ran on every frame until two answers were exactly equal);
 *   flipDeg  the light names a joint and direction only once that joint has gone at least this far that way since it
 *            last turned, and keeps naming it while it goes on that way: a joint trembling at the end of its range
 *            lights nothing new (the light it had fades as a pulse does), a real turn back lights after a degree.
 * on false: every change over 1e-6 degrees is a move and the joint that moved most lights, as before.
 */
export const HOLD_LIGHT = Object.freeze({ on: true, minDeg: 0.02, flipDeg: 1 });

/** HOLD_LIGHT: one frame of the held limb's light. prev: the last result or null ({ acc: { jointId: degrees gone the
 * same way since the joint last turned (signed) }, lit: the joint and direction last named, { id, sign } }); d: this
 * frame's change of each joint (degrees). Returns { acc, lit, move (whether the change is a move at all), light (the
 * joint and direction to light this frame, or null; true when the rule is off: the joint that moved most) }. Pure. */
export function holdLightStep(prev, d, o = HOLD_LIGHT) {
  let big = 0;
  for (const v of Object.values(d || {})) if (Number.isFinite(v)) big = Math.max(big, Math.abs(v));
  if (!o || o.on === false) return { acc: {}, lit: null, move: big > 1e-6, light: true };
  const acc0 = prev && prev.acc ? prev.acc : {}, lit0 = prev && prev.lit ? prev.lit : null;
  if (!(big >= o.minDeg)) return { acc: acc0, lit: lit0, move: false, light: null };
  const acc = { ...acc0 };
  for (const [id, v] of Object.entries(d)) {
    if (!Number.isFinite(v) || Math.abs(v) < o.minDeg) continue;
    const a = Number.isFinite(acc[id]) ? acc[id] : 0;
    acc[id] = a !== 0 && Math.sign(a) !== Math.sign(v) ? v : a + v; // (a turn starts a new run)
  }
  const ok = id => Number.isFinite(d[id]) && Math.abs(d[id]) >= o.minDeg && Math.sign(d[id]) === Math.sign(acc[id]) && Math.abs(acc[id]) >= o.flipDeg;
  let light = lit0 && ok(lit0.id) && Math.sign(acc[lit0.id]) === lit0.sign ? lit0 : null;
  if (!light) {
    let best = null;
    for (const id of Object.keys(acc)) if (ok(id) && (best === null || Math.abs(acc[id]) > Math.abs(acc[best]))) best = id;
    light = best === null ? null : { id: best, sign: Math.sign(acc[best]) };
  }
  return { acc, lit: light || lit0, move: true, light };
}

/**
 * LIMB_BLOCK (the hunt, H3; a limb that collides pushes the other aside instead of passing through it;
 * LIMB_PUSH in ns-app). A leg swung out with the keys went straight through the arm on its side:
 * the push takes at most 12 mm a frame and only the overlap's growth, a thigh near the knee swept 20 to 34 mm a frame,
 * an arm pushed only partly follows (one solve step a frame; the left hand stops at its full reach and was counted as
 * pushed whether it moved or not), and an overlap once there was never pushed again. Now the push is backed by a stop:
 *   deepM   when the overlap of the chosen limb with another limb, measured each frame, has grown more than this past
 *           what it was when they first touched (the other limb did not give way as fast as the chosen one came, or
 *           could not give way at all), the pair BLOCKS: from then on a move of the chosen limb that would take it
 *           deeper into that limb waits (as a limb waits at the body or at a fully bent joint), whatever moves it (the
 *           keys or the look, with your trunk at rest), until the two no longer touch. A move along it or away is
 *           taken as before, and so is one that stays within deepM of where they first touched;
 *   tolM    "deeper": the overlap after the move more than this past the overlap now.
 * The push itself is unchanged: a limb that can give way is still pushed; the stop only takes over where it cannot.
 * Not during a trunk movement (a first version refused the view's hold there: with the right arm chosen, "Bend trunk
 * forward" carried it onto the thigh, the hold could not keep the hand in its place, and the arm was left 260 mm off it
 * when the trunk came back): a movement from the brain carries the limbs together and back by itself (PUSH_BACK).
 * A display rule on rods (each limb two rods with a thickness), not the drawn surfaces.
 * 22 November 2026, round r30 (LIMBS3; a check of update 67, finding 3: the stop depended on the frame's length. The keys'
 * step and the knee's pace grow with the frame's time, so one long frame (a busy machine, 15 to 22 frames a second) took
 * the knee 147 mm in one frame; the first touch was found after the move, and the stop then held whatever overlap that
 * frame had left: both legs ended 81 and 94 mm into the arms).
 *   ahead   a move of the chosen limb (the keys or the look, with your trunk at rest) is first tested against each other
 *           limb it is not yet blocked by: where it would sink in deeper than the overlap now and deeper than deepM past
 *           where they first touched (slackM when they do not touch yet), only the share of the move that stays within
 *           that is taken (aheadShare; none: the move waits this frame). So however long a frame is, a limb comes in no
 *           deeper than the stop allows, and the push and the stop go on from there as on short frames. A move along or
 *           away is not changed. Tried and dropped: refusing the whole move (on long frames a leg then stopped up to a
 *           step short of the arm and never touched it); capping the frame time the keys' step uses at 1/30 s (the limbs
 *           slow down on a busy machine, and a long frame still sank the knee up to 50 mm).
 *           The limb that blocks is tested the same way (blockAllowM): a move deeper into it that waited as a whole
 *           before (blockRefuses) now has the share taken that stays within the stop; a move that did not wait is
 *           taken whole, as before. The wait as a whole could hold a limb for good: on
 *           long frames (a phone, 10 to 20 frames a second) the swing of a lifted, drawn-in leg toward the arm on its
 *           side is 20 to 75 mm a frame at the knee, the stop left 2 to 6 mm of room, so every frame's move waited; the
 *           push only acts on a frame the chosen limb moved, so the arm, which can give way, was never pushed again,
 *           the two never came apart and the block never let go (measured on a phone-sized page: the leg's end moved
 *           2 cm in 3 s of the held key in 4 of 6 fresh pages, and 49 cm in the other 2, where the arm lay clear).
 *           Once the two lie as deep as the stop allows, a move deeper still waits; a move along it or away is free.
 *   press   that wait could still hold a limb for good against a limb that CAN give way: the push acts only on a
 *           frame the chosen limb moved, and at the stop it does not move. (Measured, a wide page: the right leg
 *           lifted with the look lay 12 to 14 mm into the right arm, at the stop; the right swing key held 3 s moved
 *           its end 0 cm on 5 fresh pages of 5, a second hold 0 cm, and the arm was never pushed. The left leg in the
 *           mirrored place went on, mostly: the left arm is pushed as a hand's move that always counts as given way
 *           and had cleared it during the lift; on 1 page of 2 of a browser check it stuck as well, 0.9 cm. On a phone
 *           the right leg lifted and drawn in moved 2 to 3 cm in 2 s of its swing arrow on 2 checks of 3.) Now a held
 *           key's move that waits or is cut short at the limb that blocks pushes that limb on by itself (pressStepM):
 *           by as much as the whole move asked would go past the stop, at most the push's step a frame, and only where
 *           the limb gives way along the push, as for any push, and where that takes it out of the chosen limb's way
 *           (clearShare below). So a limb that can give way is pushed on at the key's own pace, the chosen limb
 *           follows it, and one that cannot is not moved: the stop holds there as before (measured: the right leg on
 *           D 46.7 to 47.0 cm in 3 s on 5 pages of 5, the arm pushed 18 to 19 cm aside). Of the moves the hold makes
 *           only the keys press (the touch arrows are keys): a look that carries the limb's end stays where you leave
 *           it and would press on after you let go. Nothing is pressed where the move asks nothing deeper (a key held
 *           at a range end, a move along the limb or away). The same wait held the tutorial's left leg on a
 *           phone-sized page: drawn in at a slow pace, it came 11 to 17 mm into the left arm without pushing it (a push
 *           by the move acts only on a frame the chosen limb's point of contact comes in by more than approachM, ns-app
 *           LIMB_PUSH), and then the held left swing arrow moved its end 0 to 7 mm in 7 s, at 40 to 50 frames a second
 *           on every try, at 20 to 30 now and then. The press frees it too: the arrow's move asks past the stop, and
 *           the arm is pushed at the arrow's pace. (A first rule for that case pushed the limb that blocks at a fixed
 *           80 mm a second whenever a key move was cut short while a pair blocked the chosen limb, also where another
 *           limb cut the move, and with no test that the push takes it out of the way. It is replaced by the press,
 *           so one push acts on such a contact in a frame.)
 *   clearShare  a press (or a push of what lies past the stop, below) of a limb that gives way through its joints (a
 *           leg, the right arm) is made only where it takes that limb out of the chosen limb's way: the place it gives
 *           the limb must lie at least this share of the push less deep (pushClears). A push near the limb's root
 *           swings its end, which counts as giving way, and leaves the two as deep as they were: a left leg swung at
 *           rest into the right leg, where the thighs meet by the hips, swept the right leg 58 cm to the end of its
 *           range while the left leg stayed, and the two ended 17 mm deep, past the stop. Where it is not made, the
 *           push of the overlap's growth acts as before. The left arm is pushed as its hand's move, as before: the
 *           hand goes where it is pushed, and the arm follows it in the next step (tried: the same test on the arm's
 *           two rods with the hand moved held the left leg, lifted and swung outward into the stretched left arm, at
 *           the stop on 2 fresh pages of 8, where pushing the hand does free it).
 *   handNoWay  so the left arm's press (or push of what lies past the stop) is read from what followed it instead
 *           (handNoWayCount): the two limbs' overlap fell, or (a press) the chosen limb went on, by at least clearShare
 *           of that push. After this many in a row that did neither, none is made, and only the overlap's growth is
 *           pushed, as before the press, until one of those happens, or the press and the push of what lies past the
 *           stop end for that pair (the key let go, a move that fits), or the two part. Without it a contact near the
 *           shoulder, where pushing the hand hardly moves the arm's face, could swing the hand on by up to 30 mm a
 *           frame (the push's step through its lever) for as long as the key is held while the chosen limb stays put;
 *           with it the hand goes on for this many pushes at most, 12 cm, before the chosen limb waits at the stop as
 *           it did before the press. Where pushing the hand frees the chosen limb, it goes on as before.
 *   pastStop the look lifts the chosen limb by its first joint (a look up or down with no key held), past the hold
 *           and its test of a move: the joint is given its place and goes there at its own pace, so only the push stands
 *           between it and a limb beside it. The push takes the overlap's growth, at most maxStepM a frame, and what one
 *           frame's growth leaves past that stays (it is remembered as overlap that is there); on a long frame the
 *           joint's move is more than one push takes, and once the thigh rises past the hand the overlap stops growing
 *           and the push stops with it. (Measured, a phone's page with touch, 390x844 at three pixels to a point: a drag
 *           that lifted the right leg left it 10 to 32 mm inside the right arm on 6 fresh pages, past the stop (11 mm)
 *           on 4 of them.) Now, on a frame the chosen limb moved, what lies past the stop (deepM past where the two
 *           first touched) is pushed away too, grown this frame or not, at most maxStepM a frame, only where the other
 *           limb gives way along the push and where that takes it out of the way (pastStopStepM, clearShare). So the
 *           arm is pushed aside while the thigh rises and the lift goes as far as the look asks, as before (measured:
 *           10 to 12 mm in the arm on 6 pages of 6, the hip at 106 degrees). A limb that cannot give way is not moved;
 *           nothing is pushed on a frame the chosen limb did not move, so nothing moves once the look is still and the
 *           joint has come to its place. Also during a movement of the chosen limb from the brain: such a push is kept
 *           on the pushed limb's way back (PUSH_BACK byMove) and goes back with the movement's return, and that way back
 *           takes the limb no deeper than the least it lay in the chosen limb since (moveClear), so no deeper than the
 *           stop. (Left out during such a movement at first: with the right leg chosen, "Lift right thigh" and the look
 *           turned up during it, the right arm came to rest 10 to 15 mm in the leg held up by the look, more than 13 mm
 *           on 5 runs of 9 of the push-back check, against 10 to 12 mm after the look alone, and the check failed once.
 *           Now 10 to 12.5 mm on 6 runs, the arm's end as the page rounds it to the millimetre.) Not of a limb on its
 *           way back from such a push once the movement is over: a push at rest ends that way back (restPushEnds), and
 *           a look turned down after "Lift right thigh" with the look up left the right arm 6.4 degrees off its places
 *           on 1 run of 2 of the push-back check; nor of the right arm while its own way back from a trunk movement
 *           runs (rightBack), which would undo it. While the look aims the chosen limb (AIM_BACK pushes) such a push
 *           is made too, also on a limb with a way back: it is kept on that way back, marked with the aimed limb, and
 *           goes back once that limb goes home, as a push during a movement does. (The look's lift is such an aim: the
 *           first push of the arm gives it a way back, so without this the push of what lies past the stop would have
 *           acted only once in a lift.) Where the look lifts the leg in steps a frame apart (the up arrow key turns the
 *           look 3 degrees at a press, LOOK_KEY in ns-controls, and the joint aim turns the hip about 18 degrees for it
 *           in that frame), the last step can leave more past the stop than one push takes, and the leg then stands
 *           still (measured on a wide page: the right leg 23.5 mm in the right arm after six presses, and 91 mm after
 *           the second press, where a drag of the view leaves 12.4 mm): see pastStopAfterS.
 *   pastStopRestS, pastStopAfterS: while the look aims the chosen limb (AIM_BACK pushes), the push of what lies past
 *           the stop also acts on a frame the chosen limb stands still, once it has stood still pastStopRestS (s), until
 *           it has stood still pastStopAfterS (pastStopStillS, pastStopAfter), so the step a key press of the look makes
 *           in one frame is pushed out as a slow lift's would be. It is the same push: only what lies past the stop, at
 *           most maxStepM a frame, only where the other limb gives way along the push and that takes it out of the way,
 *           kept on that limb's way back and gone back with the aim. Nothing is pushed once that time is over, nor where
 *           the look does not aim the chosen limb, so no push is made later than pastStopAfterS after the chosen limb
 *           last moved (a pushed limb's way back home runs as before). The wait of pastStopRestS keeps it out of a lift
 *           whose steps come less than pastStopRestS apart: a drag of the view in steps a frame or two apart, pushed on
 *           its still frames too, carried the right arm up with the thigh until the arm could give way no more, folded
 *           75 to 91 degrees at the elbow, and the leg ended 88 to 92 mm inside it on 5 pages of 5 at 1600x900, where it
 *           ends 12.4 mm in without this push. A lift with pauses of pastStopRestS or more is pushed on those pauses:
 *           a slow or staged drag, or the look that follows the pointer moved slowly or in stages. There the right arm
 *           is carried up with the thigh to the end of its range (elbow 141 to 145 degrees), the leg ends 11 to 21 mm
 *           in it, and once the leg swings away the arm goes back home over about 0.6 s. (Measured with the wait, at
 *           1600x900 and 1280x720: after six presses of the up arrow the right leg lies 9.6 to 10.5 mm in the right arm
 *           on 13 fresh pages, where it lay 23.5; the arm stops about 0.15 s after the last key, 0.34 to 0.39 s with
 *           frames up to 300 ms; the hip still comes to 110 degrees, and both go back once another limb is chosen. A
 *           drag in steps a frame or two apart leaves 9.9 to 10.4 mm, the elbow as before.)
 * ahead false: only the block below, after the first touch, as before (a move deeper into the limb that blocks waits
 * as a whole, blockRefuses), no press and no push of what lies past the stop.
 */
export const LIMB_BLOCK = Object.freeze({ on: true, deepM: 0.008, tolM: 0.001, ahead: true, aheadSteps: 5, press: true, pastStop: true,
  clearShare: 0.3, handNoWay: 4, pastStopRestS: 0.1, pastStopAfterS: 0.6 });

/** LIMB_BLOCK ahead: the overlap (m) a move of the chosen limb may reach with another limb it is not blocked by: the
 * overlap now (penNow) or deepM past where they first touched (firstM: slackM when they do not touch yet), whichever is
 * more. Pure. */
export function aheadAllowM(penNow, firstM, o = LIMB_BLOCK) {
  return Math.max(Number.isFinite(penNow) ? penNow : -Infinity, (Number.isFinite(firstM) ? firstM : 0) + o.deepM);
}

/** LIMB_BLOCK ahead: the share (0..1) of a move to take. overAt(s): how far (m) the move's share s goes past what it may
 * reach (> 0: too deep; aheadAllowM against each limb, the worst); overAt(1) is asked first. 1 when the whole move is
 * within (tolM), else the largest share found within by aheadSteps halvings (0: none). Pure (overAt is the caller's). */
export function aheadShare(overAt, o = LIMB_BLOCK) {
  if (!o || o.on === false || o.ahead === false || typeof overAt !== 'function') return 1;
  if (!(overAt(1) > o.tolM)) return 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < (o.aheadSteps || 5); i++) { const m = (lo + hi) / 2; if (overAt(m) > o.tolM) hi = m; else lo = m; }
  return lo;
}

/** The deepest overlap (m) of two limbs' rods (each { root, bend, tip, r: [upper, lower] }, world m): the largest sum
 * of two rods' thicknesses less their distance, over the four pairs of rods (negative: apart by that much). nearest:
 * the rods' nearest points (ns-app rodsNearest). Pure. */
export function limbsOverlapM(A, B, nearest) {
  if (!A || !B || typeof nearest !== 'function') return -Infinity;
  const ra = [[A.root, A.bend, A.r[0]], [A.bend, A.tip, A.r[1]]], rb = [[B.root, B.bend, B.r[0]], [B.bend, B.tip, B.r[1]]];
  let best = -Infinity;
  for (const a of ra) for (const b of rb) { const q = nearest(a[0], a[1], b[0], b[1]); best = Math.max(best, a[2] + b[2] - q.d); }
  return best;
}

/**
 * LIMB_BLOCK leftArm (22 November 2026, round r31, LIMBS4; a limb that collides pushes the other aside instead of
 * passing through it; the checks of LIMBS2 and LIMBS3 found that nothing stopped the left arm as you moved it). The
 * left arm is the game arm: its own rig puts the hand at the place the view asks of it in the
 * simulation's step, so the stop cannot be tested on a pose the joints' solve found, as for the other limbs; it is
 * tested on the PLACE before the step. Measured in the browser on update 68 (left leg S 1.2 s, then the left arm chosen
 * and D 1 s): the left forearm went 122 mm deep into the folded left thigh, which cannot give way; with the right leg
 * folded, 105 mm into the right thigh.
 *   on      the left hand's place asked of the step, when the keys or the look move it with your trunk at rest, is cut
 *           as the other limbs' moves are (LIMB_BLOCK ahead, aheadShare: only the share of the move from where the hand
 *           is that sinks into no other limb deeper than the overlap now and deepM past where they first touched), and
 *           a move deeper into a limb that blocks it (LIMB_BLOCK deepM, the push could not move it) waits. The arm at a
 *           trial place is the two-rod arm with the elbow kept on its side (leftArmRodsAt below): the rig's own elbow
 *           swings toward its side at most FREE_HAND.swivelDegPerS, a few degrees a frame, so one frame's trial is
 *           within millimetres of the pose the step then draws.
 * on false: the left arm is not stopped, as before (it still pushes the others).
 */
export const LEFT_ARM_BLOCK = Object.freeze({ on: true });

/** LEFT_ARM_BLOCK: the bend point of a two-rod limb whose end is moved to `at` (world m), its root fixed, the two rods'
 * lengths kept (root -> bend, bend -> end as they are now) and the bend on the side of the root -> end line it is on now
 * (the nearest point of the circle it can lie on). pts: { root, bend, end } now. A place beyond the reach is taken at
 * the reach on the same line (the limb straight), one nearer than the fold at the fold. Pure; returns a new [x, y, z]. */
export function twoRodBendAt(pts, at) {
  const r = pts.root, l1 = len(sub(pts.bend, r)), l2 = len(sub(pts.end, pts.bend));
  const v = sub(at, r), dRaw = len(v);
  if (!(dRaw > 1e-9) || !(l1 > 1e-9)) return pts.bend.slice();
  const u = [v[0] / dRaw, v[1] / dRaw, v[2] / dRaw];
  const d = Math.min(l1 + l2 - 1e-9, Math.max(Math.abs(l1 - l2) + 1e-9, dRaw));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // (the side: the bend's offset now across the new line; the old line's if that is too small)
  const b = sub(pts.bend, r), bu = b[0] * u[0] + b[1] * u[1] + b[2] * u[2];
  let w = [b[0] - bu * u[0], b[1] - bu * u[1], b[2] - bu * u[2]], wl = len(w);
  if (!(wl > 1e-6)) {
    const e = sub(pts.end, r), el = len(e) || 1, eu = [e[0] / el, e[1] / el, e[2] / el], k = b[0] * eu[0] + b[1] * eu[1] + b[2] * eu[2];
    const w2 = [b[0] - k * eu[0], b[1] - k * eu[1], b[2] - k * eu[2]], wu = w2[0] * u[0] + w2[1] * u[1] + w2[2] * u[2];
    w = [w2[0] - wu * u[0], w2[1] - wu * u[1], w2[2] - wu * u[2]]; wl = len(w);
  }
  if (!(wl > 1e-6)) return [r[0] + u[0] * l1, r[1] + u[1] * l1, r[2] + u[2] * l1];
  return [r[0] + u[0] * a + w[0] / wl * hh, r[1] + u[1] * a + w[1] / wl * hh, r[2] + u[2] * a + w[2] / wl * hh];
}

/** LEFT_ARM_BLOCK: the share (0..1) of the left hand's move from `from` toward `to` (world m) to take, and the place:
 * { share, at }. overAt(p): how far (m) the arm with its hand at p goes past what it may reach (> 0: too deep; the
 * caller's aheadAllowM against each limb, the worst); refuses(p): true when the move to p goes deeper into a limb that
 * blocks the arm (LIMB_BLOCK; optional). A move that refuses waits ({ share 0, at: from }); otherwise aheadShare. Pure
 * (the callbacks are the caller's). */
export function leftArmMoveCut(from, to, overAt, refuses = null, o = LIMB_BLOCK) {
  if (!from || !to) return { share: 1, at: to };
  const at = s => (s === 1 ? to : [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s, from[2] + (to[2] - from[2]) * s]);
  if (typeof refuses === 'function' && refuses(to)) return { share: 0, at: from.slice() };
  const share = typeof overAt === 'function' && o && o.ahead !== false ? aheadShare(s => overAt(at(s)), o) : 1;
  return { share, at: share === 1 ? to : at(share) };
}

/** LIMB_BLOCK: whether a pair blocks, from its overlap now (pen) and when they first touched (pen0), both m. Pure. */
export function pushBlocks(pen, pen0, o = LIMB_BLOCK) {
  return Boolean(o && o.on !== false && Number.isFinite(pen) && Number.isFinite(pen0) && pen > pen0 + o.deepM);
}

/** LIMB_BLOCK: whether a blocked chosen limb's move waits: its overlap with the other limb would go from penNow to
 * penNew (m), deeper than now and deeper than `allowM` (the overlap when they first touched plus deepM: down to that a
 * limb that was drawn back out may come in again). Pure. */
export function blockRefuses(penNow, penNew, o = LIMB_BLOCK, allowM = -Infinity) {
  const floor = Math.max(Number.isFinite(penNow) ? penNow : -Infinity, Number.isFinite(allowM) ? allowM : -Infinity);
  return Boolean(o && o.on !== false && Number.isFinite(penNew) && penNew > floor + o.tolM);
}

/** LIMB_BLOCK ahead: the overlap (m) a move of the chosen limb may reach with the limb that blocks it, for aheadShare
 * (which takes a move that ends up to tolM past this): deepM past where they first touched (pen0), as before the block;
 * or, when the two lie deeper than that already (the other limb came in, or has not given way yet),
 *   whole true   (the whole move, the share 1) the overlap now: the move is taken where it ends no more than tolM deeper
 *                than the two lie, exactly the moves that did not wait before (blockRefuses);
 *   whole false  (a share of a move that does not fit whole) the overlap now less tolM: the share ends no deeper than
 *                the two lie. Unlike aheadAllowM, a share does not raise what may be reached by tolM a frame: there is
 *                such a share of every move, and against a limb that cannot give way the chosen limb would go through
 *                it at tolM a frame. (keepShare of tolM is left, a micrometre, against rounding.)
 * Pure. */
export function blockAllowM(penNow, pen0, whole = false, o = LIMB_BLOCK) {
  const keepShare = 0.001, pen = Number.isFinite(penNow) ? penNow : -Infinity;
  return Math.max(whole ? pen : pen - o.tolM * (1 - keepShare), (Number.isFinite(pen0) ? pen0 : 0) + o.deepM);
}

/** LIMB_BLOCK ahead: the share (0..1) of a move of a limb that is blocked, as aheadShare finds it; and where that finds
 * none (the room left under the stop is less than the smallest share it tries, 1/32 of the move: 2 mm of room, a 75 mm
 * step on a long frame), the same search once more within that smallest share. So while there is room under the stop a
 * blocked limb has a move on every frame, however long the frame, and the limb it leans on is pushed on. 0: no room.
 * overAt(1) is the whole move (blockAllowM whole), any other share a share. Pure (overAt is the caller's). */
export function blockedShare(overAt, o = LIMB_BLOCK) {
  const share = aheadShare(overAt, o);
  if (share > 0 || typeof overAt !== 'function') return share;
  const least = 1 / 2 ** (o.aheadSteps || 5);
  return aheadShare(s => overAt(s * least), o) * least;
}

/** LIMB_BLOCK press: how far (m) the limb that blocks the chosen limb is pushed on a frame a held key's move into it
 * waited or was cut short. pastM: how far past what the stop allows (blockAllowM, the whole move) the whole move asked
 * this frame would take the two. 0 when the move goes no more than tolM past it (it is taken whole and the push acts
 * as before; a key held at a range end, a move along the limb or away ask nothing deeper); else that distance, at most
 * maxStepM a frame (the push's own cap). The caller moves the limb only where it gives way along the push. Pure. */
export function pressStepM(pastM, maxStepM, o = LIMB_BLOCK) {
  if (!o || o.on === false || o.ahead === false || o.press === false) return 0;
  if (!(Number.isFinite(pastM) && pastM > o.tolM)) return 0;
  return Number.isFinite(maxStepM) && maxStepM > 0 ? Math.min(pastM, maxStepM) : pastM;
}

/** LIMB_BLOCK pastStop: how far (m) the push moves another limb, on a frame the chosen limb moved, for the part of
 * their overlap that lies past the stop. penM: the overlap now; firstM: the overlap when they first touched (the stop:
 * deepM past that). 0 when it lies no more than tolM past the stop; else that distance, at most maxStepM a frame (the
 * push's own cap). The caller moves the limb only where it gives way along the push. Pure. */
export function pastStopStepM(penM, firstM, maxStepM, o = LIMB_BLOCK) {
  if (!o || o.on === false || o.ahead === false || o.pastStop === false) return 0;
  if (!Number.isFinite(penM) || !Number.isFinite(firstM)) return 0;
  const past = penM - (firstM + o.deepM);
  if (!(past > o.tolM)) return 0;
  return Number.isFinite(maxStepM) && maxStepM > 0 ? Math.min(past, maxStepM) : past;
}

/** LIMB_BLOCK pastStopRestS, pastStopAfterS: how long (s) the chosen limb has stood still at the end of this frame.
 * stillS: before this frame (Infinity: no move yet); moved: it moved this frame (0); dt: this frame (s). Pure. */
export function pastStopStillS(stillS, moved, dt) {
  if (moved) return 0;
  return (Number.isFinite(stillS) && stillS >= 0 ? stillS : Infinity) + (Number.isFinite(dt) && dt > 0 ? dt : 0);
}

/** LIMB_BLOCK pastStopRestS, pastStopAfterS: whether the push of what lies past the stop acts on this frame, on which the
 * chosen limb stands still, while the look aims it: it has stood still at least pastStopRestS and at most
 * pastStopAfterS (stillS, pastStopStillS). false when off. Pure. */
export function pastStopAfter(stillS, o = LIMB_BLOCK) {
  if (!o || o.on === false || o.ahead === false || o.pastStop === false || !(o.pastStopAfterS > 0)) return false;
  const rest = Number.isFinite(o.pastStopRestS) && o.pastStopRestS > 0 ? o.pastStopRestS : 0;
  return Number.isFinite(stillS) && stillS > 0 && stillS >= rest && stillS <= o.pastStopAfterS;
}

/** LIMB_BLOCK clearShare: whether a push of `stepM` (m) made for the press or for what lies past the stop takes the
 * other limb out of the chosen limb's way: the place it gives the other limb lies at least clearShare of the step less
 * deep in the chosen limb than now (penNow, penAfter: the two limbs' overlaps, m). A push near the other limb's root
 * swings that limb's end, which counts as giving way, and leaves the two as deep as they were: pressed again every
 * frame of the key, it swept the other limb to the end of its range while the chosen limb stayed. Pure. */
export function pushClears(penNow, penAfter, stepM, o = LIMB_BLOCK) {
  if (!o || !Number.isFinite(o.clearShare)) return true;
  if (!Number.isFinite(penNow) || !Number.isFinite(penAfter) || !Number.isFinite(stepM)) return false;
  return penAfter <= penNow - o.clearShare * stepM;
}

/** LIMB_BLOCK handNoWay: for the left arm, pushed as its hand's move, whether its last press (or push of what lies past
 * the stop) made way, read from what followed it: the two limbs' overlap fell, or the chosen limb went on, by at least
 * clearShare of that push. prev: { penM: the overlap when it was made, stepM: the push, n: such pushes in a row that made
 * no way before it } or null (none yet); penNowM: the overlap now; goneM: how far the chosen limb's end went since (m;
 * 0 for a push of what lies past the stop, made while the chosen limb moves by itself). Returns the pushes in a row
 * that made no way, this one included (0: it made way); at handNoWay no more are made. Pure. */
export function handNoWayCount(prev, penNowM, goneM, o = LIMB_BLOCK) {
  if (!prev || !Number.isFinite(prev.penM) || !Number.isFinite(prev.stepM)) return 0;
  const way = (Number.isFinite(penNowM) ? prev.penM - penNowM : 0) + (Number.isFinite(goneM) ? goneM : 0);
  return way >= (Number.isFinite(o.clearShare) ? o.clearShare : 0) * prev.stepM ? 0 : (Number.isFinite(prev.n) ? prev.n : 0) + 1;
}

/** LIMB_BLOCK handNoWay: whether the left hand's count of pushes that made no way, kept for the pair wayKey ('mover>other'),
 * ends on a frame the chosen limb did not move (moved false). Then the press is the only push that could be asked, and the
 * count ends unless a press is asked of that same pair (pressKey; null: none, as when the key is let go or its move fits
 * whole). On a frame the chosen limb moved, the push reads each pair itself (false here). The count also ended only
 * there before, so a key let go while the chosen limb stood still left it standing, and the next press of the key into
 * the same contact was refused at once. Pure. */
export function handWayEnds(wayKey, moved, pressKey) {
  if (moved || !wayKey) return false;
  return wayKey !== pressKey;
}

/**
 * PUSH_BACK (a check of the SEEMOVE rounds, cases K4 and K3 of its break scenario: with the right arm chosen, "Bend trunk
 * forward" carried the arm onto the right thigh, the arm pushed the leg, and the leg stayed 87 mm off its place after the
 * trunk had come back; no movement is permanent). A limb pushed while your trunk (or the neck's
 * bow, which moves the shoulders) is not at rest is pushed by a movement that returns by itself, so it returns with it:
 * its angles go back from where the push left them to where they were before the first push of that movement, in step
 * with the trunk's way back (pushBackStep below, the same rule as the right arm let go during a movement), and are
 * exactly those once the trunk is at rest. A push at rest (the chosen limb moved by you into another) stayed: a
 * limb you pushed came back only when you took hold of it and moved it there yourself (since 9 December 2026 it goes
 * back once the limb that pushed it is out of its way, keyBack below). A pushed limb you
 * choose before the trunk is back is yours: it stays where it is.
 * on false: every push stays, as before.
 * Second pass (a check of LIMBS2: P1, "Bend right knee" and then the trunk left the knee bent for good; P2, a knee
 * movement switched on during the trunk's return did not happen; and SEEMOVE round 7 changed ns-app holdArmBack's form,
 * so the call threw inside the frame once both were merged). The way back is this module's own step (pushBackStep), on
 * the joints' PLACES (the activity's bodyGoal: where each joint returns after a movement, never where a movement has it
 * now); the record is kept until every joint is home. Near rest and after it, what is left goes at most restDegS. The
 * app sets these places as places only (the activity's 'limbPlace', from SEEMOVE round 8), so a movement of the joint
 * under way goes on and returns to the new place; `moving` (leave such a joint alone) is for a caller that can only
 * set a joint's place and position at once. The push itself leaves a joint in a movement alone (ns-app stepLimbPush).
 * 22 November 2026, round r30 (LIMBS3; a check of update 67, finding 1: with the right arm chosen, "Bend trunk forward"
 * pushed the right leg, and the right leg chosen during the movement, Digit3 at 0.3 or 0.6 s, stayed 86 mm off its place
 * for good, 90 mm with a side bend; no movement is permanent). The record was dropped as soon as the
 * pushed limb became the chosen one (the rule above that such a limb is yours). Choosing a limb is not moving it:
 *   chosenKept  the record of a limb you choose is kept, and its way back goes on with the trunk's return. What you then
 *               do to that limb yourself (the keys, the look carrying it, a drag) is yours: a joint whose place changed
 *               that way has the change carried into the place it goes back to (pushBackStep `own`), so the push is
 *               undone and your own move is kept. Tried and dropped: dropping such a joint from the record (the push's
 *               part of it then stayed: a leg moved with S after the choice ended 86 mm plus S off its control); letting
 *               a chosen leg wait, untaken by the view, until its way back is done (the keys on it would then be undone
 *               with the trunk's return, as they are on a waiting right arm).
 * chosenKept false: a pushed limb you choose before the trunk is back stays where it is, as before.
 * 22 November 2026, round r31 (LIMBS4): what the keys and the look do to a chosen pushed limb is no longer carried as
 * joint changes once the shadow has moved (KEY_SHADOW below, pushBackStep's ownTo): the place it goes back to is where
 * the same input takes the limb from its own place. A drag or a limb turn is still carried as joint changes.
 * 25 November 2026 (a browser hunt of Body update 78, finding 7: with your left arm chosen, "Swing left arm in across the
 * body" pushed the left leg 26 mm off its place, and the leg stayed there until Reset body; with a leg chosen, "Lift left
 * thigh" left the left arm 71 mm off and "Lift right thigh" the right arm). A push had a way back only while the trunk
 * was away from rest, but a movement from the brain of the CHOSEN limb itself pushes as the keys do, and it returns by
 * itself too (no movement is permanent):
 *   byMove      with the trunk at rest, a push made while the chosen limb is carried by its own movement from the brain
 *               (pushMoverMove: a contraction or its return under way on a joint, or a game-arm movement, that moves
 *               the limb's end, PUSH_BACK_MOVERS) is recorded as a push during a trunk movement is, marked with that
 *               limb (`by`), and goes back in step with that movement's return (away: how far the movement has the
 *               limb from its place now), to exactly the places from before the first push once it is over. A push
 *               made with the keys or the look at rest still stayed (until keyBack, below).
 *   handRestMmS the left arm pushed that way (the game arm: its kept place beside the shoulder, which had no way back at
 *               all) goes back the same way, its place in millimetres; near rest and after it, at most this fast.
 * byMove false: such a push stays, as before.
 * A check of byMove (25 November 2026: with your right leg chosen, "Lift right thigh" and the look turned up during it,
 * the look's aim kept the leg up at 106 degrees once the movement had returned, and the right arm it had pushed went
 * back to its place inside the leg, 47 mm deep; with the left leg, the left hand 18 mm. Update 79 left the arm 10 cm off
 * its place, clear of the leg). That way back followed the movement's return whether or not the leg came back with it:
 *   moveClear    each frame of such a way back (a record with `by`, and the left hand's) takes only the share of its step
 *                that sinks the pushed limb into no other limb deeper than touching (LIMB_PUSH slackM) or than the least
 *                it has lain in that limb since its way back began (pushBackAllowM; kept on the record, `clear`), found
 *                as LIMB_BLOCK ahead finds it (aheadShare; pushBackCut); the rest waits, and goes on once that limb is
 *                out of the way (the look lowers the leg). The pushed limb comes back as far as there is room. (Measured
 *                against the overlap of the frame before, the stop's tolerance let the arm sink 1 mm a frame: 47 mm.)
 *   restPushEnds a push made with your trunk at rest and no movement of the chosen limb under way (your keys, a drag or
 *                the look on it) ends such a way back of the limb it pushes: that push stays, as a push at rest does.
 * The trunk's way back is not changed. moveClear false: the whole step is taken; restPushEnds false: the way back goes on.
 * A check of moveClear for the left hand (browser-push-back on a busy machine, frames of 25 to 50 ms and now and then
 * 150 to 200 ms): with the left leg chosen, "Lift left thigh" and the look turned up, the hand's way back took steps of
 * 13 to 26 mm a frame, and the frame after such a step the hand lay 4 to 9 mm deeper in the leg than the step's test
 * had allowed (3 to 6 mm before it, 8 to 13.5 mm after, on 7 traced runs; 15.9 and 16.8 mm at the end of two runs of
 * the check). The test moves the drawn arm's end by the step and guesses where the elbow goes (ns-app leftArmRodsAt);
 * the arm as the game then fits it to the hand's new place goes elsewhere, by more the longer the step.
 *   handNearM, handNearMmS, handNearFrameS  so where another limb lies within handNearM of the left arm, now or at
 *               the end of the step, the hand's way back goes at most handNearMmS, a frame counted as no longer than
 *               handNearFrameS (handNearShare; a frame of 157 ms, which a busy machine has now and then, still took a
 *               step of 14 mm): short steps, which the guess follows closely, and the least-since rule above stops the
 *               hand within a step of where it should. Away from the other limbs it goes as fast as before.
 *               (8 December 2026: the game counts the frames the rule cut a step, and the frames a tested step near
 *               another limb was longer than the rule allows, handNearOver: none, while the rule's step is taken.)
 * 5 December 2026 (a slow lift of the right leg by the view, then D: the look's aim carried the right arm up with the
 * thigh to the end of its range, its elbow folded to 145 degrees, and D, which swings the leg out against the arm,
 * ended the arm's way back by restPushEnds: the arm stayed about 696 mm off its start until Reset body). A push by a
 * limb the look aims (AIM_BACK pushes, the record's `aimBy`) belongs to the look, whose aim always goes back, so:
 *   aimKept     a push made at rest no longer ends the way back of a limb pushed by a limb the look aimed. The limb that
 *               pushed it may have been placed by the keys since, and stay where they put it; the pushed limb still
 *               goes back to where it stood before the first push, as far as there is room (moveClear), so it waits
 *               beside a leg the keys hold up and goes on home once that leg is out of its way. What the later push
 *               did to it goes back with it. A way back of a push by a movement from the brain still ends as above.
 * aimKept false: such a way back ends too, as before (restPushEndsBack).
 * 9 December 2026 (a play-test of update 86: with the right leg chosen, S held a second drew the leg in 473 mm and
 * pushed the right arm 92 to 94 mm aside; W brought the leg back, and the arm stayed off for good, until its own keys or
 * Reset body). Where a limb is placed with its OWN keys, that place stays; a limb that was only pushed aside by another
 * limb was not placed by anyone, and no movement may stay for good unless the player set it. So:
 *   keyBack     a push made with your trunk at rest by your keys, a drag or the look on the chosen limb (no movement of
 *               it from the brain under way and no aim of it) is recorded as the pushes above are, marked with that
 *               limb (`by`): the pushed limb goes back to where it stood before the first push (its place from its own
 *               keys, if it had one), at the pace of the way back at rest (restDegS, handRestMmS), as far as there is
 *               room (moveClear): it waits beside the limb that pushed it while that limb stays, and never goes back
 *               through it. A push at rest no longer ends a way back, so a later push goes back with the rest
 *               (restPushEndsBack). The pushed limb chosen during its way back is yours, as above (chosenKept): what
 *               its own keys then do is kept.
 *   keyStillS   such a way back (`keyBy`) waits until the limb that pushed it has made no push of it for this long
 *               (keyPushWait): while the push goes on there is nothing to go back yet. A first one is kept aside until
 *               then (ns-app keyPend): a way back on record turns the chosen leg's keys from main's timed replay to the
 *               hold's own steps, which lose time on long frames, and with the record made at the first push the right
 *               leg drawn in with S came in 70 mm in the first quarter of a second and 200 to 250 mm in three
 *               quarters, against 120 mm and 473 mm.
 * keyBack false: such a push stays, and ends a way back as above, as before.
 */
export const PUSH_BACK = Object.freeze({ on: true, shareMin: 0.02, restDegS: 90, chosenKept: true, byMove: true, handRestMmS: 300, moveClear: true, restPushEnds: true,
  handNearM: 0.02, handNearMmS: 100, handNearFrameS: 0.04, aimKept: true, keyBack: true, keyStillS: 0.25 });

/** PUSH_BACK restPushEnds, aimKept: whether a push made at rest by your keys, a drag or the look (no movement of the
 * chosen limb under way and no aim of it) ends the way back `rec` of the limb it pushes: one of a push by another limb's
 * movement or aim (`by`), but with aimKept not one of a push by a limb the look aimed (`aimBy`). With keyBack none does:
 * such a push has a way back of its own, and the place to go back to stays the one from before the first push. Pure. */
export function restPushEndsBack(rec, o = PUSH_BACK) {
  return Boolean(o && o.restPushEnds && !o.keyBack && rec && rec.by && !(o.aimKept && rec.aimBy));
}

/** PUSH_BACK keyStillS: whether the way back `rec` of a limb pushed at rest by the keys, a drag or the look (`keyBy`)
 * waits this frame (dt s, a long frame counted as 0.1): until the limb that pushed it has made no push of it for
 * keyStillS (rec.stillS, the time since its last push: each push makes the record anew with 0). Returns { waits,
 * stillS (the time to keep on the record: once it has reached keyStillS it stays there, so the way back, once begun,
 * does not wait again on a shorter frame) }. Pure. */
export function keyPushWait(rec, dt, o = PUSH_BACK) {
  if (!rec || !rec.keyBy || !(o && o.keyStillS > 0)) return { waits: false, stillS: rec && Number.isFinite(rec.stillS) ? rec.stillS : 0 };
  const s = (Number.isFinite(rec.stillS) ? rec.stillS : 0) + (dt > 0 ? Math.min(dt, 0.1) : 0);
  return s < o.keyStillS ? { waits: true, stillS: s } : { waits: false, stillS: o.keyStillS };
}

/** PUSH_BACK handNearMmS: the share (0..1) of one frame's step of the left hand's way back (lenMm long, mm) to take near
 * another limb: at most handNearMmS * dt (s; at most handNearFrameS) of it. 1 for no step, or with nothing set. Pure. */
export function handNearShare(lenMm, dt, o = PUSH_BACK) {
  if (!o || !Number.isFinite(o.handNearMmS) || !(lenMm > 0)) return 1;
  const most = o.handNearMmS * (Number.isFinite(dt) && dt > 0 ? Math.min(dt, Number.isFinite(o.handNearFrameS) ? o.handNearFrameS : dt) : 0);
  return lenMm > most ? most / lenMm : 1;
}

/** PUSH_BACK handNearMmS, for the checks (8 December 2026): whether a step of the left hand's way back taken near
 * another limb (wentMm: how far the hand's place went on the frame, mm; dt: the frame, s) is longer than that rule
 * allows on the frame, by more than rounding. It is worked out from the step as taken, not from the share the rule
 * gave it, so it also shows a step the rule was not applied to. The bound is the rule's own for that frame, whatever
 * the frame's length. false for no step, or with nothing set. Pure. */
export function handNearOver(wentMm, dt, o = PUSH_BACK) {
  if (!o || !Number.isFinite(o.handNearMmS) || !(wentMm > 0)) return false;
  const most = o.handNearMmS * (Number.isFinite(dt) && dt > 0 ? Math.min(dt, Number.isFinite(o.handNearFrameS) ? o.handNearFrameS : dt) : 0);
  return wentMm > most * (1 + 1e-6) + 1e-6;
}

/** PUSH_BACK moveClear: the overlap (m) a pushed limb's way back may reach with one other limb: touching (slackM), or
 * the least it has lain in that limb since the way back began (prevM: this rule's last answer, none at first; nowM: the
 * overlap at the places now), whichever is more. It never grows, so a stop measured frame by frame cannot creep deeper
 * by its tolerance. Pure. */
export function pushBackAllowM(prevM, nowM, slackM) {
  const s = Number.isFinite(slackM) ? slackM : 0, n = Number.isFinite(nowM) ? nowM : -Infinity;
  return Math.max(s, Number.isFinite(prevM) ? Math.min(prevM, n) : n);
}

/** PUSH_BACK moveClear: one frame of a way back (pushBackStep's answer, `step`) cut to `share` (0..1) of its change from
 * the places now (`place`). The record keeps the places as cut (`last`), so the next frame goes on from them and does not
 * take them for a change made by something else; it is not done while anything was cut. Pure; returns { rec, joints,
 * done } as pushBackStep does (the step itself when nothing is cut). */
export function pushBackCut(step, place, share) {
  if (!step || !(share < 1)) return step;
  const s = Math.max(0, Number.isFinite(share) ? share : 0), joints = {}, last = { ...(step.rec && step.rec.last ? step.rec.last : {}) };
  for (const id of Object.keys(step.joints || {})) {
    const p = Number.isFinite(place && place[id]) ? place[id] : step.joints[id], v = p + (step.joints[id] - p) * s;
    if (Math.abs(v - p) > 1e-9) joints[id] = v + 0;
    last[id] = (Math.abs(v - p) > 1e-9 ? v : p) + 0;
  }
  return { rec: { ...step.rec, last }, joints, done: false };
}

/** PUSH_BACK byMove: per limb, what carries its end when a movement from the brain runs: body joints (`joints`: a
 * contraction note in the activity's bodyJerk) or game-arm movements (`arm`: a note in armJerk). The hand's and the
 * foot's own movements (fingers, ankle, toes) do not move the limb's two rods, and are not here. */
export const PUSH_BACK_MOVERS = Object.freeze({
  leftArm: Object.freeze({ arm: Object.freeze(['shoulder_flexion', 'shoulder_extension', 'shoulder_abduction', 'shoulder_adduction',
    'elbow_flexion', 'elbow_extension', 'wrist_flexion', 'wrist_extension', 'wrist_radial_deviation', 'wrist_ulnar_deviation']) }),
  rightArm: Object.freeze({ joints: Object.freeze(['r_shoulder_flex', 'r_shoulder_abd', 'r_shoulder_rot', 'r_elbow_flex', 'r_pronation',
    'r_wrist_flex', 'r_wrist_ext', 'r_wrist_dev']) }),
  leftLeg: Object.freeze({ joints: Object.freeze(['hip_flex_L', 'hip_abd_L', 'hip_rot_L', 'knee_ext_L', 'leg_turn_L']) }),
  rightLeg: Object.freeze({ joints: Object.freeze(['hip_flex_R', 'hip_abd_R', 'hip_rot_R', 'knee_ext_R', 'leg_turn_R']) })
});

/** PUSH_BACK byMove: whether `limb` is carried by its own movement from the brain now, and how far that movement has it
 * from its place. act: the activity's state (plain data: bodyJerk, bodyPos, bodyGoal; armJerk, drive). Returns { moving,
 * away }: away is the root of the sum of the squares of each moving joint's angle less its place (degrees), or of each
 * moving game-arm movement's drive (hundredths of the movement; their place is 0). Pure. */
export function pushMoverMove(act, limb, o = PUSH_BACK_MOVERS) {
  const m = o && o[limb];
  if (!act || !m) return { moving: false, away: 0 };
  let moving = false, sq = 0;
  if (m.arm) {
    const aj = act.armJerk || {}, dr = act.drive || {};
    for (const id of m.arm) if (aj[id]) { moving = true; const d = Number.isFinite(dr[id]) ? dr[id] * 100 : 0; sq += d * d; }
  }
  if (m.joints) {
    const bj = act.bodyJerk || {}, pos = act.bodyPos || {}, goal = act.bodyGoal || {};
    for (const id of m.joints) if (bj[id]) { moving = true; const d = Number.isFinite(pos[id]) && Number.isFinite(goal[id]) ? pos[id] - goal[id] : 0; sq += d * d; }
  }
  return { moving, away: Math.sqrt(sq) };
}

/** PUSH_BACK: the record of a limb pushed during a movement after one more push. rec: the record so far or null;
 * before / after: the limb's joint PLACES before and after this push (degrees by joint); away: how far the trunk is from
 * rest now (ns-app holdTrunkAway), or (byMove, `by` given) how far the chosen limb `by`'s own movement has it from its
 * place (pushMoverMove). The places to go back to stay those before the FIRST push (a joint first pushed later gets its
 * own); the way back is measured from this push on, and goes with what pushed this time. Pure; returns a new record. */
export function pushBackAfter(rec, before, after, away, by = null) {
  const to = { ...before, ...(rec && rec.to ? rec.to : {}) };
  return { to, from: { ...after }, last: { ...after }, away0: away, share: 1, ...(by ? { by } : {}) };
}

/** PUSH_BACK: one frame of a pushed limb's way back. rec: pushBackAfter's record (or the last step's); input { place: the
 * joints' places now (bodyGoal), moving(id): a movement of that joint or its return is under way, away: the trunk's
 * distance from rest (byMove, rec.by: that limb's movement's, 0 once it is over), atRest (byMove: that movement over),
 * dt (s) }. Each joint's place goes from `from` to `to` in step with the share of the trunk's
 * way still to go (it never grows again); a moving joint is left alone; a joint whose place something else changed (the
 * end of its movement, another push) goes on from where it is; near rest and after it, what is left goes at most
 * restDegS. own (r30, chosenKept: the limb is the chosen one): a joint whose place something else changed was moved by
 * the player, and the change is carried into both ends of its way (`to` and `from`): kept, not undone; own may give the
 * player's change itself ({ jointId: degrees }, measured from where the joint WAS: a place set by the player is also
 * where the joint is, so the place's own change would count the joint's lag behind the way back as the player's).
 * ownTo (r31, KEY_SHADOW; with own): { jointId: degrees }, the place such a joint goes back to (the shadow's: the same
 * input played at rest), in place of the carried change; the change still shifts `from`. Returns { rec,
 * joints (places to set now), done (at rest, every joint home, none moving) }. Pure. */
export function pushBackStep(rec, { place = {}, moving = () => false, away = 0, atRest = false, dt = 0, own = false, ownTo = null } = {}, o = PUSH_BACK) {
  const share = atRest ? 0 : Math.max(0, Math.min(rec.share, rec.away0 > 1e-9 ? away / rec.away0 : 0));
  const from = { ...rec.from }, last = { ...(rec.last || {}) }, joints = {};
  let busy = false, left = false, goals = rec.to;
  for (const id of Object.keys(rec.to)) {
    let to = rec.to[id];
    if (!Number.isFinite(to)) continue;
    if (moving(id)) { busy = true; continue; }
    const p = Number.isFinite(place[id]) ? place[id] : to;
    const moved = Number.isFinite(last[id]) && Math.abs(p - last[id]) > 1e-6;
    const ownD = own && typeof own === 'object' && Number.isFinite(own[id]) ? own[id] : null;
    if (own && ownTo && Number.isFinite(ownTo[id]) && o.chosenKept !== false) {
      // (r31, KEY_SHADOW: the place to go back to is the shadow's, where the player's input ends at rest; the player's
      // change of the limb itself is carried into `from` only, so the way back goes on from where the limb now is)
      if (goals === rec.to) goals = { ...rec.to };
      to = goals[id] = ownTo[id] + 0;
      if ((moved || ownD !== null) && Number.isFinite(from[id])) from[id] += ownD !== null ? ownD : p - last[id];
    } else if ((moved || ownD !== null) && own && o.chosenKept !== false) {
      const d = ownD !== null ? ownD : p - last[id];
      if (goals === rec.to) goals = { ...rec.to };
      to = goals[id] = to + d + 0;
      if (Number.isFinite(from[id])) from[id] += d;
    } else if (moved && share > o.shareMin) from[id] = to + (p - to) / share;
    let v;
    if (share > o.shareMin) v = to + ((Number.isFinite(from[id]) ? from[id] : p) - to) * share;
    else { const step = o.restDegS * (dt > 0 ? Math.min(dt, 0.1) : 0); v = Math.abs(to - p) <= step ? to : p + Math.sign(to - p) * step; }
    if (Math.abs(v - p) > 1e-9) joints[id] = v + 0;
    last[id] = v + 0;
    if (Math.abs(v - to) > 1e-6) left = true;
  }
  return { rec: { ...rec, to: goals, from, last, share }, joints, done: atRest && !busy && !left };
}

/**
 * AIM_BACK (2 December 2026; a play-through of Body update 82: with the left leg chosen, a look up aimed the hip to 110
 * degrees, and after another limb was chosen the leg stayed raised for good, with no cue, until Reset body; the left
 * hand lifted about 1 m by a look up stayed above the head; an arm the aimed leg had pushed stayed off its place). The
 * look's up and down aims the chosen limb (ns-app updateJointAim: a leg's or the right arm's first joint, or the left
 * hand), and that aim belongs to the look: it lasts while the limb is chosen. No movement may stay for good, so:
 *   on        the place a limb had before the look first aimed it is kept (its home: the joint's place in degrees, or
 *             the left hand's place beside the shoulder in mm). Once another limb is chosen, the limb goes back there
 *             unlit by the push-back stepping (pushBackAfter / pushBackStep at rest: restDegS, the hand handRestMmS).
 *             The home is not taken again while it is kept, so an aim taken up again after a turn of the look the
 *             player did not make (an area key, the outside view) still goes back to the first place. It is dropped by
 *             Reset body, and when the player places that limb with the keys or a drag (those places stay), or once the
 *             limb is home.
 *   pushes    a limb pushed at rest by a limb the look aims is recorded as a push by that limb's own movement is
 *             (pushBackAfter `by`): it goes back as far as there is room (moveClear), so it follows the aimed limb home.
 *             (5 December 2026) Its way back waits on that aim only, not on a later one: each home taken anew is
 *             numbered (`n`) and the record keeps the number of the aim that pushed it (`aimN`, aimPushWaits). Once
 *             the keys placed the aimed leg, a look down to lower it took a new home, the leg's place from the keys,
 *             and the right arm it had pushed waited for the leg to go back up there: it stayed 703 mm off its
 *             start with the leg down and clear of it.
 *   carry     the look's turn to the side carries the chosen limb's end with it (ns-app, the view's hold: a leg's or
 *             the right arm's joints are solved for it, the left hand is moved). That carry belongs to the look as the
 *             aim does, so the places from before the first carry join the limb's home (aimHomeWiden), and the limb,
 *             with what it pushed on the way, goes back once another limb is chosen. During a trunk movement the
 *             hold also sets the limb's joints to keep it in the room, and those places are not ones to go back to:
 *             a carry that begins then takes the places of the last frame the trunk was at rest (aimCarryPlaces).
 *             (A check of the first version of this rule: a 150 px turn to the side
 *             with the left leg chosen left the hip 37 degrees out and the right leg it had pushed 6 degrees off for
 *             good; the right arm 88 and 61 degrees off at the shoulder; the left hand 801 mm from its place. A check
 *             of the rule while it took no home during a trunk movement: the same turn made while the trunk bent left
 *             the left leg 19 to 37 degrees off for good, the right arm 25 degrees, the left hand 271 mm.)
 * The aimed limb's own way back is tested for room like a pushed limb's (PUSH_BACK moveClear, pushBackRoomChecked): it
 * comes back no deeper into another limb than touching, and waits while a limb stands in its way. That wait has an end:
 *   waitS     a way back that could take no step at all for this long (s) goes on untested to its home (aimBackWait,
 *             the record's `pass`), so the limb is never left where the look put it. (The check that asked for it: the
 *             left hand carried 801 mm across the body ended beyond the right arm it had pushed. Its way back led
 *             through that arm, so the room test let it take no step, and the arm, waiting for the hand to leave, took
 *             none either: both stayed off for good. Now the hand waits half a second, goes home, and the arm follows.)
 * The look itself is never changed. on false: the aimed limb keeps the aimed place until the player moves it (update 82).
 */
export const AIM_BACK = Object.freeze({ on: true, pushes: true, carry: true, waitS: 0.5, homeDeg: 1e-3, homeMm: 0.05 });

/** AIM_BACK: the home of a limb the look aims now. home: the home kept for it (null: none); now: its place as the aim
 * begins ({ jointId: degrees }, or the hand's { x, y, z } in mm). The first home is kept. Pure. */
export function aimHomeTake(home, now) {
  if (home) return home;
  const places = {};
  for (const k of Object.keys(now || {})) if (Number.isFinite(now[k])) places[k] = now[k] + 0;
  return Object.keys(places).length ? { places } : null;
}

/** AIM_BACK carry: the home of a limb the look's turn carries now. home: the home kept for it (null: none); now: the
 * places, before this frame's carry, of what the carry sets ({ jointId: degrees }, or the hand's { x, y, z } in mm).
 * A place already kept stays as it is (the first one counts); a place not kept yet is added, so a limb the look first
 * aimed by one joint and then carried by three goes back in all three. Returns the home to keep (the same object when
 * nothing was added), or null. Pure. */
export function aimHomeWiden(home, now) {
  const places = home && home.places ? { ...home.places } : {};
  let added = false;
  for (const k of Object.keys(now || {})) if (!Number.isFinite(places[k]) && Number.isFinite(now[k])) { places[k] = now[k] + 0; added = true; }
  return added ? { ...(home || {}), places } : home || null;
}

/** AIM_BACK carry: the places a carry adds to the limb's home (aimHomeWiden's `now`). before: the places before this
 * frame's carry of what the carry sets. With the trunk at rest those are the ones. During a trunk movement the hold
 * has already shifted them to keep the limb in the room, and they come back by themselves as the trunk returns, so a
 * home taken from them, or taken only once the trunk is at rest again, is not where the limb began: the limb then
 * stayed moved for good. The places of the last frame the trunk was at rest are taken instead (rest: every place
 * then, by the same names). null, nothing to add: none are known, one is missing, or the player has placed this limb
 * with the keys or a drag since the trunk left rest (placed: those places stay, and no home from before them may take
 * them away). Pure. */
export function aimCarryPlaces({ trunkAtRest = true, before = null, rest = null, placed = false } = {}) {
  if (!before) return null;
  if (trunkAtRest) return before;
  if (placed || !rest) return null;
  const places = {};
  for (const k of Object.keys(before)) { if (!Number.isFinite(rest[k])) return null; places[k] = rest[k] + 0; }
  return Object.keys(places).length ? places : null;
}

/** AIM_BACK: whether a limb is at its home (every place within homeDeg degrees, or homeMm mm for the hand). Pure. */
export function aimAtHome(home, now, hand = false, o = AIM_BACK) {
  if (!home || !home.places) return true;
  const tol = hand ? o.homeMm : o.homeDeg;
  return Object.keys(home.places).every(k => !Number.isFinite(now && now[k]) || Math.abs(now[k] - home.places[k]) <= tol);
}

/** AIM_BACK: what this frame does with the home of a limb the look has aimed. chosen: the limb is the chosen one;
 * placed: the player places it now (the keys on it, or a drag of it); running: its way back runs; wait: it cannot go
 * back this frame (Space holds something, the room keeps the hand, another way back runs on the limb); atHome: it is
 * there. Returns 'drop' (forget the home), 'start' (start its way back) or 'keep'. Pure. */
export function aimHomeAction({ chosen = false, placed = false, running = false, wait = false, atHome = false } = {}) {
  if (placed) return 'drop';
  if (chosen || running) return 'keep';
  if (atHome) return 'drop';
  return wait ? 'keep' : 'start';
}

/** AIM_BACK pushes: whether the way back of a limb pushed by a limb the look aims (rec.aimBy, rec.by: that limb) waits
 * this frame: while the limb that pushed it is still chosen (chosen) and the aim holds it away from its home (home, now,
 * hand as aimAtHome). Stepped at once, that way back undid each push the frame after it, and the rising limb sank into
 * the pushed one (the left hand 19 mm deep in a leg aimed up, where the push had left 3 mm).
 * 5 December 2026: only the aim that pushed it (rec.aimN, the number of that aim's home) holds it; a home taken since,
 * with another number, does not (a record with no number waits on any home, as before). Pure. */
export function aimPushWaits(rec, chosen, home, now, hand = false, o = AIM_BACK) {
  return Boolean(rec && rec.aimBy && rec.by && rec.by === chosen && home && (rec.aimN === undefined || home.n === rec.aimN) && !aimAtHome(home, now, hand, o));
}

/** AIM_BACK: the way back of a limb the look had aimed, from its places now to its home: a PUSH_BACK record (rec: one
 * already on the limb, whose places to go back to are kept), marked `aim`, or null when it is home. Pure. */
export function aimBackRecord(rec, home, now, hand = false, o = AIM_BACK) {
  if (!home || !home.places || aimAtHome(home, now, hand, o)) return null;
  const after = {};
  for (const k of Object.keys(home.places)) after[k] = Number.isFinite(now && now[k]) ? now[k] : home.places[k];
  return { ...pushBackAfter(rec, home.places, after, 0), aim: true };
}

/** PUSH_BACK moveClear / AIM_BACK room: whether the steps of a way back are tested for room, so that the limb comes back
 * no deeper into another limb than touching (ns-app backClearShare): the way back of a limb pushed by another limb's
 * movement or aim (rec.by), and the way back of a limb the look had aimed or carried itself (rec.aim), until that one
 * has stood too long (rec.pass, aimBackWait). A limb pushed by the trunk's movement goes back with the trunk, untested,
 * as before. Pure. */
export function pushBackRoomChecked(rec, o = PUSH_BACK) {
  return Boolean(rec && o.moveClear && (rec.by || rec.aim) && !rec.pass);
}

/** AIM_BACK waitS: how long (s) a way back the look's aim or carry left has stood with no step taken. waitedS: this
 * rule's last answer (none: 0); stopped: this frame took no step for want of room; dt (s, a long frame counts as 0.1).
 * Returns { waitedS (0 again once a step is taken), pass: it has stood waitS, and goes on untested from now }. Pure. */
export function aimBackWait(waitedS, dt, stopped, o = AIM_BACK) {
  if (!stopped) return { waitedS: 0, pass: false };
  const s = (Number.isFinite(waitedS) && waitedS > 0 ? waitedS : 0) + (dt > 0 ? Math.min(dt, 0.1) : 0);
  return { waitedS: s, pass: Number.isFinite(o.waitS) && s >= o.waitS };
}

/**
 * KEY_SHADOW (22 November 2026, round r31, LIMBS4; no movement is permanent: a movement from the
 * brain contracts and returns, and only the player's own placing stays; a check of update 68: keys or a look used on a
 * pushed leg chosen during a trunk movement left it 18 to 36 mm off where the same input ends with no trunk movement (W
 * 35.4 mm, though W alone moves that leg 2 mm; S 41.0; A then D 19.8; a look 18.4 to 19.4); and R7: keys on the held
 * right arm during a trunk movement were undone when it was let go before the trunk was back, 88.4 mm off).
 * A key's move made at the pushed or bent pose has no one equal at rest: the same joint changes taken back to the rest
 * pose move the hand or foot somewhere else (and where the joint has no room left at rest, W moved a leg 2 mm at rest
 * but bent it 13 degrees back at the pushed pose). What does have one equal is the INPUT. Now:
 *   on      while a limb's way back runs (a pushed limb chosen during the movement, PUSH_BACK; the right arm let go during
 *           it, ns-app HOLD_BODY holdArmBack) or the trunk carries the held right arm, a SHADOW of the limb stands at the
 *           place it goes back to, with the trunk at rest. Each frame of the keys on the limb is played on the shadow
 *           too, through the same rules as the view's hold plays it at rest (keyShadowStep: the place on the keys' line
 *           within leadM, one solve a frame, limbKeyFollow and keyMoveCut, LIMB_PACE with the swing and LIMB_ACROSS, the
 *           trunk keep-out of an arm, nothing under HOLD_LIGHT minDeg), and a look that carries the limb carries the
 *           shadow by the same look from the camera with the trunk at rest (keyShadowCarry). The place the limb goes back
 *           to becomes the shadow's: the push and the trunk's carry are undone, and the player's input ends where it
 *           ends with no movement. The limb itself still answers the keys as it does now, frame by frame.
 * on false: the joint changes made at the pushed pose are carried (PUSH_BACK chosenKept), and the right arm let go goes
 * back to its places from before the movement, as before.
 * Not modelled on the shadow (where the control would differ): another limb in the way (LIMB_PUSH, LIMB_BLOCK), the
 * contact of a leg with the trunk, two keys at once falling back to one, the keep-out of the head's column in the eye
 * view, and a look carrying a limb beyond its reach (the shadow then waits where it is).
 */
/* 23 November 2026, round r32 (LIMBS5; a check of update 69, case T5: keys on a pushed leg, another limb chosen in between,
 * then S on the leg again, ended 7.1 mm off their control). Measured: the other limb is not the cause (W then S on the
 * same leg, 7.1; S alone after the trunk is back, 6.4; S after the way back has ended, 2.2; S during the trunk, 0.0). The
 * pushed leg's way back runs on at rest (its last part at PUSH_BACK restDegS) and S came during it: the shadow took S
 * and the leg came home to the shadow's place, but the keys were still held, and the view's hold went on along the line
 * of the keys it had kept while the leg stood at its pushed pose (h.keyU, h.keyLen: the place kept up to 2 cm ahead of
 * the end), not the shadow's:
 *   lineAtHome  when the chosen limb's way back ends while a key is held, the hold takes over the shadow's line of the
 *               keys (keyShadowLine), so the keys go on as they would have with no trunk movement. (T5 7.1 -> 0.0 mm, S
 *               after the trunk 6.4 -> 0.0.) false: the hold keeps its own line (update 69). */
/* 23 November 2026, round r32, LIMBS5 pass 3 (a second independent check of this package: keys held on the right arm,
 * the chosen limb, during a trunk movement now leave it 110-145 mm further from the end the same keys reach with the
 * trunk at rest than update 69 did: bend + A 63.6 -> 209.1 mm, turn right + A 272 -> 381, turn left + W 160 -> 287, though
 * W alone moves that arm 3 mm; no movement is permanent, only the player's own placing stays). Traced frame by
 * frame: the shadow of the held right arm (ns-app armShadow) ends exactly where the control ends (208.5 mm from the arm
 * in both), but the view's hold keeps its own place in the room, and that place is where the keys put it with the trunk
 * bent or turned (on keyed frames the trunk's carry even moved it with the arm, the keys' cut refusing to hold the arm
 * against the carry). Update 69 never honoured that place (the arm waited beyond its reach and rode the trunk back,
 * 63.6 mm off); pass 2 (HOLD_BODY trunkNow) made the arm go to it as the trunk came back, so it ended further off:
 *   placeHome  once the keys or the look have moved the held right arm's shadow during a trunk movement, the hold's
 *              place goes home to the shadow's end with the trunk's return: its offset from that end is cut in step
 *              with the trunk's distance from rest (as HOLD_BODY holdArmBack takes the right arm let go back: the share
 *              of the way still to go never grows again, counted from the last frame the player's keys or look moved
 *              it), at most homeMps (1.2 m/s, the hold's own rejoin pace, LIMB_KEYS rejoinMps) a frame, and goes on at
 *              rest at that pace until it is within homeDoneMm. The keys and the look still move the arm frame by frame
 *              as now; the shadow keeps being played them until the place is home. (keyShadowHomeStep.)
 * placeHome false: the hold keeps the place the keys gave it (pass 2).
 * 23 November 2026, round r32, LIMBS5 pass 4 (a third independent check: at 40, 30 and 20 fps a look moved during a
 * forward bend left the chosen right arm off by 12, 17 and 26 mm, against 2 to 3 mm on update 69; the look alone
 * had started placeHome, and the shadow's look carry fell short by one frame of the look below 60 frames a second):
 *   homeOnLook  false: placeHome starts only once the player's KEYS were played on the shadow (sh.keysPlayed, set by
 *               keyShadowStep on every frame of the keys, whether the shadow could follow them or not: keys it refuses
 *               moved the real place all the same). A look alone is carried by the view's hold itself, as on update 69.
 *               true: the look's carry too starts it (pass 3). (keyShadowHomeDue.)
 *   replayLast  the held right arm's shadow stands at the arm's places from BEFORE the step of the last frame the trunk was
 *               at rest (pass 2, ns-app armRestGoal), so that frame's look and keys are played on it as it is made, and its
 *               place in the picture is taken with the look those places were made with. Pass 3 took it with the look of
 *               the frame after, so a look turned on that last frame at rest never carried the shadow: at 40, 30 and 20
 *               frames a second the look's first frame (the look 17 to 500 ms) fell there, and the shadow ended 13, 17 and
 *               26 mm short of where the same look ends with the trunk still. false: as pass 3.
 *   carryKeyed  on a frame of the keys on which the look turned too, the shadow is first carried by the look and the keys
 *               then move it from there, as the view's hold does with its place (ns-app holdTarget: carried, then moved by
 *               the keys). The shadow took only the keys on such frames: A held during a forward bend while the look
 *               turned (case KAL, the look 0.3 rad over 17 to 500 ms) ended 172 to 187 mm off where the same keys and look
 *               end with the trunk still (update 69: 112 to 174). false: as pass 3. */
export const KEY_SHADOW = Object.freeze({ on: true, waitMm: 40, lineAtHome: true, placeHome: true, homeOnLook: false, replayLast: true, carryKeyed: true, homeMps: 1.2, homeDoneMm: 0.5, homeMaxDt: 0.1 });
/** KEY_SHADOW placeHome (LIMBS5 pass 4): whether the held right arm's place goes home to the shadow `sh`'s end: the keys
 * were played on the shadow (sh.keysPlayed), or with homeOnLook any move of it (sh.everMoved). Pure. */
export function keyShadowHomeDue(sh, o = KEY_SHADOW) {
  return Boolean(o.on && o.placeHome && sh && (sh.keysPlayed === true || (o.homeOnLook && sh.everMoved === true)));
}
/**
 * KEY_SHADOW placeHome: one frame of the held right arm's place going home to its shadow's end. state: { share, awayRef }
 * from the frame before (null: none yet); place, home: the hold's place and the shadow's end (world m); away: the trunk's
 * distance from rest (degrees, ns-app holdTrunkAway); atRest; input: the player's keys or look moved the place (and the
 * shadow) this frame: nothing is cut and the count starts again (share 1, awayRef = away); dt (s). The place's offset from
 * home is cut by share' / share with share' = min(share, away / awayRef) (0 at rest), its move at most homeMps x dt.
 * Returns { at (the place: `place` itself when unchanged), state, done (at rest and within homeDoneMm) }. Pure.
 */
export function keyShadowHomeStep(state, { place, home, away = 0, atRest = false, input = false, dt = 0 } = {}, o = KEY_SHADOW) {
  const a = Number.isFinite(away) ? Math.max(0, away) : 0;
  if (!Array.isArray(place) || !Array.isArray(home)) return { at: place, state: state || { share: 1, awayRef: a }, done: false };
  if (input || !state) return { at: place, state: { share: 1, awayRef: a }, done: false };
  const share = atRest ? 0 : Math.max(0, Math.min(state.share, state.awayRef > 1e-9 ? a / state.awayRef : 0));
  const k = state.share > 1e-9 ? share / state.share : 0;
  const off = sub(place, home), goal = [home[0] + off[0] * k, home[1] + off[1] * k, home[2] + off[2] * k];
  const mv = sub(goal, place), n = len(mv), most = o.homeMps * Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), o.homeMaxDt);
  const at = n <= 1e-9 ? place : n > most ? [place[0] + mv[0] * most / n, place[1] + mv[1] * most / n, place[2] + mv[2] * most / n] : goal;
  return { at, state: { share, awayRef: state.awayRef }, done: atRest && len(sub(at, home)) <= o.homeDoneMm / 1000 };
}
/** KEY_SHADOW lineAtHome: the shadow's line of the keys in the world: { keyU (unit), keyLen (m) } from its body-frame
 * keyU (unit) and keyLen (m), with toWorld(mm) -> m (the body's placing in the world); null when it has none. Pure. */
export function keyShadowLine(sh, toWorld) {
  if (!sh || !Array.isArray(sh.keyU) || !(sh.keyLen > 0) || typeof toWorld !== 'function') return null;
  const o = toWorld([0, 0, 0]), e = toWorld(sh.keyU.map(v => v * 1000)), u = sub(e, o), n = len(u);
  return n > 1e-6 ? { keyU: [u[0] / n, u[1] / n, u[2] / n], keyLen: sh.keyLen } : null;
}

const shDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** KEY_SHADOW: a new shadow of `limb` standing at the joint places `q` (degrees by joint: the limb's own; the rest of the
 * body is env.base at each step). Pure. */
export function keyShadowNew(limb, q) {
  return { limb, q: { ...q }, keyU: null, keyLen: 0, keyKeys: null, lastErr: 0, memo: {}, stuck: null, keyed: false, spinA: null, openA: null, moved: false, place: null, keysPlayed: false };
}
/** KEY_SHADOW: the shadow's points (m, body frame): { root, bend, end }. env: as keyShadowStep. Pure. */
export function keyShadowPoints(sh, env) {
  const sg = env.asDrawn({ ...env.base, ...sh.q });
  return { root: env.limbPoint(env.rig, sg, sh.limb, 'root').map(v => v / 1000), bend: env.limbPoint(env.rig, sg, sh.limb, 'bend').map(v => v / 1000), end: env.limbPoint(env.rig, sg, sh.limb, 'end').map(v => v / 1000) };
}
/** 8 December 2026 (a limb is never stuck: a straight leg stretched back and across did not answer S). A frame of
 * the keys cuts the solve's answer back by scaling the joints' change, and takes the cut-back move only when it still
 * goes the keys' way (keyMoveCut: a move more than LIMB_KEYS.view keyFarDeg, 85 degrees, off the way waits). On a
 * straight limb that is drawn in toward its own root this cannot hold: the end comes nearer only as the elbow or knee
 * bends, by the square of the bend, while what the bend swings the end aside grows in step with it. So a small share of
 * an answer that as a whole goes the keys' way is almost all sideways (88 degrees off), was refused on every frame,
 * and the key waited for good: the leg straight, back and across at the end of both hip ranges, where, since the legs
 * start turned inward, the hip cannot take the knee's swing back. Such a share is now taken: after a few frames the
 * knee is bent enough for the keys' own rule.
 * straightDeg: how far from straight the elbow or knee may be for this (from 6 degrees of knee the cut-back move goes
 * the keys' way by itself); inCos: the keys' way counts as drawing the limb in when it points at the root within this
 * cosine (S alone; S with A or D does not); inShare: the least part of the move that must go toward the root (so a
 * move that only slides aside still waits); most: the longest such move, as a share of the keys' own step (the same as
 * the sideways part the keys' rule allows a move far off the way, LIMB_KEYS.view keyLatFar). Behaviour choices. */
export const KEY_STRAIGHT_IN = Object.freeze({ on: true, straightDeg: 10, inCos: 0.98, inShare: 0.02, most: 0.5 });
/** KEY_STRAIGHT_IN: the share (0 .. 1) of a cut-back move `move` (m) of a limb's end that a frame of the keys still
 * takes although keyMoveCut refused it: more than 0 only when the limb's elbow or knee is within straightDeg of
 * straight (`bendDeg`: its angle from straight, degrees), the keys' way `way` (m) draws the end (`end`, m) in toward
 * the root (`root`, m), and at least inShare of the move goes toward the root; then 1, or less where the move is longer
 * than `most` x the way. Pure. */
export function keyStraightIn(root, end, bendDeg, move, way, K = KEY_STRAIGHT_IN) {
  if (!K || !K.on || !root || !end || !move || !way || !(Math.abs(bendDeg) <= K.straightDeg)) return 0;
  const wl = len(way), ml = len(move), toRoot = sub(root, end), rl = len(toRoot);
  if (!(wl > 1e-9) || !(ml > 1e-9) || !(rl > 1e-6)) return 0;
  if (!(shDot(way, toRoot) >= K.inCos * wl * rl)) return 0; // (the keys do not draw the limb straight in)
  if (!(shDot(move, toRoot) >= K.inShare * ml * rl)) return 0; // (the move slides aside or takes the end away)
  return Math.min(1, K.most * wl / ml);
}
/** 13 December 2026 (a limb is never stuck: after S and A, the left leg raised about 69 degrees, out 43 and the knee
 * bent to its end answered neither D nor A, for good, until W; the right leg the same after S and D). With the hip
 * turned inward (the limb turn's inward end, or a drag across the leg) the foot of a raised, bent leg can lie in the
 * plane of the hip's two axes, lift and sideways: both then move the foot along one line, and every answer of the solve
 * goes along it, more than keyFarDeg off a sideways key's way, so the keys' cut refused every frame. KEY_HIP_TURN: a
 * frame of A or D (alone or with W or S) on a leg whose answer is refused, or changes no joint by HOLD_LIGHT minDeg (a
 * move too small for the hold to take), is asked once more with the hip's own turn (the chain's dial
 * joint) in the solve, which joins the step only while the two root columns lie within parallelDeg of one line
 * (ns-grasp solveLimb `turn`), at `weight`, and only to turn the hip outward (its turn counts outward positive on both
 * sides): outward opens the columns, and an inward turn took A on past the end of the hip's sideways range by turning
 * the thigh in until its drawn turn met its end, where D was then stuck as before. The answer is then cut by the keys'
 * rule as any other. Elsewhere, and on every frame whose answer is taken, nothing changes. Behaviour choices; on false:
 * the keys as before.
 * 13 December 2026, later (no movement is permanent: the turn the keys added stayed until Reset body, 1.3 to 3.8 degrees
 * after D held 1.2 s in the game, up to 13.8 with the trunk bending at the same time, and in the key shadow up to 23.8
 * after a drag had turned the hip inward, undoing about 60 % of that drag):
 *   mostDeg   the keys turn the hip at most this far outward of where the player or the limb turn left it (`from`; the
 *             solve's turn.most), over every hold until the turn is back there. A single key held from a stall pose
 *             needed at most 10.5 to 11 (a drag had turned the hip to its inward end, the leg raised, out 45 and the
 *             knee at its end); but S and the inward key held together can spend the turn before the leg comes to the
 *             stall, and with 12 the inward key then moved nothing in 3 of 3000 random key sequences (the right leg
 *             after such a drag), with 16 in none. A limb is never stuck, and the turn goes back anyway: 16.
 *   back      the turn the keys added goes back toward `from` (keyHipTurnBack) once A and D are let go on that leg, or
 *             while one is held and the hip's two columns stand more than freeDeg apart, at backDegS degrees a second:
 *             the foot of the bent leg, about 0.4 m from the thigh's line, then moves about 70 mm a second, an eighth of
 *             the keys' pace, which reads as the leg settling rather than as a move of the keys, and the most the keys
 *             may add is back in 1.6 s. Never so far that the columns come within parallelDeg of one line, where the
 *             stall would return: there the turn is held (a leg already standing so keeps the turn the keys left) until
 *             the leg is moved away from that pose; the leg's own way out, not a placing.
 *             false: the turn stays until Reset body, as before. */
export const KEY_HIP_TURN = Object.freeze({ on: true, parallelDeg: 20, weight: 1, mostDeg: 16, back: true, backDegS: 10, freeDeg: 25 });
/** KEY_HIP_TURN: the solve's `turn` for a chain (ns-grasp LIMB_CHAIN[limb]): a leg (a dial joint and no `spin`) while the
 * rule is on; else null. from: where the player or the limb turn left the hip's turn (degrees); with it the turn holds
 * `most`, mostDeg outward of it. Pure. */
export function keyHipTurn(chain, K = KEY_HIP_TURN, from = NaN) {
  return K && K.on && chain && !chain.spin && chain.dial && typeof chain.dial.joint === 'string' ? { joint: chain.dial.joint, parallelDeg: K.parallelDeg, weight: K.weight, sign: 1, ...(Number.isFinite(from) && Number.isFinite(K.mostDeg) ? { most: from + K.mostDeg } : {}) } : null;
}
/** KEY_HIP_TURN back: one frame of the turn the keys added going back. now: the hip's turn (degrees); from: where the
 * player or the limb turn left it; dt: the frame (s); held: A or D is held on this leg; apartAt(v) -> how far apart the
 * hip's two columns stand (degrees to one line, ns-grasp limbRootApartDeg) with the turn at v and the rest of the leg
 * as it is. Returns { to (the turn after this frame; `now` while it stays), done (back at `from`, or the rule is off: the
 * record ends) }. Pure apart from apartAt. */
export function keyHipTurnBack({ now, from, dt, held = false, apartAt }, K = KEY_HIP_TURN) {
  if (!K || !K.on || !Number.isFinite(now) || !Number.isFinite(from) || Math.abs(from - now) < 1e-6) return { to: Number.isFinite(from) && Math.abs(from - now) < 1e-6 ? from : now, done: true };
  if (!K.back || !(dt > 0) || typeof apartAt !== 'function') return { to: now, done: false };
  if (held && !(apartAt(now) > K.freeDeg)) return { to: now, done: false }; // (the key that needs it is still held near the stall)
  const left = Math.abs(from - now), step = K.backDegS * dt, to = step >= left - 1e-6 ? from : now + Math.sign(from - now) * step;
  if (!(apartAt(to) > K.parallelDeg)) return { to: now, done: false }; // (the stall would return: the turn is held)
  return { to, done: to === from };
}
/** KEY_HIP_TURN back on the key shadow: one frame of its record sh.hipBack ({ joint, from }, the shadow's own turn at
 * sh.q[joint]); env.rootApart: ns-grasp limbRootApartDeg (without it the turn stays). Changes sh. */
function shadowHipBack(sh, ax, dt, env) {
  const rec = sh.hipBack, id = rec.joint;
  if (typeof env.rootApart !== 'function' || !Number.isFinite(sh.q[id])) return;
  const apartAt = v => env.rootApart({ rig: env.rig, segmentsFor: env.asDrawn, targets: { ...env.base, ...sh.q, [id]: v }, limb: sh.limb, limits: env.limits, project: env.project, opts: env.opts.track });
  const st = keyHipTurnBack({ now: sh.q[id], from: rec.from, dt: Math.min(Math.max(dt, 0), env.maxDt || 0.1), held: ax !== 0, apartAt });
  sh.q[id] = st.to;
  if (st.done) sh.hipBack = null;
}
/** KEY_HIP_TURN: whether an answer `t` ({ joints }, or null: refused) changes a joint of `q` (degrees by joint) by
 * HOLD_LIGHT minDeg or more, the least change the hold takes as a move. Pure. */
export function keyAnswerMoves(t, q) {
  if (!t || !t.joints) return false;
  for (const id of Object.keys(t.joints)) if (Number.isFinite(t.joints[id]) && Number.isFinite(q[id]) && Math.abs(t.joints[id] - q[id]) >= HOLD_LIGHT.minDeg) return true;
  return false;
}
/** 9 December 2026 (the keys on the folded right arm, whose upper arm starts turned inward). KEY_SWING_END: D held on
 * the folded arm raised forward and across the chest lifted it over the head: from raise 75 (sideways -43.5, elbow 145,
 * turn -15) 3 s of D ended at raise 161, the upper arm pointing almost straight up. D swings a folded limb as one piece
 * about its root (LIMB_PACE swing), until the upper segment points along the body's side. The solve has the
 * shoulder's raise and sideways lift for that swing and not the upper arm's own turn, so with the upper arm turned
 * inward it cannot bring it all the way to the side: the upper arm came to 0.89 along the body's right, the swing went
 * on asking, and the solve answered by raising the upper arm instead, on up over the head. (From other poses the same
 * frames swung the arm on round to the back, or wobbled it at the side by up to 64 mm.) Now a swing frame of D (the key
 * that takes the limb away from the body's middle) on a folded limb is D's end when its answer lifts the upper
 * segment above the level while less than `share` of the segment's move goes out toward the side (keySwingRises):
 * nothing moves, and the frame does not fall back to the turn of the shoulder-to-hand line, which lifts the arm the
 * same way. A swing that raises a hanging arm toward the level, or one that goes out to the side, is taken as before.
 * share: the least part of the upper segment's move that must go along the arc toward the side; upMin: the up share
 * above which a rise counts (0: the level). Behaviour choices. on false: the keys as before. */
export const KEY_SWING_END = Object.freeze({ on: true, share: 0.5, upMin: 0 });
/** KEY_SWING_END: whether a swing frame of the outward key (ax: +1 D, -1 A; the key that takes the limb away from
 * the body's middle) is the swing's end: from `root` (m) the bend point went from `bend0` to `bend1` (m), the upper
 * segment's share along `bodyUp` (unit) rose and ends above K.upMin, and less than K.share of the change of its
 * direction goes along the arc toward the body's side (bodyRight: unit, the body's right; D's side, A's the other).
 * False when the rule is off or there is nothing to judge. Pure. */
export function keySwingRises(root, bend0, bend1, bodyRight, bodyUp, ax, K = KEY_SWING_END) {
  if (!K || !K.on || !root || !bend0 || !bend1 || !bodyRight || !bodyUp || !ax) return false;
  const a = sub(bend0, root), b = sub(bend1, root), al = len(a), bl = len(b);
  if (!(al > 1e-6) || !(bl > 1e-6)) return false;
  const sg = ax > 0 ? 1 : -1, u0 = [a[0] / al, a[1] / al, a[2] / al], u1 = [b[0] / bl, b[1] / bl, b[2] / bl];
  const z0 = shDot(u0, bodyUp), z1 = shDot(u1, bodyUp);
  if (!(z1 > z0 + 1e-6) || !(z1 > K.upMin)) return false; // (not lifted above the level: the swing as before)
  const d0 = sg * shDot(u0, bodyRight), tl = Math.sqrt(Math.max(0, 1 - d0 * d0)), du = len(sub(u1, u0));
  if (!(du > 1e-7) || !(tl > 1e-3)) return false;
  return sg * shDot(u1, bodyRight) - d0 < K.share * tl * du;
}
/** 9 December 2026 (the keys on the folded right arm, whose upper arm starts turned inward). KEY_WAY_BACK: after S and
 * A, D did not bring the hand back: after 1 s of A, 76 mm from where S had left it. At the trunk A turns the upper arm
 * about its length (LIMB_ACROSS) only on frames that keep the hand out of the trunk; on the others the swing and the
 * turn of the line lift the upper arm forward and in, so the hand climbs over the chest. D turned the upper arm back
 * and closed the elbow (LIMB_ACROSS back) but left that lift, and then swung the arm out from the higher place. Now the
 * frames A alone takes on a limb that was folded when they began and that has the upper arm's turn (the right arm, not
 * a leg) are kept (keyTrailAdd: the joints before each frame and the time it took), and D alone goes back through
 * them, one kept frame for each frame of the same length, while the limb still stands where they left it (keyTrailBack; anything else that moves the limb ends the record, as it ends
 * LIMB_ACROSS's records). The way back is A's way, so it passes nowhere A's frames, each tested against the trunk, did
 * not; at its beginning D goes on as before. Every frame of A keeps its own time, also one that moved the hand very
 * little: the hand of the folded arm lies near the shoulder, and A can turn the whole upper arm about the shoulder while
 * the hand creeps. Such frames were first joined into the frame before them and gone back through in one frame: the
 * elbow jumped (89 mm in one frame of D after S and half a second of A, where A had moved it 5 mm a frame; up to 239 mm
 * from other places), and with their time left out D was back early and swung on past where S had left the hand.
 * Frames of A that move nothing (refused, or at a stop) are counted (keyTrailStill), and the next frame of A that
 * moves is kept with their time as well as its own, up to `stillS` of it: where A stopped and went on frame by frame,
 * D held as long was back that much early and swung on (95 mm past where S had left the hand after 1 s of A, from the
 * arm raised 75 and turned in 40); D now goes back through those frames more slowly instead. Still frames after A's
 * last move (A held on at its end) are not kept: D sets off from there at once, at A's own pace. (Added to the last
 * kept frame instead, they made D's first tenth of a second creep: the hand 2 mm in six frames.)
 * sameDeg: how near the joints must be to where the record left them (degrees, as LIMB_ACROSS tests its records);
 * most: the most frames kept (a longer way starts again from where it stands); stillS: the most time of still frames
 * kept with one frame (s); settleMm: the most the hand or the elbow may settle on the frame the key is let go with the
 * record kept (mm, keyTrailSettle). Behaviour choices. on false: the keys as before. */
export const KEY_WAY_BACK = Object.freeze({ on: true, sameDeg: 0.05, most: 4000, stillS: 0.15, settleMm: 15 });
const trailSame = (at, q, K) => Boolean(at && q) && Object.keys(at).every(id => Number.isFinite(q[id]) && Math.abs(at[id] - q[id]) < K.sameDeg);
/** KEY_WAY_BACK: the record of A's way with one more frame. The limb's joints went from `before` to `after` (degrees
 * by joint: the chain's own and its turn) on a frame of A alone; stepM: the keys' step of that frame (m: its time);
 * folded: whether the limb was folded when the frame began; recs: { spinA, openA }, LIMB_ACROSS's records as they
 * stood before the frame. A record `trail` (null, or what this
 * returned) goes on only while the limb still stands where it left it and has fewer than K.most frames; otherwise a
 * new one starts with this frame, and only on a folded limb (else null). Returns { at, top, n, part } (the frames a
 * list, newest first: { q, step, spinA, openA, prev }; part: how much of the newest frame's step is still to go back
 * through; the still frames counted since, `still`, are taken into the next frame), or null when the rule is off. Pure. */
export function keyTrailAdd(trail, before, after, { stepM = 0, folded = false, recs = null } = {}, K = KEY_WAY_BACK) {
  if (!K || !K.on || !before || !after || !(stepM > 0)) return null;
  const on = Boolean(trail && trail.top && trail.n < K.most && trailSame(trail.at, before, K));
  if (!on && !folded) return null;
  // (a frame partly gone back through stays as far as it was gone back: its own start is where the limb stands now)
  const prev = on ? (trail.part < trail.top.step - 1e-12 ? { ...trail.top, step: trail.part } : trail.top) : null;
  const step = stepM + (on && trail.still > 0 ? trail.still : 0); // (with the still frames of A just before it)
  const top = { q: { ...before }, step, spinA: (recs && recs.spinA) || null, openA: (recs && recs.openA) || null, prev };
  return { at: { ...after }, top, n: (on ? trail.n : 0) + 1, part: step };
}
/** KEY_WAY_BACK: a frame of A alone that moved nothing: its time (the keys' step stepM, m) is counted in the record
 * `trail` (trail.still), while the limb still stands where the record left it (joints `q`, degrees by joint), up to
 * K.stillS seconds at the keys' pace speedMps (m/s); keyTrailAdd takes it into the next frame of A that moves, and the
 * way back (keyTrailBack) leaves it out. Returns the record (the same one when nothing is counted; null stays null).
 * Pure. */
export function keyTrailStill(trail, q, stepM, speedMps, K = KEY_WAY_BACK) {
  if (!K || !K.on || !trail || !trail.top || !q || !(stepM > 0) || !(speedMps > 0) || !trailSame(trail.at, q, K)) return trail || null;
  const still = Math.min((trail.still || 0) + stepM, K.stillS * speedMps);
  return still > (trail.still || 0) + 1e-12 ? { ...trail, still } : trail;
}
/** KEY_WAY_BACK settle (12 December 2026): on the frame the key is let go, the hold takes for its place the point where
 * the hand stands, put out of the trunk's keep-out (LIMB_PACE releaseStops). At the trunk A's last frames can leave the
 * hand a little within the keep-out, and that frame then settled the arm (the place 1.6 mm out; the hand or the elbow
 * up to 5.5 mm), a move the record took for one made by something else: it was ended, and D swung the arm out from
 * where A had left it instead of going back (in the game, after S and A held 1 s, D held as long ended 75 to 77 mm from
 * where S had left the hand on 4 runs of 15: the settle passes the hold's own least gap of 1.5 mm only on some frames
 * of release). A settle of both the hand and the elbow under K.settleMm on that frame is now kept as one more frame of
 * the record, its step the larger of the two moves, so that D goes back through it at the keys' pace before A's own
 * frames; a larger move ends the record, as any other move does. trail: the record; before, after: the joints
 * (degrees by joint) before and after the frame; moveMm: the larger of the hand's and the elbow's move on it (mm);
 * recs: { spinA, openA }, LIMB_ACROSS's records as they stood before it. Returns the record, or null when it ends.
 * Pure. */
export function keyTrailSettle(trail, before, after, moveMm, recs = null, K = KEY_WAY_BACK) {
  if (!K || !K.on || !trail || !trail.top || !before || !after || !(moveMm >= 0 && moveMm <= K.settleMm) || !trailSame(trail.at, before, K)) return null;
  const prev = trail.part < trail.top.step - 1e-12 ? { ...trail.top, step: trail.part } : trail.top;
  const step = Math.max(moveMm / 1000, 1e-6);
  const top = { q: { ...before }, step, spinA: (recs && recs.spinA) || null, openA: (recs && recs.openA) || null, prev };
  return { ...trail, at: { ...after }, top, n: trail.n + 1, part: step };
}
/** KEY_WAY_BACK: a frame of the way back: from the joints `q` (degrees by joint) through the record `trail` by the
 * keys' step `stepM` (m): whole kept frames while their steps fit, and a share of the next one. null when the rule is
 * off, there is no record, or the limb no longer stands where the record left it; else { q (the joints to take),
 * trail (what is left of the record with these joints taken; null at its beginning), spinA, openA (LIMB_ACROSS's
 * records to keep with them; undefined: as they are) }. Pure. */
export function keyTrailBack(trail, q, stepM, K = KEY_WAY_BACK) {
  if (!K || !K.on || !trail || !trail.top || !q || !(stepM > 0) || !trailSame(trail.at, q, K)) return null;
  let top = trail.top, n = trail.n, part = Math.min(trail.part, top.step), left = stepM, recs = {};
  const at = {}; for (const id of Object.keys(trail.at)) at[id] = q[id];
  while (top && left > 1e-12) {
    if (part <= left + 1e-12) {
      for (const id of Object.keys(at)) at[id] = top.q[id];
      recs = { spinA: top.spinA, openA: top.openA };
      left -= part; top = top.prev; n -= 1; part = top ? top.step : 0;
    } else {
      const f = left / part;
      for (const id of Object.keys(at)) at[id] += (top.q[id] - at[id]) * f;
      part -= left; left = 0;
    }
  }
  return { q: at, trail: top ? { at: { ...at }, top, n, part } : null, ...recs };
}
/** 9 December 2026 (a limb is never stuck: W waited for as long as it was held after S). While keys are held the place
 * asked of the limb's end is kept as a line from the root, a direction and a length (the hold's keyU and keyLen, and
 * the shadow's): with W or S alone the direction is the one the keys began with, so that the place stays on one line
 * however far the end lags the solve. The line ended only on a frame with no key. S let go and W pressed between two
 * frames kept S's line for W. Where S had drawn the end in along an arc that left its line (a leg lifted high or
 * stretched back, the right arm out at the side: 21 to 56 degrees off it after S held 1 s), W's step out along that
 * line, asked from where the end stood, was more than 85 degrees off W's own way and refused on every frame, and the
 * place never left the line: W moved nothing for as long as it was held. In the game this happens when the keys change
 * on a frame that takes its keys from the frame's end (while something else in the body moves, such as a movement
 * started from the brain); a frame that replays the keys' timing has a moment with no key, or both, in between.
 * Now the line belongs to the keys it was made with: on a frame on which one of them is no longer held, let go or
 * changed for its opposite, the line ends as on a frame with no key, and the keys held start their own from where the
 * end is. A key held on keeps its line, so W or S held alone still keeps to one line, and so does a key added to a held
 * one (S, then S with A). keys: [ax, az] of the frame the line was last made on (null or undefined: none); ax, az: this
 * frame's; each axis counts by its sign. Returns true when the line ends. Pure. on false: the line goes on through a
 * change of keys, as before. */
export const KEY_LINE_KEYS = Object.freeze({ on: true });
export function keyLineEnds(keys, ax, az, K = KEY_LINE_KEYS) {
  if (!K || !K.on || !Array.isArray(keys)) return false;
  // (by the key, not its strength: a gamepad's stick gives the keys' axes in between -1 and 1, changing every frame)
  return (keys[0] !== 0 && Math.sign(ax) !== Math.sign(keys[0])) || (keys[1] !== 0 && Math.sign(az) !== Math.sign(keys[1]));
}
/**
 * 13 December 2026. KEY_SWING_BACK: A on the folded right arm swings it across the chest (limbSwingMove). Where the
 * swing's answer is refused (at the trunk, or off A's way), the frame falls back to the turn of the shoulder-to-hand
 * line, so that A still brings the folded arm across. At the trunk that turn's answer could take the hand straight back
 * the way the swing goes, 3 to 5 mm, and the next frames' swing took it on again: A held there went back and forth, by
 * up to 13 mm, while the hand crept on round the trunk, and D, going back along A's kept frames (KEY_WAY_BACK), did the
 * same. Now the turn's answer is not taken where its move is more than backDeg from the swing's own way: the hand stays
 * where the swing left it, and A held on there moves nothing more. A turn's answer that goes across the swing's way or
 * along it is taken as before (the folded arm raised overhead, brought down and across by it, 112 degrees off the
 * swing's way). mv: the answer's move of the end; way: the swing's way this frame (any units). Returns true when the
 * answer goes back. Pure. on false: taken as before.
 */
export const KEY_SWING_BACK = Object.freeze({ on: true, backDeg: 135 });
export function keySwingGoesBack(mv, way, K = KEY_SWING_BACK) {
  if (!K || !K.on || !Array.isArray(mv) || !Array.isArray(way)) return false;
  const ml = Math.hypot(mv[0], mv[1], mv[2]), wl = Math.hypot(way[0], way[1], way[2]);
  if (!(ml > 1e-9) || !(wl > 1e-9)) return false;
  return mv[0] * way[0] + mv[1] * way[1] + mv[2] * way[2] < ml * wl * Math.cos(K.backDeg * Math.PI / 180);
}
/**
 * 13 December 2026 (a limb is never stuck). KEY_LINE_GIVES: with W or S held alone the place asked of the end stays on
 * the keys' line from the root (section 145), so that the line does not drift with the solve's error. Where the limb
 * cannot keep its end on that line (a leg near its full stretch or stretched back with the knee bent, the right arm
 * reaching out or drawn in with the elbow bent: the knee or elbow opens or closes along an arc that leaves the line),
 * the place lay to one side of the end, the keys' cut refused every answer as off the keys' way, and the key moved
 * nothing for as long as it was held, though the same key let go and pressed again went on at once, its new line
 * starting from the end. Now, from the second frame in a row on which W or S alone moved nothing, the line ends as on a
 * frame with no key while the knee or elbow can still open for W or close for S: the place is put on the end, and the
 * next frame starts a new line along the end's own direction, as the key pressed again does. A single still frame
 * between frames that move keeps the line, so the line still does not follow the solve's error while the limb moves;
 * and at the key's own end (the knee or elbow within roomDeg of straight for W, of its full bend for S), where the end
 * can come no further out or in, the line holds and the limb stays still: a new line there only let the solve slide the
 * end round the root, a folded arm's hand creeping on round the shoulder under a held S. n: frames in a row on which W
 * or S alone moved nothing, this one included (the hold's and the shadow's keyStillFrames); ax, az: this frame's keys;
 * bend: the knee's or elbow's angle (degrees); range: its range [a, b] (the end nearer 0 is straight). Returns true when
 * the line ends. Pure. on false: the line holds while the key is held, as before.
 */
export const KEY_LINE_GIVES = Object.freeze({ on: true, frames: 2, roomDeg: 1 });
export function keyLineGives(n, ax, az, bend, range, K = KEY_LINE_GIVES) {
  if (!K || !K.on || ax !== 0 || az === 0 || !(n >= K.frames) || !Number.isFinite(bend) || !Array.isArray(range)) return false;
  const straight = Math.abs(range[0]) <= Math.abs(range[1]) ? range[0] : range[1], full = straight === range[0] ? range[1] : range[0];
  return Math.abs((az > 0 ? straight : full) - bend) > K.roomDeg;
}
/**
 * KEY_SHADOW: one frame of the keys (ax: +1 D, -1 A; az: +1 W, -1 S; dt s) on the shadow, as the view's hold plays a
 * frame of the keys on a body limb at rest (ns-app stepLimbHoldCore); a frame with no key ends the keys' line (the place
 * put on the end: LIMB_PACE releaseStops). env: { rig, chain (ns-grasp LIMB_CHAIN[limb]), base (the rest of the body's
 * angles, the trunk at rest), asDrawn(angles) -> segments, limbPoint, solveLimb, limits (holdLimits), project, opts:
 * { follow, track } (the solve's options), keyMove (limbKeyMove), keyFollow (limbKeyFollow), keyCut (keyMoveCut),
 * speedMps, leadM, maxDt, keepOut(angles, p m) -> m inside the trunk (an arm; optional) }. Returns a new shadow
 * (moved: whether this frame moved it). Pure apart from env's functions.
 */
export function keyShadowStep(sh0, ax, az, dt, env) {
  const sh = { ...sh0, q: { ...sh0.q }, moved: false };
  if (sh.hipBack) shadowHipBack(sh, ax, dt, env); // (13 December 2026, KEY_HIP_TURN back: on every frame, keys or none)
  if (!ax && !az) { if (sh.keyed) { sh.keyU = null; sh.keyLen = 0; sh.keyed = false; } return sh; }
  if (sh.keyU && keyLineEnds(sh.keyKeys, ax, az)) { sh.keyU = null; sh.keyLen = 0; } // (KEY_LINE_KEYS: a key the line was made with is no longer held)
  sh.keysPlayed = true; // (LIMBS5 pass 4, KEY_SHADOW homeOnLook false: placeHome is due from now on)
  const limb = sh.limb, c = env.chain, pace = paceFor(limb), right = [-1, 0, 0];
  const full = q => ({ ...env.base, ...q });
  const ptsOf = q => { const sg = env.asDrawn(full(q)); return { sg, root: env.limbPoint(env.rig, sg, limb, 'root').map(v => v / 1000), bend: env.limbPoint(env.rig, sg, limb, 'bend').map(v => v / 1000), end: env.limbPoint(env.rig, sg, limb, 'end').map(v => v / 1000) }; };
  const sp = env.speedMps * Math.min(Math.max(dt, 0), env.maxDt || 0.1), lead = env.leadM;
  const P0 = ptsOf(sh.q), root = P0.root, end = P0.end, pts = { root, bend: P0.bend, end };
  const keepOut = typeof env.keepOut === 'function' ? p => env.keepOut(full(sh.q), p) : null;
  const folded = LIMB_PACE.on && ax !== 0 && az === 0 && limbFolded(pts, pace);
  let joints = null, acrossEnd = false;
  // (9 December 2026, KEY_WAY_BACK: D alone after A goes back through A's kept frames first)
  const across = c.side === 'right' ? ax < 0 : ax > 0, ids = [...c.joints, ...(c.spin ? [c.spin.joint] : [])], qBefore = { ...sh.q }, recsBefore = { spinA: sh.spinA, openA: sh.openA };
  let back = null;
  if (sh.trail && ax !== 0 && az === 0 && !across) {
    back = keyTrailBack(sh.trail, sh.q, sp);
    if (back) { joints = back.q; if (back.spinA !== undefined) sh.spinA = back.spinA; if (back.openA !== undefined) sh.openA = back.openA; }
  }
  // (LIMB_ACROSS: A on a folded limb with a `spin` joint turns it first, then opens the elbow (open); D undoes the opening,
  // then the turn: acrossStep)
  if (!joints && folded && c.spin && LIMB_ACROSS.on) {
    const way0 = sub(env.keyMove(end, root, right, ax, 0, sp), end);
    const st = acrossStep({ q: sh.q, chain: c, across, way: way0, wayLevel: [right[0] * ax * sp, right[1] * ax * sp, right[2] * ax * sp], endAt: q => ptsOf(q).end, limits: env.limits, spinRec: sh.spinA, openRec: sh.openA });
    if (st && st.phase === 'end') acrossEnd = true;
    else if (st) {
      const id = st.id, v0 = sh.q[id];
      const q = env.project ? env.project(full({ ...sh.q, [id]: v0 + st.d })) : full({ ...sh.q, [id]: v0 + st.d }), js = {};
      for (const j of [...c.joints, c.spin.joint]) js[j] = q[j];
      const P1 = ptsOf({ ...sh.q, ...js }), fol = env.keyFollow(end, P1.end, st.way);
      const ok = fol.take && fol.share > 0.999 && limbPaceShare(pts, { root, bend: P1.bend, end: P1.end }, sp, pace) > 0.999 && Math.abs(js[id] - v0) > 1e-3
        && !(keepOut && keepOut(P1.end) > keepOut(end) + 1e-3);
      if (ok) {
        joints = js;
        const rec = st.back && Math.abs(js[id] - st.from) < 0.05 ? null : { from: st.from, last: js[id] };
        if (st.phase === 'open') sh.openA = rec; else sh.spinA = rec;
      }
    }
  }
  let T = acrossEnd ? end.slice() : null;
  if (!joints && !acrossEnd) {
    const from = sh.keyU ? [root[0] + sh.keyU[0] * sh.keyLen, root[1] + sh.keyU[1] * sh.keyLen, root[2] + sh.keyU[2] * sh.keyLen] : end;
    const swingOf = p => (folded ? limbSwingMove(pts, p, right, ax, sp, pace) : null);
    const classic = p => env.keyMove(p, root, right, ax, az, sp);
    T = swingOf(from) || classic(from);
    if (keepOut && keepOut(T) > keepOut(from) + 5e-4) T = end.slice(); // (an arm's key into the trunk moves nothing: no slide here)
    const gap = len(sub(T, end));
    if (gap > 0.0015) { // (a frame of the keys always solves: the hold's 'stuck' place is for still frames)
      const solve = (t, memo, track, turn = null) => env.solveLimb({ rig: env.rig, segmentsFor: env.asDrawn, targets: full(sh.q), limb, targetMm: t.map(v => v * 1000), limits: env.limits, opts: track ? env.opts.track : env.opts.follow, project: env.project, memo, spin: Boolean(c.spin), turn });
      const take = (rs, way) => {
        const paceOf = (eM, bM) => limbPaceShare(pts, { root, bend: bM, end: eM }, sp, pace);
        const e0 = rs.endMm.map(v => v / 1000), fol = env.keyFollow(end, e0, way);
        if (!fol.take) return null;
        let out = { joints: rs.joints, end: e0, bend: rs.bendMm ? rs.bendMm.map(v => v / 1000) : null, folded: rs.folded, errorMm: rs.errorMm };
        const p0 = out.bend ? paceOf(out.end, out.bend) : 1;
        if (fol.share < 1 || p0 < 1) {
          let share = Math.min(fol.share, p0);
          for (let pass = 0; pass < 4; pass++) {
            const q = { ...sh.q }; for (const id of Object.keys(rs.joints)) q[id] = sh.q[id] + (rs.joints[id] - sh.q[id]) * share;
            const qp = env.project ? env.project(full(q)) : full(q), js = {}; for (const id of Object.keys(rs.joints)) js[id] = qp[id];
            const P1 = ptsOf({ ...sh.q, ...js }), mv1 = sub(P1.end, end);
            let kEnd = env.keyCut(mv1, way);
            if (!(kEnd > 0)) kEnd = keyStraightIn(root, end, sh.q[c.bend], mv1, way); // (KEY_STRAIGHT_IN: a straight limb drawn in starts to bend)
            if (!(kEnd > 0)) return null;
            out = { ...out, joints: js, end: P1.end, bend: P1.bend };
            const k = Math.min(kEnd, paceOf(P1.end, P1.bend));
            if (!(k < 0.999)) break;
            share *= k;
          }
        }
        if (keepOut && keepOut(out.end) > keepOut(end) + 1e-3) return null;
        return out;
      };
      const swEnd = swingOf(end), way = sub(swEnd || classic(end), end);
      let t = take(solve(T, sh.memo, !(sh.lastErr < 12 && gap < 0.06)), way);
      // (9 December 2026, KEY_SWING_END: a swing of D that lifts the upper segment instead of taking it out is D's end;
      // no turn of the line then either)
      const swingEnd = Boolean(t && swEnd && !across && keySwingRises(root, P0.bend, t.bend || ptsOf({ ...sh.q, ...t.joints }).bend, right, [0, 0, 1], ax));
      if (swingEnd) t = null;
      if (!t && swEnd && !swingEnd) { // (the swing waits: the turn of the line for this frame)
        const w1 = sub(classic(end), end), wl = len(w1);
        if (wl > 1e-6) t = take(solve([end[0] + w1[0] * lead / wl, end[1] + w1[1] * lead / wl, end[2] + w1[2] * lead / wl], null, true), w1);
        if (t && across && c.spin && keySwingGoesBack(sub(t.end, end), way)) t = null; // (13 December 2026, KEY_SWING_BACK)
      }
      // (13 December 2026, KEY_HIP_TURN: a leg's answer to A or D that is refused, or too small to be a move, is asked again
      // with the hip's own turn)
      // (later: at most mostDeg outward of where the turn stood before the keys added any, sh.hipBack's from)
      const hipId = c.dial && c.dial.joint, hipFrom = sh.hipBack ? sh.hipBack.from : hipId ? full(sh.q)[hipId] : NaN;
      const turn = ax !== 0 && !swingEnd && !keyAnswerMoves(t, sh.q) ? keyHipTurn(c, KEY_HIP_TURN, hipFrom) : null;
      if (turn) {
        if (!Number.isFinite(sh.q[turn.joint])) sh.q[turn.joint] = full(sh.q)[turn.joint]; // (the shadow keeps the turn as its own from here)
        const r2 = solve(T, null, true, turn), t2 = r2 && r2.turned ? take(r2, way) : null;
        if (keyAnswerMoves(t2, sh.q)) { t = t2; if (!sh.hipBack) sh.hipBack = { joint: turn.joint, from: hipFrom }; }
      }
      if (t) {
        sh.lastErr = t.errorMm;
        const inner = t.folded === true && t.errorMm > lead * 1000 + 2;
        if (!inner) {
          let big = 0; for (const id of Object.keys(t.joints)) big = Math.max(big, Math.abs(t.joints[id] - sh.q[id]));
          if (big >= HOLD_LIGHT.minDeg) joints = t.joints; else T = end.slice();
        } else T = end.slice();
      } else T = end.slice();
    }
  }
  if (joints) {
    Object.assign(sh.q, joints); sh.moved = true;
    // (KEY_WAY_BACK: A alone keeps its frames, on a limb with an upper arm's turn (the right arm; not a leg); a frame of
    // the way back leaves what is left of the record; any other move ends it)
    if (back) sh.trail = back.trail;
    else if (across && az === 0 && c.spin) sh.trail = keyTrailAdd(sh.trail || null, Object.fromEntries(ids.map(id => [id, qBefore[id]])), Object.fromEntries(ids.map(id => [id, sh.q[id]])), { stepM: sp, folded, recs: recsBefore });
    else sh.trail = null;
    if (sh.spinA && c.spin && Number.isFinite(sh.q[c.spin.joint])) sh.spinA = { ...sh.spinA, last: sh.q[c.spin.joint] };
    if (sh.openA && Number.isFinite(sh.q[c.bend])) sh.openA = { ...sh.openA, last: sh.q[c.bend] };
  } else if (sh.trail && across && az === 0 && c.spin) sh.trail = keyTrailStill(sh.trail, sh.q, sp, env.speedMps); // (KEY_WAY_BACK: a frame of A that moved nothing)
  // (13 December 2026, KEY_LINE_GIVES: W or S alone moved nothing on this frame and the one before, short of its end: the
  // line ends)
  sh.keyStillFrames = !joints && ax === 0 && az !== 0 ? (sh0.keyStillFrames || 0) + 1 : 0;
  if (sh.keyU && keyLineGives(sh.keyStillFrames, ax, az, sh.q[c.bend], env.limits && env.limits[c.bend])) { sh.keyU = null; sh.keyLen = 0; T = end.slice(); }
  // (the keys' place: a direction from the root and a length, neither wound up beyond the end's own: as the hold keeps it)
  const end2 = sh.moved ? ptsOf(sh.q).end : end;
  const tp = T || end2, v = sub(tp, root), len0 = len(v);
  if (len0 > 1e-4) {
    let u = ax === 0 && sh.keyU ? sh.keyU : [v[0] / len0, v[1] / len0, v[2] / len0], L = len0;
    const e = sub(end2, root), en = len(e);
    if (en > 1e-4) {
      const eh = [e[0] / en, e[1] / en, e[2] / en], th = Math.acos(Math.max(-1, Math.min(1, shDot(u, eh)))), most = lead / Math.max(0.05, L);
      if (ax !== 0 && th > most) { const k = most / th, sn = Math.sin(th) || 1, a = Math.sin((1 - k) * th) / sn, b = Math.sin(k * th) / sn; u = [eh[0] * a + u[0] * b, eh[1] * a + u[1] * b, eh[2] * a + u[2] * b]; const un = len(u) || 1; u = [u[0] / un, u[1] / un, u[2] / un]; }
      const o = shDot(e, u); L = Math.max(o - lead, Math.min(o + lead, L));
    }
    sh.keyU = u; sh.keyLen = L; sh.keyKeys = [ax, az];
  }
  sh.keyed = true;
  return sh;
}
/** KEY_SHADOW: the look carried the limb this frame: the shadow's end is solved to `target` (m, body frame; where the
 * same look carries it at rest), from where it stands (env.opts.reach). Taken when the solve ends within waitMm of it;
 * otherwise the shadow waits (a limb carried beyond its reach waits). Returns a new shadow. Pure apart from env's. */
export function keyShadowCarry(sh0, target, env, o = KEY_SHADOW) {
  const sh = { ...sh0, q: { ...sh0.q }, moved: false, keyU: null, keyLen: 0, keyed: false, stuck: null };
  if (!target) return sh;
  const full = q => ({ ...env.base, ...q });
  const r = env.solveLimb({ rig: env.rig, segmentsFor: env.asDrawn, targets: full(sh.q), limb: sh.limb, targetMm: target.map(v => v * 1000), limits: env.limits, opts: env.opts.reach, project: env.project, memo: null });
  if (!(r && r.errorMm <= o.waitMm)) return sh;
  let big = 0; for (const id of Object.keys(r.joints)) big = Math.max(big, Math.abs(r.joints[id] - sh.q[id]));
  if (big >= HOLD_LIGHT.minDeg) { Object.assign(sh.q, r.joints); sh.moved = true; }
  return sh;
}
/**
 * KEY_SHADOW carryKeyed (23 November 2026, round r32, LIMBS5 pass 4): a frame of the keys (ax, az, dt s) on which the
 * look turned too, played on the shadow as the view's hold plays it on a body limb at rest (ns-app holdTarget and
 * stepLimbHoldCore): the place is where the look carries it (`target`, m, body frame), moved from there by the keys
 * (env.keyMove; a key that takes the end deeper into the trunk moves nothing), and solved to as on a frame of the look:
 * no keys' cut, no swing, no turn of the upper arm (the hold asks those only on frames of the keys alone); one solve
 * step while the shadow is following closely, else two. The keys' line starts again from that place (a direction from
 * the root and a length within leadM of the end's own way out), as the hold's does. Returns a new shadow (moved: whether
 * this frame moved it; keysPlayed). Pure apart from env's functions.
 */
export function keyShadowCarryKeys(sh0, target, ax, az, dt, env) {
  const sh = { ...sh0, q: { ...sh0.q }, moved: false, keysPlayed: true, keyed: true, stuck: null };
  if (!target || !(ax || az)) return sh;
  const full = q => ({ ...env.base, ...q });
  const P0 = keyShadowPoints(sh, env), root = P0.root, end = P0.end, lead = env.leadM;
  const sp = env.speedMps * Math.min(Math.max(dt, 0), env.maxDt || 0.1);
  let T = env.keyMove(target, root, [-1, 0, 0], ax, az, sp);
  if (typeof env.keepOut === 'function' && env.keepOut(full(sh.q), T) > env.keepOut(full(sh.q), target) + 5e-4) T = target.slice();
  const gap = len(sub(T, end));
  if (gap > 0.0015) {
    const r = env.solveLimb({ rig: env.rig, segmentsFor: env.asDrawn, targets: full(sh.q), limb: sh.limb, targetMm: T.map(v => v * 1000), limits: env.limits, opts: sh.lastErr < 12 && gap < 0.06 ? env.opts.follow : env.opts.track, project: env.project, memo: sh.memo });
    if (r) {
      sh.lastErr = r.errorMm;
      const inner = r.folded === true && r.errorMm > lead * 1000 + 2;
      let big = 0; for (const id of Object.keys(r.joints)) big = Math.max(big, Math.abs(r.joints[id] - sh.q[id]));
      if (!inner && big >= HOLD_LIGHT.minDeg) { Object.assign(sh.q, r.joints); sh.moved = true; }
    }
  }
  // (the keys' line from the carried place: as the hold keeps it on such a frame)
  const end2 = sh.moved ? keyShadowPoints(sh, env).end : end, v = sub(T, root), len0 = len(v);
  if (len0 > 1e-4) {
    let u = [v[0] / len0, v[1] / len0, v[2] / len0], L = len0;
    const e = sub(end2, root), en = len(e);
    if (en > 1e-4) {
      const eh = [e[0] / en, e[1] / en, e[2] / en], th = Math.acos(Math.max(-1, Math.min(1, shDot(u, eh)))), most = lead / Math.max(0.05, L);
      if (ax !== 0 && th > most) { const k = most / th, sn = Math.sin(th) || 1, a = Math.sin((1 - k) * th) / sn, b = Math.sin(k * th) / sn; u = [eh[0] * a + u[0] * b, eh[1] * a + u[1] * b, eh[2] * a + u[2] * b]; const un = len(u) || 1; u = [u[0] / un, u[1] / un, u[2] / un]; }
      const out = shDot(e, u); L = Math.max(out - lead, Math.min(out + lead, L));
    }
    sh.keyU = u; sh.keyLen = L; sh.keyKeys = [ax, az]; // (KEY_LINE_KEYS: the keys this line is made with, as the hold records them)
  }
  return sh;
}

/**
 * TRUNK_RIDE (23 November 2026, round r32, LIMBS5; a check of update 69: in ONE frame, 'Bend trunk forward' moved your
 * left hand 68 mm (with no bend, 0), and with the bend pressed again during its return the right arm 57.3 mm; nothing
 * may jump or flash). Measured at 60 frames a second on update 69: there is no one-frame switch. The trunk's
 * contraction is the jerk spring of every movement from the brain (ns-actions JOINT_LATCH: omega 21, zeta 0.26, a
 * hard contraction, with acceleration and inertia): the drawn trunk bend goes 0 to 35 degrees in six frames,
 * is thrown back to 27.7 and slams in again. Both shoulders go 9, 24, 34, 37, 37, 14 mm a frame. A limb the view does
 * not hold rides on the chest as one piece, so its end swings round on the lever of the arm: the left hand (another limb
 * chosen) 16, 44, 60, 68, 67, 26 mm a frame, its place beside the shoulder unchanged; the right arm likewise 64 mm with the
 * left arm chosen (the game starts so) and 57 mm in the second press. In the eye view the left hand fell from 43 to 12 %
 * of the picture's height in five frames. The chosen limb, held in the room, moves 2 to 4 mm a frame.
 * Now an arm the view does not hold FOLLOWS the place the trunk carries it to, as a hanging arm with weight trails a
 * jerked trunk: each frame its end goes toward that place by at most
 *   max(speedMps x the frame's time (15 mm at 60 frames a second), rootShare x how far the trunk moved its shoulder this
 *   frame + how far its own movement (a movement from the brain, a way back, a push) moved it this frame),
 * so the hand is never faster than 15 mm a frame, or than the trunk moves the shoulder it hangs from together with its
 * own movement where that is more; the rest of the swing comes after, at 15 mm a frame (about 0.1 m behind at most,
 * caught up in about ten frames). (Tried first: the step plus the own movement on top, max(15, shoulder) + own: during
 * the right arm's way back, HOLD_BODY holdArmBack, the catching up and the way back added to 19 to 23 mm a frame.) Only while the trunk's
 * own movement (a contraction, its return) is under way, or the end is still behind (the look's own bend of the trunk is
 * left as it was). A gap over snapMm (a reset of the body) is not followed: the end goes there at once. The place the
 * arm is kept at is never changed by this: only where it is drawn on the way.
 * 23 November 2026, round r32, LIMBS5 pass 2 (the independent check of the first pass, its blocker: at the rates
 * the game actually keeps while the body moves, 30 or 25 fps, or with uneven frames of 17-45 ms, one frame of a trunk
 * turn threw a hand 32-36 cm, where update 69 threw it 20-25 cm; and at frame 5-6 the hands lagged 236-276 mm and needed
 * 41-49 frames to catch up). In a trunk TURN the hand is carried about three times as far as its shoulder
 * (the hand is far from the spine the chest turns about; in a bend about 1.8 times), so a hand kept to its shoulder's
 * step falls far behind: at 30 frames a second 186 mm after two frames, and the snap (snapMm 300, meant for a reset of
 * the body) then put it at its place in ONE frame: 323 to 361 mm. Measured on update 69's rigid ride replayed through
 * the rule offline, largest one-frame step of the left hand / largest lag / last frame behind:
 *   rule                       60 fps turn       30 fps turn    uneven 17-45 ms   25 fps   20 fps   bend 60 fps
 *   rigid (update 69)          104 / 0           196            206               244      298      68
 *   first pass (snap 300)       33 / 280 / f69   331 (snap)     339 (snap)        326      339      37 / 117 / f10
 *   now                         42 / 232 / f14    87 / 220       97 / 231         101      122      37 / 105 / f9
 * Now: no snap at all. The end goes, each frame, at least max(speedMps x the frame's time, the shoulder's step and its own
 * movement as before, catchS: the share 1 - exp(-dt / catchS) of how far behind it is), so a long lag closes like a
 * weight on a spring, in about the same TIME at any frame rate; and it is never more than maxLagMm behind: above that it
 * moves just enough to stay at that lag (it speeds up, it never jumps the rest). speedMps 0.9 -> 1.5: on a trunk's
 * return the hand's place goes about 20 mm a frame, and at 15 mm a frame the hand trailed up to 70 mm all the way back.
 * doneMm 0.5 -> 2: the last 2 mm are taken at once (the right arm's solve stops a few frames sooner; nothing to see).
 * Tried and dropped: only the largest lag (maxLagMm 100 to 150 and nothing else; the 60 fps turn's step went back up to
 * 93 to 103 mm, close to the rigid 104); a follower with its own speed (a critically damped spring, smoothTime 0.06 to
 * 0.1 s; it built up speed and its steps reached the rigid ones, 102 to 107 mm at 60 frames a second). The reset of the
 * body and the display's rescue clear the follow's records outright (ns-app rideClear; the left hand's record goes with
 * the free hand's state), a teleport on purpose, not a distance test. snapMm: kept only for the old rule (catchS 0).
 *   on false: the arms ride the trunk as one piece (update 69). catchS 0 (and maxLagMm 0): the first pass's rule.
 * 23 November 2026, round r32, LIMBS5 pass 3 (the second check, case K3xT: the right arm chosen, "Turn trunk to the right"
 * pressed twice, then "Turn trunk to the left" at frame 12: for three frames the lag stayed at 243-249 mm, and past maxLagMm
 * (250 mm) a hand has to keep pace with its place, so no smoothing was left in this case: the left hand's
 * steps 31, 54, 95, 163, 107 mm against update 69's 97, 151, 181, 186). maxLagMm 250 -> 400: replayed offline on update
 * 69's own frames of that case, the largest step 173 -> 96 mm, the lag up to 400 mm for about two
 * frames. No other case measured comes near 250 mm (turns 182 to 228 mm at every frame rate), so they are unchanged. Tried:
 * a soft zone (half the excess taken from 250 to 400 or 500 mm): 120 to 130 mm.
 * A rule of this game's display (an arm with weight), not a measured movement.
 */
export const TRUNK_RIDE = Object.freeze({ on: true, speedMps: 1.5, rootShare: 1, catchS: 0.1, maxLagMm: 400, doneMm: 2, snapMm: 300, maxDt: 0.1, reachM: 1.3 });

/** TRUNK_RIDE reachM (LIMBS5 pass 2, the check's cost): the most a trunk movement of stepDeg degrees in one frame (the
 * largest change of any of its angles) can carry a hand (m): reachM, a generous distance from the lowest joint of the spine
 * to the hand, on that arc. A frame whose bound is within the follow's least step (speedMps x dt) cannot leave a caught-up
 * hand behind, so the right arm's follow takes no pose of the body on it (the trunk's slow return). Pure. */
export function rideCarryBoundM(stepDeg, o = TRUNK_RIDE) {
  return Math.abs(Number.isFinite(stepDeg) ? stepDeg : Infinity) * Math.PI / 180 * o.reachM;
}

/** TRUNK_RIDE: one frame of a riding end. prev: where it was drawn last frame, ride: where the trunk and its own movement
 * put it now (m); rootStepM: how far the trunk moved its root (shoulder) this frame; ownStepM: how far its own movement
 * moved it; dt: the frame's time (s). Returns { at (where to draw it), lagM (how far behind it stays), capM (this frame's
 * step), done (no lag left: at is ride) }. Never more than maxLagMm behind, and no snap (catchS > 0). Pure. */
export function rideFollow(prev, ride, { rootStepM = 0, ownStepM = 0, dt = 1 / 60 } = {}, o = TRUNK_RIDE) {
  const t = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), o.maxDt);
  let cap = Math.max(o.speedMps * t, o.rootShare * (Number.isFinite(rootStepM) ? rootStepM : 0) + (Number.isFinite(ownStepM) ? ownStepM : 0));
  if (!Array.isArray(prev) || !prev.every(Number.isFinite)) return { at: ride.slice(), lagM: 0, capM: cap, done: true };
  const d = sub(ride, prev), n = len(d);
  const springs = o.catchS > 0;
  if (springs) cap = Math.max(cap, n * (1 - Math.exp(-t / o.catchS)));
  if (springs && o.maxLagMm > 0 && n - cap > o.maxLagMm / 1000) cap = n - o.maxLagMm / 1000; // (speeds up; never the whole gap at once)
  if (n <= cap || n <= o.doneMm / 1000 || (!springs && n > o.snapMm / 1000)) return { at: ride.slice(), lagM: 0, capM: Math.min(cap, n), done: true };
  const k = cap / n;
  return { at: [prev[0] + d[0] * k, prev[1] + d[1] * k, prev[2] + d[2] * k], lagM: n - cap, capM: cap, done: false };
}
/** TRUNK_RIDE: the trunk's own offsets as a key (the activity's trunk bend, side bend and turn; the look's bend is not
 * among them): the follow runs on a frame on which this key changed, or while an end is behind. Pure. */
export function trunkRideKey(offsets) {
  if (!offsets) return '';
  const v = k => (Number.isFinite(offsets[k]) ? Math.round(offsets[k] * 1000) / 1000 : 0);
  return `${v('trunk_flex')}|${v('trunk_side')}|${v('trunk_rot')}`;
}
/**
 * TRUNK_RIDE: one frame of a body limb riding the trunk (ns-app: the right arm when the view does not hold it), drawn
 * only. rec: the last frame's record { lag, q (the limb's own angles then), at, root (m, world: its end as drawn and its
 * root) }, or null (then env.last() gives the same of the last pose drawn); T: this frame's drawn angles (all joints).
 * env: { rig, limb, ids (the limb's own joints that move its end), segmentsFor(angles) -> segments, limbPoint,
 * toWorld(mm) -> m, toBody(m) -> mm, solveLimb, limits, project, opts (the solve's), memo, dt, last(), ownOff (LIMBS5 pass
 * 2: this frame's change of its own angles is not counted as its own movement: the first frame after the view let it
 * go, whose angles jump from the hold's to the activity's; the check of the first pass: a right arm let go during a bend
 * jumped 58 to 64 mm in that frame) }. The end goes
 * toward where T puts it by rideFollow's step; while it is behind, the limb's solved joints (env.solveLimb, from T) draw
 * it there. Returns { T (the angles to draw: T itself when the end is not behind), rec }. Pure apart from env's.
 */
export function rideLimbStep(rec, T, env, o = TRUNK_RIDE) {
  const q = {}; for (const id of env.ids) if (Number.isFinite(T[id])) q[id] = T[id];
  const P = (sg, w) => env.toWorld(env.limbPoint(env.rig, sg, env.limb, w));
  const segs = env.segmentsFor(T), rideW = P(segs, 'end'), rootW = P(segs, 'root');
  const was = rec || env.last();
  const prevQ = was && was.q ? was.q : q;
  // (its own movement this frame: its own angles changed, the trunk as now)
  const ownMoved = !env.ownOff && env.ids.some(id => Math.abs((Number.isFinite(q[id]) ? q[id] : 0) - (Number.isFinite(prevQ[id]) ? prevQ[id] : 0)) > 1e-6);
  const rootStepM = was && Array.isArray(was.root) ? len(sub(rootW, was.root)) : 0, at0 = was ? was.at : null;
  // (LIMBS5 pass 2, the check's cost: the own movement's pose only when the step without it leaves the end behind)
  let f = rideFollow(at0, rideW, { rootStepM, ownStepM: 0, dt: env.dt }, o);
  if (!f.done && ownMoved) f = rideFollow(at0, rideW, { rootStepM, ownStepM: len(sub(rideW, P(env.segmentsFor({ ...T, ...prevQ }), 'end'))), dt: env.dt }, o);
  if (f.done) return { T, rec: { lag: false, q, at: rideW, root: rootW } };
  // (the solve goes on from the joints it drew last frame, so it has only this frame's step to make, not the whole lag;
  // LIMBS5 pass 2: tried one step instead of two while the last answer ended within 3 to 10 mm of its target, for the
  // check's cost: the drawn steps then went unevenly, 50, 37, 16, 24 mm instead of 40, 38, 26, 24 in a turn; not kept)
  const warm = rec && rec.lag && rec.solved ? rec.solved : null;
  const r = env.solveLimb({ rig: env.rig, segmentsFor: env.segmentsFor, targets: warm ? { ...T, ...warm } : T, limb: env.limb, targetMm: env.toBody(f.at), limits: env.limits, opts: env.opts, project: env.project, memo: env.memo, startSegments: warm ? null : segs });
  if (!r || !Array.isArray(r.endMm)) return { T, rec: { lag: false, q, at: rideW, root: rootW } };
  return { T: { ...T, ...r.joints }, rec: { lag: true, q, at: env.toWorld(r.endMm), root: rootW, solved: { ...r.joints } } };
}

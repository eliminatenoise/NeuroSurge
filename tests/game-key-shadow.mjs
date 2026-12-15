/** The key shadow set up as the game sets up its own (ns-app shadowEnv), for the unit tests that play the keys on the
 * game's body loaded from disk: the body as drawn (soft elbows and knees, the knee giving way under a high thigh), the
 * hold's ranges for the limb at the pose it starts from, the combined ranges, the solve's options, the keys' values,
 * and for the right arm the trunk keep-out (TRUNK_KEEP_OUT on the shadow's own pose). Without the keep-out a key could
 * take the hand through the trunk, which the game never plays. Not a test itself (no .test in its name). */
export function gameKeyShadow({ app, G, P, collideApply, body, rig, baked }) {
  const bodyOpts = { anchor: 'pelvis', baked, holdChest: false };
  const asDrawn = q => body.poseBodySegments(rig, body.softExtensionAngles(body.passiveKneeAngles(q)), bodyOpts);
  const limits = body.bodyPostureLimits(baked);
  const project = t => body.clampBodyJointTargets(t).applied;
  const start = project(body.bodyPostureAngles(baked));
  // how deep (m) the point p lies inside the trunk's and head's keep-out with the body at the angles t (0 outside)
  const trunkKeepOut = (t, p) => {
    const sg = asDrawn(t);
    let d = 0;
    for (const b of app.TRUNK_KEEP_OUT) { const M = sg[b.seg]; if (!M) continue; const w = collideApply(M, b.at[0], b.at[1], b.at[2]); d = Math.max(d, b.r - Math.hypot(p[0] - w[0] / 1000, p[1] - w[1] / 1000, p[2] - w[2] / 1000)); }
    return d;
  };
  const envOf = (limb, q = start) => ({ rig, chain: G.LIMB_CHAIN[limb], base: q, asDrawn, limbPoint: G.limbPoint, solveLimb: G.solveLimb, rootApart: G.limbRootApartDeg, limits: G.holdLimits(limits, limb, q), project,
    opts: { follow: G.LIMB_HOLD_FOLLOW, track: G.LIMB_HOLD_TRACK, reach: G.LIMB_HOLD_REACH }, keyMove: app.limbKeyMove, keyFollow: app.limbKeyFollow, keyCut: app.keyMoveCut,
    speedMps: app.LIMB_KEYS.view.speedMps, leadM: app.LIMB_KEYS.view.leadM, maxDt: 0.1, keepOut: limb === 'rightArm' ? trunkKeepOut : null });
  const chainQ = (limb, q) => { const c = G.LIMB_CHAIN[limb], o = {}; for (const id of [...c.joints, ...(c.spin ? [c.spin.joint] : [])]) o[id] = q[id]; return o; };
  // a new shadow of the limb at the pose q (the rest of the body at q too) and its env
  const shadowAt = (limb, q = start) => ({ sh: P.keyShadowNew(limb, chainQ(limb, q)), env: envOf(limb, q) });
  // the keys held frame by frame at 60 frames a second: [ax, az, frames] each, a frame with no key after each (the key let
  // go); onFrame(sh) after every frame of a key
  const play = (sh, env, keys, onFrame = null) => {
    for (const [ax, az, n] of keys) {
      for (let i = 0; i < n; i++) { sh = P.keyShadowStep(sh, ax, az, 1 / 60, env); if (onFrame) onFrame(sh); }
      sh = P.keyShadowStep(sh, 0, 0, 1 / 60, env);
    }
    return sh;
  };
  const points = (sh, env) => P.keyShadowPoints(sh, env);
  // the upper segment's direction (unit; +x the body's left, +y back, +z up)
  const upper = (sh, env) => { const p = points(sh, env), v = [p.bend[0] - p.root[0], p.bend[1] - p.root[1], p.bend[2] - p.root[2]], n = Math.hypot(...v); return { left: v[0] / n, back: v[1] / n, up: v[2] / n }; };
  const depth = (sh, env) => trunkKeepOut({ ...env.base, ...sh.q }, points(sh, env).end);
  return { asDrawn, limits, project, start, trunkKeepOut, envOf, chainQ, shadowAt, play, points, upper, depth };
}

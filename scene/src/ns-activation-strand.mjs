/** Procedural display geometry for a simulated activation. Units are metres and seconds. */
export const STRAND = Object.freeze({
  segments: 24, across: Object.freeze([-1, -0.45, -0.18, 0, 0.18, 0.45, 1]),
  profile: Object.freeze([0, 0.07, 0.46, 1, 0.46, 0.07, 0]),
  white: Object.freeze([0, 0.04, 0.43, 0.93, 0.43, 0.04, 0])
});

export function strandSeed(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function noise(seed, i) {
  let x = Math.imul(i + 1, 0x1b873593) ^ seed;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  return ((x ^ (x >>> 13)) >>> 0) / 2147483648 - 1;
}

// A common backbone with an irregular small displacement at each joint. Morph the displacements
// in simulation time. A fixed clock gives exactly the same path, including under reduced motion.
export function strandPath(out, a, b, seed, seconds, maximumOffset = 0.055) {
  const n = out.length / 3 - 1;
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], len = Math.hypot(x, y, z);
  if (len < 1e-7) return false;
  const dx = x / len, dy = y / len, dz = z / len;
  let sx = 0, sy = dz, sz = -dy;
  if (Math.abs(dx) > 0.82) { sx = -dz; sy = 0; sz = dx; }
  const side = Math.hypot(sx, sy, sz);
  sx /= side; sy /= side; sz /= side;
  const ux = dy * sz - dz * sy, uy = dz * sx - dx * sz, uz = dx * sy - dy * sx;
  const fi = Math.max(0, seconds) * 7, frame = Math.floor(fi);
  const f = fi - frame, mix = f * f * (3 - 2 * f);
  const frameSeed = seed + Math.imul(frame, 1103515245), nextSeed = frameSeed + 1103515245;
  const arc = Math.min(maximumOffset, len * 0.051);
  out.set(a, 0); out.set(b, 3 * n);
  for (let i = 1; i < n; i++) {
    const s = (i + 0.24 * noise(seed, i + 59)) / n;
    const envelope = Math.sin(Math.PI * s) ** 0.55 * arc;
    const bend = (index) => {
      const broad = noise(seed, Math.floor(i / 4) + index + 97);
      const initial = noise(frameSeed, i + index), next = noise(nextSeed, i + index);
      return 0.44 * broad + 0.32 * noise(seed, i + index) + 0.6 * (initial + (next - initial) * mix);
    };
    const u = envelope * bend(0), v = envelope * bend(271);
    out[3*i] = a[0] + x*s + sx*u + ux*v;
    out[3*i+1] = a[1] + y*s + sy*u + uy*v;
    out[3*i+2] = a[2] + z*s + sz*u + uz*v;
  }
  return true;
}

// Pick a real posed surface sample facing the camera, avoiding either remote tip of a long
// muscle. A second discharge starts at a different surface sample when possible.
export function surfaceContact(points, count, centre, eye, seed, exclude = -1) {
  const x = eye.x - centre[0], y = eye.y - centre[1], z = eye.z - centre[2];
  const len = Math.hypot(x, y, z) || 1;
  let best = -Infinity, chosen = -1;
  for (let i = 0; i < count; i++) {
    if (i === exclude) continue;
    const dx = points[3*i] - centre[0], dy = points[3*i+1] - centre[1], dz = points[3*i+2] - centre[2];
    const r = Math.max(1e-7, Math.hypot(dx, dy, dz));
    const score = (dx*x + dy*y + dz*z) / (len*r) - Math.min(0.75, r * 3) + 0.26 * noise(seed, i);
    if (score > best) { best = score; chosen = i; }
  }
  return chosen;
}

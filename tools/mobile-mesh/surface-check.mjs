// Squared Euclidean distance from a point to a triangle, including its edges.
function squaredDistance(px, py, pz, i, j, k, p) {
  const ax = p[i],
    ay = p[i + 1],
    az = p[i + 2];
  const ux = p[j] - ax,
    uy = p[j + 1] - ay,
    uz = p[j + 2] - az,
    vx = p[k] - ax,
    vy = p[k + 1] - ay,
    vz = p[k + 2] - az;
  const dx = px - ax,
    dy = py - ay,
    dz = pz - az,
    nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  const area2 = nx * nx + ny * ny + nz * nz,
    uu = ux * ux + uy * uy + uz * uz,
    uv = ux * vx + uy * vy + uz * vz,
    vv = vx * vx + vy * vy + vz * vz;
  const du = dx * ux + dy * uy + dz * uz,
    dv = dx * vx + dy * vy + dz * vz;
  const s = du * vv - dv * uv,
    t = dv * uu - du * uv;
  if (area2 > 1e-12 && s >= 0 && t >= 0 && s + t <= area2) {
    const h = dx * nx + dy * ny + dz * nz;
    return (h * h) / area2;
  }
  function segment(x, y, z, ex, ey, ez) {
    const length2 = ex * ex + ey * ey + ez * ez;
    const q = length2
      ? Math.max(0, Math.min(1, (x * ex + y * ey + z * ez) / length2))
      : 0;
    return (x - q * ex) ** 2 + (y - q * ey) ** 2 + (z - q * ez) ** 2;
  }
  return Math.min(
    segment(dx, dy, dz, ux, uy, uz),
    segment(dx, dy, dz, vx, vy, vz),
    segment(dx - ux, dy - uy, dz - uz, vx - ux, vy - uy, vz - uz)
  );
}

// Each triangle is filed in every grid cell within its padded AABB. A vertex
// passing this test is within the stated distance of an actual output face.
export function uncoveredVertices(positions, faces, bounds, tolerance) {
  const missing = [];
  const [xmin, ymin, zmin] = bounds.min;
  const span = Math.max(...bounds.max.map((v, k) => v - bounds.min[k]));
  const cell = Math.max(2 * tolerance, span / 24),
    pad = tolerance;
  const key = (x, y, z) => (x + 2) * 1024 + (y + 2) * 32 + z + 2;
  const coord = (v, lo) => Math.floor((v - lo) / cell);
  const grid = new Map();
  for (let i = 0; i < faces.length; i += 3) {
    const a = 3 * faces[i],
      b = 3 * faces[i + 1],
      c = 3 * faces[i + 2];
    const ranges = [0, 1, 2].map((k) => [
      coord(
        Math.min(positions[a + k], positions[b + k], positions[c + k]) - pad,
        bounds.min[k]
      ),
      coord(
        Math.max(positions[a + k], positions[b + k], positions[c + k]) + pad,
        bounds.min[k]
      )
    ]);
    for (let x = ranges[0][0]; x <= ranges[0][1]; x++)
      for (let y = ranges[1][0]; y <= ranges[1][1]; y++)
        for (let z = ranges[2][0]; z <= ranges[2][1]; z++) {
          const id = key(x, y, z);
          let list = grid.get(id);
          if (!list) {
            list = [];
            grid.set(id, list);
          }
          list.push(i);
        }
  }
  for (let p = 0; p < positions.length; p += 3) {
    const [x, y, z] = positions.subarray(p, p + 3);
    const list = grid.get(key(coord(x, xmin), coord(y, ymin), coord(z, zmin)));
    if (
      !list ||
      !list.some(
        (i) =>
          squaredDistance(
            x,
            y,
            z,
            3 * faces[i],
            3 * faces[i + 1],
            3 * faces[i + 2],
            positions
          ) <=
          tolerance * tolerance
      )
    )
      missing.push(p / 3);
  }
  return missing;
}

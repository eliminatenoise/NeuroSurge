import { BRAIN_FLESH_LOOK } from './ns-brain-ink.mjs';
import { brainGapCut } from './ns-brain-gap.mjs';
// Software projection of the game's own Three.js geometry. The app keeps its camera,
// world matrices, raycaster, training controls and simulation when the drawing context changes.
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const linearByte = (x) =>
  Math.round(255 * clamp(x < 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055, 0, 1));
const linearLut = Uint8Array.from({ length: 1024 }, (_, i) => linearByte(i / 1023));
const byte = (v) => linearLut[clamp(Math.round(v * 1023), 0, 1023)];

function axisBin(value, min, span, cells) {
  return span ? clamp(Math.floor(((value - min) * cells) / span), 0, cells - 1) : 0;
}

// Cluster nearby vertices but keep an indexed surface (isolated triangle sampling leaves holes).
// Each surviving triangle still refers to actual source vertices, evaluated in the current pose.
function meshTopology(geometry, start, count, cells) {
  const pos = geometry.attributes.position,
    index = geometry.index;
  const end = start + count,
    vertices = [],
    triangles = [];
  const get = (i) => (index ? index.getX(i) : i);
  if (count < 240 || !cells) {
    const found = new Map();
    for (let i = start; i + 2 < end; i += 3) {
      for (let j = 0; j < 3; j++) {
        const source = get(i + j);
        if (!found.has(source)) {
          found.set(source, vertices.length);
          vertices.push(source);
        }
        triangles.push(found.get(source));
      }
    }
  } else {
    let x0 = Infinity,
      y0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      z1 = -Infinity;
    const sources = new Set();
    for (let i = start; i < end; i++) sources.add(get(i));
    for (const id of sources) {
      const x = pos.getX(id),
        y = pos.getY(id),
        z = pos.getZ(id);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      z1 = Math.max(z1, z);
    }
    const slots = new Map(),
      mapped = new Map();
    for (const id of sources) {
      const x = axisBin(pos.getX(id), x0, x1 - x0, cells),
        y = axisBin(pos.getY(id), y0, y1 - y0, cells),
        z = axisBin(pos.getZ(id), z0, z1 - z0, cells);
      const key = x + cells * (y + cells * z);
      if (!slots.has(key)) {
        slots.set(key, vertices.length);
        vertices.push(id);
      }
      mapped.set(id, slots.get(key));
    }
    const unique = new Set(),
      n = vertices.length;
    for (let i = start; i + 2 < end; i += 3) {
      const a = mapped.get(get(i)),
        b = mapped.get(get(i + 1)),
        c = mapped.get(get(i + 2));
      if (a === b || b === c || a === c) continue;
      const key =
        a <= b && a <= c ? (a * n + b) * n + c : b <= a && b <= c ? (b * n + c) * n + a : (c * n + a) * n + b;
      if (unique.has(key)) continue;
      unique.add(key);
      triangles.push(a, b, c);
    }
    if (!triangles.length) return meshTopology(geometry, start, count, 0);
  }
  return {
    vertices: Uint32Array.from(vertices),
    triangles: Uint32Array.from(triangles),
    projected: new Float32Array(vertices.length * 4)
  };
}

export function createCanvasSceneRenderer({ THREE, canvas }) {
  const doc = canvas.ownerDocument;
  // A canvas can own only one kind of context. Keep the real input canvas in its
  // original DOM position after WebGL loss and put the drawing surface directly over it.
  const screen = doc.createElement('canvas');
  screen.setAttribute('aria-hidden', 'true');
  screen.dataset.nsSoftwareSurface = 'true';
  Object.assign(screen.style, {
    position: 'absolute',
    pointerEvents: 'none',
    display: 'block',
    margin: '0',
    padding: '0'
  });
  canvas.after(screen);
  const ctx = screen.getContext('2d', { alpha: false });
  if (!ctx) {
    screen.remove();
    throw Error('Canvas 2D is unavailable.');
  }
  const capabilities = {
    isWebGL2: false,
    maxVertexTextures: 0,
    maxAttributes: 0,
    maxVaryings: 0,
    maxTextureSize: 0
  };
  const info = { render: { frame: 0, calls: 0, triangles: 0, points: 0, lines: 0 } };
  const diagnostics = {
    mode: 'canvas2d',
    objects: 0,
    skippedMaterials: 0,
    emptyObjects: 0,
    visiblePixels: 0
  };
  const pv = new THREE.Matrix4(),
    mvp = new THREE.Matrix4(),
    world = new THREE.Matrix4(),
    inst = new THREE.Matrix4(),
    v3 = new THREE.Vector3(),
    tmpTint = new THREE.Color();
  const frustum = new THREE.Frustum(),
    sphere = new THREE.Sphere(),
    cache = new WeakMap();
  let w = 0,
    h = 0,
    cssW = 1,
    cssH = 1,
    ratio = 1,
    image,
    zbuf,
    motorMask,
    clearColor = new THREE.Color(0x080c12),
    alpha = 1;
  let viewport = null,
    scissor = null,
    scissorOn = false,
    clip = [0, 0, 1, 1];
  const clearFallback = { r: 0.002, g: 0.003, b: 0.006 };
  const canvasStyle = () => {
    screen.style.left = canvas.offsetLeft + 'px';
    screen.style.top = canvas.offsetTop + 'px';
    screen.style.width = canvas.clientWidth + 'px';
    screen.style.height = canvas.clientHeight + 'px';
  };
  function resize(width, height, pr) {
    cssW = Math.max(1, width);
    cssH = Math.max(1, height);
    ratio = Math.min(pr || 1, 1, Math.sqrt(68000 / (cssW * cssH)));
    w = Math.max(1, Math.round(cssW * ratio));
    h = Math.max(1, Math.round(cssH * ratio));
    if (screen.width !== w || screen.height !== h || !image) {
      screen.width = w;
      screen.height = h;
      image = ctx.createImageData(w, h);
      zbuf = new Float32Array(w * h);
      motorMask = new Uint8Array(w * h);
    }
    canvasStyle();
    viewport = null;
  }
  function area() {
    const r = scissorOn && scissor ? scissor : [0, 0, cssW, cssH];
    clip = [
      clamp(Math.floor((r[0] * w) / cssW), 0, w),
      clamp(Math.floor(((cssH - r[1] - r[3]) * h) / cssH), 0, h),
      clamp(Math.ceil(((r[0] + r[2]) * w) / cssW), 0, w),
      clamp(Math.ceil(((cssH - r[1]) * h) / cssH), 0, h)
    ];
  }
  function clear(color = true, depth = true, c = clearColor) {
    if (!image) return;
    area();
    const red = byte(c.r),
      green = byte(c.g),
      blue = byte(c.b);
    for (let y = clip[1]; y < clip[3]; y++)
      for (let x = clip[0]; x < clip[2]; x++) {
        const i = y * w + x,
          j = i * 4;
        if (depth) {
          zbuf[i] = Infinity;
          motorMask[i] = 0;
        }
        if (color) {
          image.data[j] = red;
          image.data[j + 1] = green;
          image.data[j + 2] = blue;
          image.data[j + 3] = 255;
        }
      }
  }
  let spotX = 0, spotY = 0, spotWidth = 1, spotStrength = 0, specimen = false;
  let corticalPass = false,
    motorPass = false;
  function pixel(x, y, z, color, opacity, depthTest, depthWrite) {
    const i = y * w + x,
      j = i * 4;
    if (z < -1.00001 || z > 1.00001 || (depthTest && z > zbuf[i] + 1e-6)) return;
    // The native stencil leaves an opening in the shell over visible motor areas.
    if (corticalPass && motorMask[i]) return;
    if (motorPass) motorMask[i] = 1;
    if (depthWrite || corticalPass) zbuf[i] = z;
    if (opacity >= 0.998) {
      image.data[j] = color[0];
      image.data[j + 1] = color[1];
      image.data[j + 2] = color[2];
    } else {
      const inv = 1 - opacity;
      for (let k = 0; k < 3; k++) image.data[j + k] = color[k] * opacity + image.data[j + k] * inv;
    }
    if (specimen && spotStrength > 0) {
      const dx = (x-spotX)*spotWidth, dy = (y-spotY)*spotWidth;
      const r2 = dx*dx + dy*dy;
      if (r2 < 1) {
        const gain = 1 + spotStrength*0.45*(1-r2)*(1-r2);
        for (let k = 0; k < 3; k++) image.data[j+k] *= gain;
      }
    }
    image.data[j + 3] = 255;
    diagnostics.visiblePixels++;
  }
  function raster(a, b, c, color, opacity, mat, colorB = null, colorC = null) {
    const paint = colorB && colorC ? [0, 0, 0] : color;
    const dx1 = b[0] - a[0],
      dy1 = b[1] - a[1],
      dx2 = c[0] - a[0],
      dy2 = c[1] - a[1];
    const det = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(det) < 0.01) return;
    const x0 = Math.max(clip[0], Math.floor(Math.min(a[0], b[0], c[0]))),
      x1 = Math.min(clip[2] - 1, Math.ceil(Math.max(a[0], b[0], c[0]))),
      y0 = Math.max(clip[1], Math.floor(Math.min(a[1], b[1], c[1]))),
      y1 = Math.min(clip[3] - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const udx = dy2 / det,
      vdx = -dy1 / det,
      zd1 = b[2] - a[2],
      zd2 = c[2] - a[2];
    for (let y = y0; y <= y1; y++) {
      const ay = y + 0.5 - a[1],
        ax = x0 + 0.5 - a[0];
      let u = (ax * dy2 - ay * dx2) / det,
        v = (ay * dx1 - ax * dy1) / det;
      for (let x = x0; x <= x1; x++, u += udx, v += vdx)
        if (u >= 0 && v >= 0 && u + v <= 1) {
          if (paint !== color)
            for (let k = 0; k < 3; k++)
              paint[k] = color[k] + u * (colorB[k] - color[k]) + v * (colorC[k] - color[k]);
          pixel(
            x,
            y,
            a[2] + u * zd1 + v * zd2,
            paint,
            opacity,
            mat.depthTest !== false,
            mat.depthWrite !== false
          );
        }
    }
  }
  function clipNear(points) {
    let a = points.at(-1);
    const out = [];
    for (const b of points) {
      const da = a[2] + a[3],
        db = b[2] + b[3],
        ain = da >= 0,
        bin = db >= 0;
      if (ain !== bin) {
        const t = da / (da - db);
        out.push(a.map((v, i) => v + t * (b[i] - v)));
      }
      if (bin) out.push(b);
      a = b;
    }
    return out;
  }
  function toScreen(p) {
    const rect = viewport || [0, 0, cssW, cssH],
      iw = 1 / p[3];
    return [
      ((rect[0] + (p[0] * iw + 1) * 0.5 * rect[2]) * w) / cssW,
      ((cssH - rect[1] - (p[1] * iw + 1) * 0.5 * rect[3]) * h) / cssH,
      p[2] * iw
    ];
  }
  function position(mesh, g, id) {
    if (mesh.isSkinnedMesh || (mesh.morphTargetInfluences && g.morphAttributes.position?.length))
      mesh.getVertexPosition(id, v3);
    else v3.fromBufferAttribute(g.attributes.position, id);
    const e = mvp.elements,
      x = v3.x,
      y = v3.y,
      z = v3.z;
    return [
      e[0] * x + e[4] * y + e[8] * z + e[12],
      e[1] * x + e[5] * y + e[9] * z + e[13],
      e[2] * x + e[6] * y + e[10] * z + e[14],
      e[3] * x + e[7] * y + e[11] * z + e[15]
    ];
  }
  function materialColor(mat) {
    const u = mat.uniforms || {};
    const c = mat.color || u.diffuse?.value || u.color?.value || u.uColor?.value || u.tint?.value;
    if (c?.isColor) return c;
    const other = Object.values(u).find((v) => v?.value?.isColor);
    return other?.value || { r: 0.34, g: 0.4, b: 0.44 };
  }
  function tinted(mat, color, tint, brightness = 1) {
    const em = mat.emissive,
      ei = mat.emissiveIntensity ?? 1;
    return [
      byte(color.r * tint.r * brightness + (em?.r || 0) * ei),
      byte(color.g * tint.g * brightness + (em?.g || 0) * ei),
      byte(color.b * tint.b * brightness + (em?.b || 0) * ei)
    ];
  }
  const white = { r: 1, g: 1, b: 1 };
  const crown = new THREE.Color().setRGB(...BRAIN_FLESH_LOOK.crown, THREE.SRGBColorSpace);
  const groove = new THREE.Color().setRGB(...BRAIN_FLESH_LOOK.groove, THREE.SRGBColorSpace);
  const corticalTint = new THREE.Color();
  const normalMatrix = new THREE.Matrix3();
  const lightDirection = new THREE.Vector3(0.6, 1.2, 0.8).normalize();
  const lightTarget = new THREE.Vector3();
  let reversed = false;
  let cachedBackground = null;
  function applyBackground(scene) {
    const texture = scene.background;
    if (!texture?.isTexture || !texture.image?.width) return;
    if (
      !cachedBackground ||
      cachedBackground.texture !== texture ||
      cachedBackground.version !== texture.version ||
      cachedBackground.w !== w ||
      cachedBackground.h !== h
    ) {
      const plane = doc.createElement('canvas');
      plane.width = w;
      plane.height = h;
      const painter = plane.getContext('2d');
      painter.drawImage(texture.image, 0, 0, w, h);
      cachedBackground = {
        texture,
        version: texture.version,
        w,
        h,
        data: painter.getImageData(0, 0, w, h).data
      };
    }
    image.data.set(cachedBackground.data);
  }
  function drawRange(mesh, g, mat, start, count, tint, pxSize) {
    corticalPass =
      mesh.name === 'brain glass (every piece, one draw)' ||
      Boolean(mesh.userData.nsGap && g.attributes.nsSulc);
    motorPass = typeof mesh.userData.regionId === 'string' && !mesh.isLine;
    specimen = corticalPass || motorPass || Boolean(mat.userData?.nsRaw);
    if (!mat || mat.visible === false || mat.colorWrite === false || mat.opacity <= 0.002 || !count) return;
    if (
      mat.isShaderMaterial &&
      /gl_Position\s*=\s*vec4\s*\(\s*position\.xy|ns-room backdrop|composite/i.test(
        mesh.name + ' ' + mat.name + ' ' + mat.vertexShader
      )
    ) {
      diagnostics.skippedMaterials++;
      return;
    }
    const color = materialColor(mat),
      opacity = corticalPass ? 1 : clamp(mat.opacity ?? 1, 0, 1),
      flat = tinted(mat, color, tint);
    const indexAt = (i) => (g.index ? g.index.getX(i) : i);
    if (mesh.isLine || mesh.isPoints) {
      const step = mesh.isLineSegments ? 2 : 1;
      let prior;
      for (let i = start; i < start + count; i += step) {
        const p = position(mesh, g, indexAt(i));
        if (p[3] <= 0 || p[2] < -p[3]) {
          prior = null;
          continue;
        }
        const a = toScreen(p);
        if (mesh.isPoints) {
          const x = Math.round(a[0]),
            y = Math.round(a[1]);
          if (x >= clip[0] && x < clip[2] && y >= clip[1] && y < clip[3])
            pixel(x, y, a[2], flat, opacity, true, false);
          info.render.points++;
        } else {
          let b = prior;
          if (mesh.isLineSegments && i + 1 < start + count) {
            const q = position(mesh, g, indexAt(i + 1));
            b = q[3] > 0 && q[2] >= -q[3] ? toScreen(q) : null;
          }
          if (b) {
            const n = Math.max(
              1,
              Math.min(2 * (w + h), Math.ceil(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))))
            );
            for (let k = 0; k <= n; k++) {
              const t = k / n,
                x = Math.round(a[0] + t * (b[0] - a[0])),
                y = Math.round(a[1] + t * (b[1] - a[1]));
              if (x >= clip[0] && x < clip[2] && y >= clip[1] && y < clip[3])
                pixel(x, y, a[2] + t * (b[2] - a[2]), flat, opacity, mat.depthTest !== false, false);
            }
            info.render.lines++;
          }
          prior = a;
        }
      }
      return;
    }
    let rc = cache.get(g);
    if (!rc || rc.source !== g.attributes.position || rc.index !== g.index) {
      rc = { source: g.attributes.position, index: g.index, lods: new Map() };
      cache.set(g, rc);
    }
    const cells =
      count < 240 ? 0 : corticalPass ? 42 : pxSize < 14 ? 3 : pxSize < 45 ? 4 : pxSize < 120 ? 6 : 9;
    const key = start + '/' + count + '/' + cells;
    let top = rc.lods.get(key);
    if (!top) {
      top = meshTopology(g, start, count, cells);
      rc.lods.set(key, top);
    }
    const proj = top.projected,
      verts = top.vertices,
      faces = top.triangles;
    for (let i = 0; i < verts.length; i++) {
      proj.set(position(mesh, g, verts[i]), i * 4);
    }
    const screenPoints = Array.from({ length: verts.length }, (_, i) => {
      const p = proj.subarray(i * 4, i * 4 + 4);
      return p[3] > 0 && p[2] >= -p[3] ? toScreen(p) : null;
    });
    // The cortical shader uses the original normals even though the shell's base material is unlit.
    let corticalColors;
    if (corticalPass) {
      corticalColors = Array.from(verts, (v) => {
        const valley = Math.pow(clamp(g.attributes.nsSulc?.getX(v) || 0, 0, 1), BRAIN_FLESH_LOOK.grooveCurve);
        v3.fromBufferAttribute(g.attributes.normal, v).applyNormalMatrix(normalMatrix);
        const lambert = Math.abs(v3.dot(lightDirection));
        const lighting =
          (BRAIN_FLESH_LOOK.fill + BRAIN_FLESH_LOOK.key * lambert) *
          (1 - (1 - BRAIN_FLESH_LOOK.aoMin) * valley);
        corticalTint.copy(crown).lerp(groove, valley);
        return tinted(mat, corticalTint, white, lighting);
      });
    }
    const vertexColors = mat.vertexColors && g.attributes.color;
    for (let i = 0; i < faces.length; i += 3) {
      const ia = faces[i],
        ib = faces[i + 1],
        ic = faces[i + 2],
        a = screenPoints[ia],
        b = screenPoints[ib],
        c = screenPoints[ic];
      if (!a && !b && !c) continue;
      let poly;
      if (a && b && c) poly = [a, b, c];
      else
        poly = clipNear([ia, ib, ic].map((j) => Array.from(proj.subarray(j * 4, j * 4 + 4)))).map(toScreen);
      if (poly.length < 3) continue;
      const n1 = poly[1][0] - poly[0][0],
        n2 = poly[1][1] - poly[0][1],
        n3 = poly[2][0] - poly[0][0],
        n4 = poly[2][1] - poly[0][1];
      const winding = (n1 * n4 - n2 * n3) * (reversed ? -1 : 1);
      if ((mat.side === THREE.FrontSide && winding > 0) || (mat.side === THREE.BackSide && winding < 0))
        continue;
      let shade = 1;
      if (!mat.isMeshBasicMaterial && !mat.isShaderMaterial && g.attributes.normal) {
        v3.fromBufferAttribute(g.attributes.normal, verts[ia]).applyNormalMatrix(normalMatrix);
        const lambert = v3.dot(lightDirection);
        shade = 0.42 + 0.58 * Math.max(0, mat.side === THREE.DoubleSide ? Math.abs(lambert) : lambert);
      }
      let paint = flat;
      if (corticalPass) {
        const v = verts[ia],
          channels = g.attributes,
          gap = channels.nsGap;
        const parts = gap ? { side: gap.getX(v), kind: gap.getY(v) } : mesh.userData.nsGap;
        if (
          parts &&
          brainGapCut(
            [channels.position.getX(v), channels.position.getY(v), channels.position.getZ(v)],
            parts
          )
        )
          continue;
        paint = corticalColors[ia];
      } else if (vertexColors) {
        const k = verts[ia];
        tmpTint.setRGB(
          vertexColors.getX(k) * tint.r,
          vertexColors.getY(k) * tint.g,
          vertexColors.getZ(k) * tint.b
        );
        paint = tinted(mat, color, tmpTint, shade);
      } else if (shade !== 1) paint = tinted(mat, color, tint, shade);
      for (let j = 1; j + 1 < poly.length; j++) {
        raster(
          poly[0],
          poly[j],
          poly[j + 1],
          paint,
          opacity,
          mat,
          a && b && c && corticalColors?.[ib],
          a && b && c && corticalColors?.[ic]
        );
        info.render.triangles++;
      }
    }
  }
  function render(scene, camera) {
    if (!image) resize(canvas.clientWidth || 1, canvas.clientHeight || 1, 1);
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    area();
    if (api.autoClear) {
      clear(true, true, scene.background?.isColor ? scene.background : clearFallback);
      applyBackground(scene);
      diagnostics.visiblePixels = 0;
    }
    Object.assign(info.render, { frame: info.render.frame + 1, calls: 0, triangles: 0, lines: 0, points: 0 });
    diagnostics.objects = diagnostics.skippedMaterials = diagnostics.emptyObjects = 0;
    const contact = scene.userData?.nsExamination;
    spotStrength = contact?.strength || 0;
    if (spotStrength) {
      spotX = contact.x*w; spotY = contact.y*h;
      spotWidth = 1/Math.max(1, Math.min(w,h)*0.115);
    }
    const jobs = [];
    let lightPower = 0;
    scene.traverseVisible((o) => {
      if (o.isDirectionalLight && o.intensity > lightPower) {
        lightDirection
          .setFromMatrixPosition(o.matrixWorld)
          .sub(lightTarget.setFromMatrixPosition(o.target.matrixWorld))
          .normalize();
        lightPower = o.intensity;
      }
      if (!(o.isMesh || o.isLine || o.isPoints) || !o.layers.test(camera.layers)) return;
      const g = o.geometry;
      if (!g?.attributes?.position) return;
      const total = g.index?.count ?? g.attributes.position.count;
      function addJob(matrix, sub, tint) {
        if (!g.boundingSphere) g.computeBoundingSphere();
        sphere.copy(g.boundingSphere).applyMatrix4(matrix);
        if (o.frustumCulled && !frustum.intersectsSphere(sphere)) return;
        const dist = Math.max(camera.near, sphere.center.distanceTo(camera.position));
        const projectedSize = (h * sphere.radius * Math.abs(camera.projectionMatrix.elements[5])) / dist;
        const start = Math.max(sub?.start ?? 0, g.drawRange.start, 0),
          end = Math.min(
            total,
            g.drawRange.start + g.drawRange.count,
            sub ? sub.start + sub.count : Infinity
          );
        if (end <= start) return;
        const push = (m, s, c) => {
          if (m?.visible && m.colorWrite !== false && c > 0)
            jobs.push({
              o,
              g,
              m,
              matrix: matrix === o.matrixWorld ? matrix : matrix.clone(),
              s,
              c,
              tint,
              size: projectedSize,
              d: dist
            });
        };
        if (Array.isArray(o.material)) {
          for (const group of g.groups) {
            const lo = Math.max(start, group.start),
              hi = Math.min(end, group.start + group.count);
            push(o.material[group.materialIndex], lo, hi - lo);
          }
        } else push(o.material, start, end - start);
      }
      if (o.isBatchedMesh) {
        for (let i = 0; i < o.maxInstanceCount; i++) {
          if (!o._instanceInfo?.[i]?.active || !o.getVisibleAt(i)) continue;
          const range = o.getGeometryRangeAt(o.getGeometryIdAt(i), {});
          o.getMatrixAt(i, inst);
          world.multiplyMatrices(o.matrixWorld, inst);
          addJob(world, { start: range.start, count: range.count }, white);
        }
      } else if (o.isInstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, inst);
          world.multiplyMatrices(o.matrixWorld, inst);
          const tint = o.instanceColor ? new THREE.Color() : white;
          if (o.instanceColor) o.getColorAt(i, tint);
          addJob(world, null, tint);
        }
      } else addJob(o.matrixWorld, null, white);
    });
    jobs.sort(
      (a, b) =>
        Number(a.m.transparent) - Number(b.m.transparent) ||
        a.o.renderOrder - b.o.renderOrder ||
        (a.m.transparent ? b.d - a.d : a.d - b.d)
    );
    for (const j of jobs) {
      mvp.multiplyMatrices(pv, j.matrix);
      normalMatrix.getNormalMatrix(j.matrix);
      reversed = j.matrix.determinant() < 0;
      drawRange(j.o, j.g, j.m, j.s, j.c, j.tint, j.size);
      info.render.calls++;
    }
    diagnostics.objects = jobs.length;
    ctx.putImageData(image, 0, 0);
  }
  const api = {
    isCanvasSceneRenderer: true,
    domElement: screen,
    capabilities,
    info,
    diagnostics,
    autoClear: true,
    render,
    setDrawingBufferSize: resize,
    setSize: (a, b) => resize(a, b, ratio),
    setPixelRatio: (v) => resize(cssW, cssH, v),
    getSize: (target) => target.set(cssW, cssH),
    getDrawingBufferSize: (target) => target.set(w, h),
    getPixelRatio: () => ratio,
    getContextAttributes: () => ({ stencil: false }),
    getClearColor: (target) => target.copy(clearColor),
    getClearAlpha: () => alpha,
    setClearColor: (c, a = 1) => {
      clearColor.set(c);
      alpha = a;
    },
    clear,
    setViewport: (x, y, z, t) => {
      viewport = [x, y, z, t];
    },
    setScissor: (x, y, z, t) => {
      scissor = [x, y, z, t];
    },
    setScissorTest: (v) => {
      scissorOn = v;
    },
    getScissorTest: () => scissorOn,
    dispose: () => {
      screen.remove();
      image = null;
      zbuf = null;
    }
  };
  resize(canvas.clientWidth || 1, canvas.clientHeight || 1, 1);
  return api;
}

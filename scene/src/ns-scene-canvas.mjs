import { MUSCLE_LOOK } from './ns-colors.mjs';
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
  if (!cells) {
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
    triangles: Uint32Array.from(triangles)
  };
}

const NO_UNIFORMS = Object.freeze({});
const padTint = Object.freeze([0.57, 0.435, 0.25]);
const FALLBACK_COLOR = Object.freeze({ r: 0.34, g: 0.4, b: 0.44 });
// Stable draw order: opaque first, then by renderOrder, opaque near to far and transparent far to near.
// (the original comparison, unchanged, now made once instead of on every frame)
const byDrawOrder = (a, b) =>
  Number(a.m.transparent) - Number(b.m.transparent) ||
  a.o.renderOrder - b.o.renderOrder ||
  (a.m.transparent ? b.d - a.d : a.d - b.d);

export function createCanvasSceneRenderer({ THREE, canvas, handheldDisplay = false }) {
  const doc = canvas.ownerDocument;
  let mobileHighDetail = false;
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
    tmpTint = new THREE.Color(),
    instanceTint = new THREE.Color(),
    batchRange = {};
  const frustum = new THREE.Frustum(),
    sphere = new THREE.Sphere(),
    cache = new WeakMap();
  let w = 0,
    h = 0,
    cssW = 1,
    cssH = 1,
    ratio = 1,
    image,
    rgba,
    colourWords,
    zbuf,
    motorMask,
    clearColor = new THREE.Color(0x080c12),
    alpha = 1;
  let viewport = null,
    scissor = null,
    scissorOn = false;
  const clip = [0, 0, 1, 1];
  // Drawing a frame allocates nothing that grows with the number of vertices or triangles. (It used to make several
  // small arrays per vertex and per triangle, close to 19 MB of garbage a frame, which a phone's browser had to collect
  // while it ran out of memory.) Every per-vertex and per-triangle value lives in the scratch storage below: the
  // per-vertex arrays are sized to the largest mesh drawn so far and grow only when a larger one appears; the rest is
  // fixed. Values keep the precision they were computed in (Float64Array), and the clip-space positions are rounded to
  // 32 bits as before, so every pixel comes out the same.
  let capacity = 0,
    clipXYZW = new Float32Array(0), // each vertex in clip space (x, y, z, w)
    screenXYZ = new Float64Array(0), // its screen position (x, y, depth) when it is in front of the near plane
    inFront = new Uint8Array(0), // 1 when it is
    vertexRGB = new Float64Array(0); // the cortical shell's colour at each vertex (bytes)
  function reserve(n) {
    if (n <= capacity) return;
    capacity = Math.ceil(n / 1024) * 1024;
    clipXYZW = new Float32Array(capacity * 4);
    screenXYZ = new Float64Array(capacity * 3);
    inFront = new Uint8Array(capacity);
    vertexRGB = new Float64Array(capacity * 3);
  }
  // A triangle cut at the near plane has at most four corners: clip space (x, y, z, w) and screen (x, y, depth).
  const cutXYZW = new Float64Array(16),
    cutScreen = new Float64Array(12);
  const mappedRGB = new Float64Array(3);
  const flatRGB = new Float64Array(3), // the colour of the current draw
    faceRGB = new Float64Array(3), // the colour of one shaded triangle
    pointXYZW = new Float64Array(4), // a point or line vertex in clip space (not rounded, as before)
    endB = new Float64Array(3); // the far end of a line segment on screen
  let endA = new Float64Array(3), // a point or the near end of a line on screen
    endPrior = new Float64Array(3); // the previous vertex of a line strip on screen
  const gapPoint = [0, 0, 0],
    gapParts = { side: 0, kind: 0 };
  // the viewport toScreen maps into, read once per draw
  let rectX = 0,
    rectY = 0,
    rectW = 1,
    rectH = 1;
  const clearFallback = { r: 0.002, g: 0.003, b: 0.006 };
  const canvasStyle = () => {
    screen.style.left = canvas.offsetLeft + 'px';
    screen.style.top = canvas.offsetTop + 'px';
    screen.style.width = cssW + 'px';
    screen.style.height = cssH + 'px';
  };
  function resize(width, height, pr) {
    cssW = Math.max(1, width);
    cssH = Math.max(1, height);
    ratio = handheldDisplay ? (Number.isFinite(pr) && pr > 0 ? pr : 1) : Math.min(pr || 1, 1, Math.sqrt(68000 / (cssW * cssH)));
    w = Math.max(1, Math.round(cssW * ratio));
    h = Math.max(1, Math.round(cssH * ratio));
    if (screen.width !== w || screen.height !== h || !image) {
      screen.width = w;
      screen.height = h;
      image = ctx.createImageData(w, h);
      rgba = image.data;
      colourWords = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
      zbuf = new Float32Array(w * h);
      motorMask = new Uint8Array(w * h);
    }
    canvasStyle();
    viewport = null;
  }
  function area() {
    const on = scissorOn && scissor;
    const r0 = on ? scissor[0] : 0,
      r1 = on ? scissor[1] : 0,
      r2 = on ? scissor[2] : cssW,
      r3 = on ? scissor[3] : cssH;
    clip[0] = clamp(Math.floor((r0 * w) / cssW), 0, w);
    clip[1] = clamp(Math.floor(((cssH - r1 - r3) * h) / cssH), 0, h);
    clip[2] = clamp(Math.ceil(((r0 + r2) * w) / cssW), 0, w);
    clip[3] = clamp(Math.ceil(((cssH - r1) * h) / cssH), 0, h);
  }
  const clearBytes = new Uint8Array([0, 0, 0, 255]);
  const clearWord = new Uint32Array(clearBytes.buffer);
  function clear(color = true, depth = true, c = clearColor) {
    if (!image) return;
    area();
    clearBytes[0] = byte(c.r);
    clearBytes[1] = byte(c.g);
    clearBytes[2] = byte(c.b);
    function clearRange(start, end) {
      if (depth) {
        zbuf.fill(Infinity, start, end);
        motorMask.fill(0, start, end);
      }
      if (color) colourWords.fill(clearWord[0], start, end);
    }
    if (clip[0] === 0 && clip[2] === w) clearRange(clip[1] * w, clip[3] * w);
    else for (let y = clip[1]; y < clip[3]; y++) clearRange(y*w + clip[0], y*w + clip[2]);
  }
  let spotX = 0, spotY = 0, spotWidth = 1, spotStrength = 0, specimen = false;
  let corticalPass = false,
    motorPass = false;
  // the current draw's opacity and depth test / write (set once per draw, not passed per triangle or pixel)
  let drawOpacity = 1,
    drawDepthTest = true,
    drawDepthWrite = true;
  // One pixel of a point or line in the draw's flat colour (raster fills the triangles' own). Points and lines write no
  // depth, except in the cortical pass.
  function pixel(x, y, z, depthTest) {
    const opacity = drawOpacity,
      i = y * w + x,
      j = i * 4;
    if (z < -1.00001 || z > 1.00001 || (depthTest && z > zbuf[i] + 1e-6)) return;
    // The native stencil leaves an opening in the shell over visible motor areas.
    if (corticalPass && motorMask[i]) return;
    if (motorPass) motorMask[i] = 1;
    if (corticalPass) zbuf[i] = z;
    if (opacity >= 0.998) {
      rgba[j] = flatRGB[0];
      rgba[j + 1] = flatRGB[1];
      rgba[j + 2] = flatRGB[2];
    } else {
      const inv = 1 - opacity;
      rgba[j] = flatRGB[0] * opacity + rgba[j] * inv;
      rgba[j + 1] = flatRGB[1] * opacity + rgba[j + 1] * inv;
      rgba[j + 2] = flatRGB[2] * opacity + rgba[j + 2] * inv;
    }
    if (specimen && spotStrength > 0) {
      const dx = (x-spotX)*spotWidth, dy = (y-spotY)*spotWidth;
      const r2 = dx*dx + dy*dy;
      if (r2 < 1) {
        const gain = 1 + spotStrength*0.45*(1-r2)*(1-r2);
        for (let k = 0; k < 3; k++) rgba[j+k] *= gain;
      }
    }
    rgba[j + 3] = 255;
    diagnostics.visiblePixels++;
  }
  // Fills the triangle whose corners are at offsets a, b and c of P (screen x, y, depth). Its colour is at offset ca of
  // C (bytes); with blend, the colours of corners b and c are at cb and cc and are interpolated across the triangle.
  // Rasterize the flat mobile faces at the display's pixel centres. Sorting the three
  // corners gives the exact horizontal coverage for each scanline, including its depth.
  const faceBytes = new Uint8Array([0, 0, 0, 255]);
  const faceWord = new Uint32Array(faceBytes.buffer);
  function nativeFace(P, a, b, c, C, ca, cb, cc, blend, det) {
    const ax = P[a], ay = P[a+1], az = P[a+2];
    const dx1 = P[b]-ax, dy1 = P[b+1]-ay, dz1 = P[b+2]-az;
    const dx2 = P[c]-ax, dy2 = P[c+1]-ay, dz2 = P[c+2]-az;
    const dzdx = (dz1*dy2-dz2*dy1)/det, dzdy = (dx1*dz2-dx2*dz1)/det;
    let low=a, mid=b, high=c;
    if (P[low+1] > P[mid+1]) [low,mid]=[mid,low];
    if (P[mid+1] > P[high+1]) [mid,high]=[high,mid];
    if (P[low+1] > P[mid+1]) [low,mid]=[mid,low];
    const xLo=P[low], yLo=P[low+1], xMid=P[mid], yMid=P[mid+1], xHi=P[high], yHi=P[high+1];
    const from=Math.max(clip[1], Math.ceil(yLo-.5)), until=Math.min(clip[3], Math.ceil(yHi-.5));
    if (from>=until) return;
    const spine=(xHi-xLo)/(yHi-yLo);
    const first=yMid>yLo ? (xMid-xLo)/(yMid-yLo) : 0;
    const second=yHi>yMid ? (xHi-xMid)/(yHi-yMid) : 0;
    let light=1;
    if (specimen && spotStrength>0) {
      const sx=((ax+P[b]+P[c])/3-spotX)*spotWidth, sy=((ay+P[b+1]+P[c+1])/3-spotY)*spotWidth;
      light+=spotStrength*.45*Math.max(0,1-sx*sx-sy*sy)**2;
    }
    for (let k=0;k<3;k++) faceBytes[k]=Math.round(clamp((blend ? (C[ca+k]+C[cb+k]+C[cc+k])/3 : C[ca+k])*light,0,255));
    const packed=faceWord[0], solid=drawOpacity>=.998, writeDepth=drawDepthWrite || corticalPass;
    const r=faceBytes[0]*drawOpacity, g=faceBytes[1]*drawOpacity, blue=faceBytes[2]*drawOpacity, back=1-drawOpacity;
    let painted=0;
    for (let y=from;y<until;y++){
      const sy=y+.5, xA=xLo+(sy-yLo)*spine;
      const xB=sy<yMid ? xLo+(sy-yLo)*first : xMid+(sy-yMid)*second;
      const left=Math.max(clip[0],Math.ceil(Math.min(xA,xB)-.5));
      const right=Math.min(clip[2],Math.ceil(Math.max(xA,xB)-.5));
      let z=az+(left+.5-ax)*dzdx+(sy-ay)*dzdy;
      const row=y*w, end=row+right;
      for(let i=row+left;i<end;i++,z+=dzdx){
        if(z< -1.00001 || z>1.00001 || (drawDepthTest && z>zbuf[i]+1e-6) || (corticalPass && motorMask[i])) continue;
        if(writeDepth) zbuf[i]=z;
        if(motorPass) motorMask[i]=1;
        if(solid) colourWords[i]=packed;
        else {
          const k=4*i;
          rgba[k]=r+rgba[k]*back; rgba[k+1]=g+rgba[k+1]*back; rgba[k+2]=blue+rgba[k+2]*back;
        }
        painted++;
      }
    }
    diagnostics.visiblePixels+=painted;
  }
  function raster(P, a, b, c, C, ca, cb, cc, blend) {
    const opacity = drawOpacity,
      depthTest = drawDepthTest,
      depthWrite = drawDepthWrite;
    const ax = P[a],
      ay = P[a + 1],
      az = P[a + 2],
      bx = P[b],
      by = P[b + 1],
      cx = P[c],
      cy = P[c + 1];
    const dx1 = bx - ax,
      dy1 = by - ay,
      dx2 = cx - ax,
      dy2 = cy - ay;
    const det = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(det) < 0.01) return;
    if (handheldDisplay) { nativeFace(P,a,b,c,C,ca,cb,cc,blend,det); return; }
    const x0 = Math.max(clip[0], Math.floor(Math.min(ax, bx, cx))),
      x1 = Math.min(clip[2] - 1, Math.ceil(Math.max(ax, bx, cx))),
      y0 = Math.max(clip[1], Math.floor(Math.min(ay, by, cy))),
      y1 = Math.min(clip[3] - 1, Math.ceil(Math.max(ay, by, cy)));
    const udx = dy2 / det,
      vdx = -dy1 / det,
      zd1 = P[b + 2] - az,
      zd2 = P[c + 2] - az;
    const r0 = C[ca],
      g0 = C[ca + 1],
      b0 = C[ca + 2],
      r1 = blend ? C[cb] : 0,
      g1 = blend ? C[cb + 1] : 0,
      b1 = blend ? C[cb + 2] : 0,
      r2 = blend ? C[cc] : 0,
      g2 = blend ? C[cc + 1] : 0,
      b2 = blend ? C[cc + 2] : 0;
    const spot = specimen && spotStrength > 0;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5 - ay,
        px = x0 + 0.5 - ax;
      let u = (px * dy2 - py * dx2) / det,
        v = (py * dx1 - px * dy1) / det;
      for (let x = x0; x <= x1; x++, u += udx, v += vdx)
        if (u >= 0 && v >= 0 && u + v <= 1) {
          // pixel(), written out here: a call would box every double argument in some engines
          const z = az + u * zd1 + v * zd2,
            i = y * w + x,
            j = i * 4;
          if (z < -1.00001 || z > 1.00001 || (depthTest && z > zbuf[i] + 1e-6)) continue;
          if (corticalPass && motorMask[i]) continue;
          if (motorPass) motorMask[i] = 1;
          if (depthWrite || corticalPass) zbuf[i] = z;
          let red = r0,
            green = g0,
            blue = b0;
          if (blend) {
            red = r0 + u * (r1 - r0) + v * (r2 - r0);
            green = g0 + u * (g1 - g0) + v * (g2 - g0);
            blue = b0 + u * (b1 - b0) + v * (b2 - b0);
          }
          if (opacity >= 0.998) {
            rgba[j] = red;
            rgba[j + 1] = green;
            rgba[j + 2] = blue;
          } else {
            const inv = 1 - opacity;
            rgba[j] = red * opacity + rgba[j] * inv;
            rgba[j + 1] = green * opacity + rgba[j + 1] * inv;
            rgba[j + 2] = blue * opacity + rgba[j + 2] * inv;
          }
          if (spot) {
            const dx = (x - spotX) * spotWidth,
              dy = (y - spotY) * spotWidth;
            const d2 = dx * dx + dy * dy;
            if (d2 < 1) {
              const gain = 1 + spotStrength * 0.45 * (1 - d2) * (1 - d2);
              rgba[j] *= gain;
              rgba[j + 1] *= gain;
              rgba[j + 2] *= gain;
            }
          }
          rgba[j + 3] = 255;
          diagnostics.visiblePixels++;
        }
    }
  }
  // Cuts the triangle of vertices ia, ib, ic (clip space in p) at the near plane (z + w >= 0), corners taken in the
  // order (c, a), (a, b), (b, c); writes the corners' screen positions to cutScreen and returns how many there are.
  function clipNear(p, ia, ib, ic) {
    let n = 0,
      a = ic * 4;
    for (let s = 0; s < 3; s++) {
      const b = (s === 0 ? ia : s === 1 ? ib : ic) * 4;
      const da = p[a + 2] + p[a + 3],
        db = p[b + 2] + p[b + 3],
        ain = da >= 0,
        bin = db >= 0;
      if (ain !== bin) {
        const t = da / (da - db),
          o = n * 4;
        for (let k = 0; k < 4; k++) cutXYZW[o + k] = p[a + k] + t * (p[b + k] - p[a + k]);
        n++;
      }
      if (bin) {
        const o = n * 4;
        for (let k = 0; k < 4; k++) cutXYZW[o + k] = p[b + k];
        n++;
      }
      a = b;
    }
    for (let k = 0; k < n; k++) toScreen(cutXYZW, k * 4, cutScreen, k * 3);
    return n;
  }
  // The clip-space point at offset o of p on screen (x, y, depth), written to offset k of out.
  function toScreen(p, o, out, k) {
    const iw = 1 / p[o + 3];
    out[k] = ((rectX + (p[o] * iw + 1) * 0.5 * rectW) * w) / cssW;
    out[k + 1] = ((cssH - rectY - (p[o + 1] * iw + 1) * 0.5 * rectH) * h) / cssH;
    out[k + 2] = p[o + 2] * iw;
  }
  // Vertex id of the mesh in clip space, written to offset o of out (deformed: skinned or morphed, as in the pose).
  function position(mesh, g, id, deformed, out, o) {
    if (deformed) mesh.getVertexPosition(id, v3);
    else v3.fromBufferAttribute(g.attributes.position, id);
    const e = mvp.elements,
      x = v3.x,
      y = v3.y,
      z = v3.z;
    out[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
    out[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    out[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    out[o + 3] = e[3] * x + e[7] * y + e[11] * z + e[15];
  }
  function materialColor(mat) {
    const u = mat.uniforms || NO_UNIFORMS;
    const c = mat.color || u.diffuse?.value || u.color?.value || u.uColor?.value || u.tint?.value;
    if (c?.isColor) return c;
    const other = Object.values(u).find((v) => v?.value?.isColor);
    return other?.value || FALLBACK_COLOR;
  }
  // The material's colour times tint and brightness plus its emission, as bytes, written to offset o of out.
  function tinted(out, o, mat, color, tint, brightness) {
    const em = mat.emissive,
      ei = mat.emissiveIntensity ?? 1;
    out[o] = byte(color.r * tint.r * brightness + (em?.r || 0) * ei);
    out[o + 1] = byte(color.g * tint.g * brightness + (em?.g || 0) * ei);
    out[o + 2] = byte(color.b * tint.b * brightness + (em?.b || 0) * ei);
  }
  const white = { r: 1, g: 1, b: 1 };
  const crown = new THREE.Color().setRGB(...BRAIN_FLESH_LOOK.crown, THREE.SRGBColorSpace);
  const groove = new THREE.Color().setRGB(...BRAIN_FLESH_LOOK.groove, THREE.SRGBColorSpace);
  const normalMatrix = new THREE.Matrix3();
  const lightDirection = new THREE.Vector3(0.6, 1.2, 0.8).normalize();
  const lightTarget = new THREE.Vector3();
  let reversed = false;
  const examScenes = new WeakMap(), examRamps = new WeakMap();
  function roomRamp(face) {
    let ramp=examRamps.get(face);
    if(ramp)return ramp;
    const first=face.colors[0],last=face.colors.find(c=>c!==first)||first;
    const a=parseInt(first.slice(1),16),b=parseInt(last.slice(1),16);
    const bytes=new Uint8ClampedArray(4);bytes[3]=255;const word=new Uint32Array(bytes.buffer);
    ramp=new Uint32Array(a===b?1:64);
    for(let k=0;k<ramp.length;k++){
      const t=ramp.length===1?0:k/(ramp.length-1);
      for(let j=0;j<3;j++){const shift=16-8*j,x=(a>>shift)&255;bytes[j]=x+(((b>>shift)&255)-x)*t;}
      ramp[k]=word[0];
    }
    examRamps.set(face,ramp);return ramp;
  }
  // Rasterize a convex projected face by filling contiguous native-pixel spans.
  function roomFaceSpans(points,ramp,y0,y1,target) {
    const edges=[];
    let bottom=h,top=0;
    for(let i=0;i<points.length;i++){
      let a=points[i],b=points[(i+1)%points.length];
      if(a[1]>b[1]){const t=a;a=b;b=t;}
      const lo=Math.max(0,Math.ceil(a[1]-.5)),hi=Math.min(h,Math.ceil(b[1]-.5));
      if(lo>=hi)continue;
      const step=(b[0]-a[0])/(b[1]-a[1]);edges.push({lo,hi,x:a[0]+(lo+.5-a[1])*step,step});
      bottom=Math.min(bottom,lo);top=Math.max(top,hi);
    }
    const shade=ramp.length>1&&Math.abs(y1-y0)>.1?(ramp.length-1)/(y1-y0):0;
    for(let y=bottom;y<top;y++){
      let left=w,right=0;
      for(const e of edges)if(y>=e.lo&&y<e.hi){left=Math.min(left,e.x);right=Math.max(right,e.x);e.x+=e.step;}
      const start=Math.max(0,Math.ceil(left-.5)),end=Math.min(w,Math.ceil(right-.5));
      if(start<end)target.fill(ramp[Math.max(0,Math.min(ramp.length-1,Math.round((y+.5-y0)*shade)))],y*w+start,y*w+end);
    }
  }
  let examCache = null;
  const examFallback=roomRamp({colors:['#10191c']})[0];
  function paintExam(scene,camera) {
    let room=examScenes.get(scene);
    if(room===undefined) {
      room=scene.getObjectByName('ns-room backdrop')?.userData?.examinationBackdrop||null;
      examScenes.set(scene,room);
    }
    if(!room)return false;
    const support=room.uniforms.uRoom.value.w;
    const clip=room.uniforms.uExamClip?.value.elements||pv.elements;
    const eye=room.uniforms.uRoomEye?.value||camera.position;
    if(examCache&&examCache.scene===scene&&examCache.w===w&&examCache.h===h&&
        examCache.support===support&&examCache.clip.every((v,i)=>v===clip[i])) {
      colourWords.set(examCache.pixels);return true;
    }
    const pixels=examCache?.pixels.length===w*h?examCache.pixels:new Uint32Array(w*h);
    pixels.fill(examFallback);
    const project=([x,y,z])=>{
      y+=support;
      return [clip[0]*x+clip[4]*y+clip[8]*z+clip[12],clip[1]*x+clip[5]*y+clip[9]*z+clip[13],
              clip[3]*x+clip[7]*y+clip[11]*z+clip[15]];
    };
    for(const f of room.faces) {
      const n=f.normal,a=f.points[0];
      if(n[0]*(eye.x-a[0])+n[1]*(eye.y-support-a[1])+n[2]*(eye.z-a[2])<=0)continue;
      const points=f.points.map(project), near=Math.max(.001,camera.near);
      const clipped=[];
      for(let i=0;i<points.length;i++){
        const a=points[i], b=points[(i+1)%points.length];
        if(a[2]>=near)clipped.push(a);
        if((a[2]>=near)!==(b[2]>=near)){
          const t=(near-a[2])/(b[2]-a[2]);
          clipped.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),near]);
        }
      }
      if(clipped.length<3)continue;
      const xy=p=>[(p[0]/p[2]+1)*w*.5,(1-p[1]/p[2])*h*.5];
      const ramp=roomRamp(f);
      let y0=0,y1=0;
      if(ramp.length>1) {
        let n0=0,n1=0;
        for(let i=0;i<points.length;i++){
          if(points[i][2]<near)continue;
          const y=xy(points[i])[1];
          if(f.colors[i]===f.colors[0]){y0+=y;n0++;}else{y1+=y;n1++;}
        }
        if(n0&&n1){y0/=n0;y1/=n1;}else{y0=0;y1=0;}
      }
      roomFaceSpans(clipped.map(xy),ramp,y0,y1,pixels);
    }
    examCache={scene,w,h,support,clip:Array.from(clip),pixels};
    colourWords.set(pixels);return true;
  }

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
    rgba.set(cachedBackground.data);
  }
  function drawRange(mesh, g, mat, start, count, tint, pxSize) {
    corticalPass =
      mesh.name === 'brain glass (every piece, one draw)' ||
      Boolean(mesh.userData.nsGap && g.attributes.nsSulc);
    motorPass = typeof mesh.userData.regionId === 'string' && !mesh.isLine;
    specimen = corticalPass || motorPass || Boolean(mat.userData?.nsRaw);
    if (!mat || mat.visible === false || mat.colorWrite === false || mat.opacity <= 0.002 || !count) return;
    if(mesh.userData.examinationBackdrop)return;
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
      opacity = corticalPass ? 1 : clamp(mat.opacity ?? 1, 0, 1);
    tinted(flatRGB, 0, mat, color, tint, 1);
    if (viewport) {
      rectX = viewport[0];
      rectY = viewport[1];
      rectW = viewport[2];
      rectH = viewport[3];
    } else {
      rectX = 0;
      rectY = 0;
      rectW = cssW;
      rectH = cssH;
    }
    const deformed = mesh.isSkinnedMesh || (mesh.morphTargetInfluences && g.morphAttributes.position?.length);
    drawOpacity = opacity;
    drawDepthTest = mat.depthTest !== false;
    drawDepthWrite = mat.depthWrite !== false;
    if (mesh.userData.nsStrand) {
      drawStrandCores(mesh, g, start, count);
      return;
    }
    if (mesh.isLine || mesh.isPoints) {
      drawPointsOrLines(mesh, g, start, count, deformed);
      return;
    }
    let rc = cache.get(g);
    if (!rc || rc.source !== g.attributes.position || rc.index !== g.index) {
      rc = { source: g.attributes.position, index: g.index, lods: new Map(), start: -1, count: -1, cells: -1, top: null };
      cache.set(g, rc);
    }
    const cells = handheldDisplay
      ? (count < 24 ? 0 : corticalPass ? (mobileHighDetail ? 18 : 12) : motorPass ? 8 : pxSize < 35 ? 2 : (mobileHighDetail ? 6 : 4))
      : (count < 240 ? 0 : corticalPass ? 42 : pxSize < 14 ? 3 : pxSize < 45 ? 4 : pxSize < 120 ? 6 : 9);
    let top = rc.top;
    if (rc.start !== start || rc.count !== count || rc.cells !== cells) {
      const key = start + '/' + count + '/' + cells;
      top = rc.lods.get(key);
      if (!top) {
        top = meshTopology(g, start, count, cells);
        rc.lods.set(key, top);
      }
      rc.start = start;
      rc.count = count;
      rc.cells = cells;
      rc.top = top;
    }
    reserve(top.vertices.length);
    projectVertices(mesh, g, top.vertices, deformed);
    // The cortical shader uses the original normals even though the shell's base material is unlit.
    if (corticalPass) shellColours(g, mat, top.vertices);
    drawTriangles(mesh, g, mat, color, tint, top.vertices, top.triangles);
  }
  // (The loops of a draw are separate small functions: an optimising engine can then keep their numbers in registers
  // instead of making a heap object of every number passed to a call it did not inline.)
  function drawPointsOrLines(mesh, g, start, count, deformed) {
    const step = mesh.isLineSegments ? 2 : 1,
      end = start + count,
      index = g.index,
      p = pointXYZW;
    let prior = false;
    for (let i = start; i < end; i += step) {
      position(mesh, g, index ? index.getX(i) : i, deformed, p, 0);
      if (p[3] <= 0 || p[2] < -p[3]) {
        prior = false;
        continue;
      }
      const a = endA;
      toScreen(p, 0, a, 0);
      if (mesh.isPoints) {
        const x = Math.round(a[0]),
          y = Math.round(a[1]);
        if (x >= clip[0] && x < clip[2] && y >= clip[1] && y < clip[3])
          pixel(x, y, a[2], true);
        info.render.points++;
      } else {
        let b = prior ? endPrior : null;
        if (mesh.isLineSegments && i + 1 < end) {
          position(mesh, g, index ? index.getX(i + 1) : i + 1, deformed, p, 0);
          b = null;
          if (p[3] > 0 && p[2] >= -p[3]) {
            toScreen(p, 0, endB, 0);
            b = endB;
          }
        }
        if (b) segment(a, b);
        // this vertex becomes the previous one: the two screen buffers change roles
        endA = endPrior;
        endPrior = a;
        prior = true;
      }
    }
  }
  // Compact drawing follows the same posed centre vertices as WebGL. The animated
  // strips change shape each frame and cannot use the static surface simplifier.
  function drawStrandCores(mesh, geometry, start, count) {
    const { across, segments, indices } = mesh.userData.nsStrand;
    const tint = geometry.attributes.color;
    const first = start / indices, last = (start + count) / indices;
    for (let strand = first; strand < last; strand++) {
      const base = strand * (segments + 1) * across + (across - 1) / 2;
      let previousVisible = false;
      for (let row = 0; row <= segments; row++) {
        const vertex = base + row * across;
        position(mesh, geometry, vertex, false, pointXYZW, 0);
        const visible = pointXYZW[3] > 0 && pointXYZW[2] >= -pointXYZW[3];
        if (visible) {
          toScreen(pointXYZW, 0, endB, 0);
          if (previousVisible) {
            const intensity = Math.max(tint.getX(vertex), tint.getY(vertex), tint.getZ(vertex));
            if (intensity > 0.001) {
              // Source colours contain the envelope; separate hue and coverage for the 2D blend.
              drawOpacity = Math.min(1, intensity);
              flatRGB[0] = byte(tint.getX(vertex) / intensity);
              flatRGB[1] = byte(tint.getY(vertex) / intensity);
              flatRGB[2] = byte(tint.getZ(vertex) / intensity);
              segment(endA, endB, handheldDisplay ? Math.max(1, Math.round(ratio)) : 1);
            }
          }
          endA.set(endB);
        }
        previousVisible = visible;
      }
    }
  }
  // A line from screen point a to b (x, y, depth).
  function segment(a, b, width=1) {
    const firstOffset=-Math.floor((width-1)/2), horizontal=Math.abs(b[0]-a[0])>=Math.abs(b[1]-a[1]);
    const n = Math.max(
      1,
      Math.min(2 * (w + h), Math.ceil(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))))
    );
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        x = Math.round(a[0] + t * (b[0] - a[0])),
        y = Math.round(a[1] + t * (b[1] - a[1]));
      const z = a[2] + t * (b[2] - a[2]);
      for (let offset=firstOffset;offset<firstOffset+width;offset++) {
        const sx=horizontal ? x : x+offset, sy=horizontal ? y+offset : y;
        if (sx >= clip[0] && sx < clip[2] && sy >= clip[1] && sy < clip[3]) pixel(sx,sy,z,drawDepthTest);
      }
    }
    info.render.lines++;
  }
  // Every vertex in clip space (32-bit) and, when in front of the near plane, on screen.
  function projectVertices(mesh, g, verts, deformed) {
    const n = verts.length,
      proj = clipXYZW,
      screenPoints = screenXYZ,
      front = inFront;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      position(mesh, g, verts[i], deformed, proj, o);
      // (read back after the 32-bit rounding, as before)
      if (proj[o + 3] > 0 && proj[o + 2] >= -proj[o + 3]) {
        front[i] = 1;
        toScreen(proj, o, screenPoints, i * 3);
      } else front[i] = 0;
    }
  }
  // The cortical shell's colour at every vertex: tinted(mat, crown.lerp(groove, valley), white, lighting), written out.
  function shellColours(g, mat, verts) {
    const n = verts.length,
      sulc = g.attributes.nsSulc,
      normal = g.attributes.normal,
      em = mat.emissive,
      ei = mat.emissiveIntensity ?? 1;
    const emR = (em?.r || 0) * ei,
      emG = (em?.g || 0) * ei,
      emB = (em?.b || 0) * ei;
    for (let i = 0; i < n; i++) {
      const v = verts[i];
      const valley = Math.pow(clamp(sulc?.getX(v) || 0, 0, 1), BRAIN_FLESH_LOOK.grooveCurve);
      v3.fromBufferAttribute(normal, v).applyNormalMatrix(normalMatrix);
      const lambert = Math.abs(v3.dot(lightDirection));
      const lighting =
        (BRAIN_FLESH_LOOK.fill + BRAIN_FLESH_LOOK.key * lambert) *
        (1 - (1 - BRAIN_FLESH_LOOK.aoMin) * valley);
      const red = crown.r + (groove.r - crown.r) * valley,
        green = crown.g + (groove.g - crown.g) * valley,
        blue = crown.b + (groove.b - crown.b) * valley,
        k = i * 3;
      vertexRGB[k] = byte(red * white.r * lighting + emR);
      vertexRGB[k + 1] = byte(green * white.g * lighting + emG);
      vertexRGB[k + 2] = byte(blue * white.b * lighting + emB);
    }
  }
  function drawTriangles(mesh, g, mat, color, tint, verts, faces) {
    const proj = clipXYZW,
      screenPoints = screenXYZ,
      front = inFront;
    const vertexColors = mat.vertexColors && g.attributes.color;
    const lit = !mat.isMeshBasicMaterial && !mat.isShaderMaterial && g.attributes.normal;
    const flip = reversed ? -1 : 1;
    for (let i = 0; i < faces.length; i += 3) {
      const ia = faces[i],
        ib = faces[i + 1],
        ic = faces[i + 2],
        whole = front[ia] && front[ib] && front[ic];
      if (!whole && !front[ia] && !front[ib] && !front[ic]) continue;
      // the corners on screen: three of screenPoints, or the triangle cut at the near plane (a fan in cutScreen)
      let P = screenPoints,
        o0 = ia * 3,
        o1 = ib * 3,
        o2 = ic * 3,
        corners = 3;
      if (!whole) {
        corners = clipNear(proj, ia, ib, ic);
        P = cutScreen;
        o0 = 0;
        o1 = 3;
        o2 = 6;
      }
      if (corners < 3) continue;
      const n1 = P[o1] - P[o0],
        n2 = P[o1 + 1] - P[o0 + 1],
        n3 = P[o2] - P[o0],
        n4 = P[o2 + 1] - P[o0 + 1];
      const winding = (n1 * n4 - n2 * n3) * flip;
      if ((mat.side === THREE.FrontSide && winding > 0) || (mat.side === THREE.BackSide && winding < 0))
        continue;
      let C = flatRGB,
        ca = 0;
      if (corticalPass) {
        if (gapCut(mesh, g, verts[ia])) continue;
        C = vertexRGB;
        ca = ia * 3;
      } else if ((lit || vertexColors) && faceColour(g, mat, color, tint, verts[ia], lit, vertexColors)) C = faceRGB;
      const contactLight = (mesh.userData.nsShade || mat).userData?.nsMappedLight?.value;
      if (contactLight?.w > 0 && !corticalPass) {
        // Compact fallback blends a translucent tissue colour with a deeper,
        // position-anchored charge. The existing mesh and triangle pass are reused.
        const v = verts[ia], pos=g.attributes.position;
        const stripe = Math.sin(.18*pos.getY(v)+Math.sin(.083*pos.getX(v))+.054*pos.getZ(v));
        const core = Math.max(0,1-Math.abs(stripe)/.36);
        const gain = Math.min(.94,contactLight.w*(.57+.19*core));
        mappedRGB[0]=C[ca]+(255-C[ca])*gain*contactLight.x;
        mappedRGB[1]=C[ca+1]+(255-C[ca+1])*gain*contactLight.y;
        mappedRGB[2]=C[ca+2]+(255-C[ca+2])*gain*contactLight.z;
        C=mappedRGB; ca=0;
      }
      // a whole triangle of the cortical shell blends its corners' colours; everything else is flat
      const blend = corticalPass && whole;
      for (let j = 1; j + 1 < corners; j++) {
        if (whole) raster(P, o0, o1, o2, C, ca, ib * 3, ic * 3, blend);
        else raster(P, 0, j * 3, (j + 1) * 3, C, ca, 0, 0, false);
        info.render.triangles++;
      }
    }
  }
  // True when vertex v of a cortical piece lies in the cut next to the gap between the halves (not drawn).
  function gapCut(mesh, g, v) {
    const channels = g.attributes,
      gap = channels.nsGap;
    let parts = mesh.userData.nsGap;
    if (gap) {
      gapParts.side = gap.getX(v);
      gapParts.kind = gap.getY(v);
      parts = gapParts;
    }
    if (!parts) return false;
    gapPoint[0] = channels.position.getX(v);
    gapPoint[1] = channels.position.getY(v);
    gapPoint[2] = channels.position.getZ(v);
    return brainGapCut(gapPoint, parts);
  }
  // A lit or vertex-coloured triangle's colour (from its first corner, vertex v) in faceRGB; false when it is the
  // draw's flat colour (a lit face turned straight to the light).
  function faceColour(g, mat, color, tint, v, lit, vertexColors) {
    let shade = 1;
    if (lit) {
      v3.fromBufferAttribute(g.attributes.normal, v).applyNormalMatrix(normalMatrix);
      const lambert = v3.dot(lightDirection);
      shade = 0.42 + 0.58 * Math.max(0, mat.side === THREE.DoubleSide ? Math.abs(lambert) : lambert);
    }
    if (g.attributes.nsTendon && mat.userData?.nsMuscleBase) {
      // These weights locate the game's atlas tendon ends. Suppress ivory on an activated
      // surface so the selected muscle keeps its visible control colour.
      const active = clamp(Math.max(mat.emissive?.r || 0, mat.emissive?.g || 0, mat.emissive?.b || 0) / 0.2, 0, 1);
      const pad = mat.defines?.NS_SPECIMEN_PAD !== undefined;
      const threshold = clamp((g.attributes.nsTendon.getX(v) - MUSCLE_LOOK.tendonCut[0]) / (MUSCLE_LOOK.tendonCut[1] - MUSCLE_LOOK.tendonCut[0]), 0, 1);
      const mask = (pad ? 0.92 : threshold * threshold * (3 - 2 * threshold) * MUSCLE_LOOK.tendonMix) * (1 - active);
      const tissue = pad ? padTint : MUSCLE_LOOK.tendon;
      tmpTint.setRGB(color.r + (tissue[0] - color.r) * mask, color.g + (tissue[1] - color.g) * mask,
        color.b + (tissue[2] - color.b) * mask);
      tinted(faceRGB, 0, mat, tmpTint, tint, shade);
      return true;
    }
    if (vertexColors) {
      tmpTint.setRGB(vertexColors.getX(v) * tint.r, vertexColors.getY(v) * tint.g, vertexColors.getZ(v) * tint.b);
      tinted(faceRGB, 0, mat, color, tmpTint, shade);
      return true;
    }
    if (shade === 1) return false;
    tinted(faceRGB, 0, mat, color, tint, shade);
    return true;
  }
  // Draw jobs are kept between frames (one record per draw, reused): no object, closure or matrix copy per mesh.
  const jobs = [],
    jobPool = [];
  let jobCount = 0,
    jobCamera = null,
    lightPower = 0;
  function pushJob(o, g, m, s, c, matrix, tint, size, d) {
    if (!(m?.visible && m.colorWrite !== false && c > 0)) return;
    let job = jobPool[jobCount];
    if (!job)
      jobPool[jobCount] = job = {
        o: null,
        g: null,
        m: null,
        matrix: null,
        s: 0,
        c: 0,
        tint: null,
        size: 0,
        d: 0,
        ownMatrix: new THREE.Matrix4(),
        ownTint: new THREE.Color()
      };
    job.o = o;
    job.g = g;
    job.m = m;
    job.matrix = matrix === o.matrixWorld ? matrix : job.ownMatrix.copy(matrix);
    job.s = s;
    job.c = c;
    job.tint = tint === white ? white : job.ownTint.copy(tint);
    job.size = size;
    job.d = d;
    jobs[jobCount++] = job;
  }
  function addJob(o, g, total, matrix, sub, subStart, subCount, tint) {
    const camera = jobCamera;
    if (!g.boundingSphere) g.computeBoundingSphere();
    sphere.copy(g.boundingSphere).applyMatrix4(matrix);
    if (o.frustumCulled && !frustum.intersectsSphere(sphere)) return;
    const dist = Math.max(camera.near, sphere.center.distanceTo(camera.position));
    const heightForDetail = handheldDisplay ? cssH : h;
    const projectedSize = (heightForDetail * sphere.radius * Math.abs(camera.projectionMatrix.elements[5])) / dist;
    const start = Math.max(sub ? subStart ?? 0 : 0, g.drawRange.start, 0),
      end = Math.min(
        total,
        g.drawRange.start + g.drawRange.count,
        sub ? subStart + subCount : Infinity
      );
    if (end <= start) return;
    if (Array.isArray(o.material)) {
      const groups = g.groups;
      for (let k = 0; k < groups.length; k++) {
        const group = groups[k];
        const lo = Math.max(start, group.start),
          hi = Math.min(end, group.start + group.count);
        pushJob(o, g, o.material[group.materialIndex], lo, hi - lo, matrix, tint, projectedSize, dist);
      }
    } else {
      // On WebGL loss, each muscle still owns its current tissue colour and activation
      // even if its former GPU draw used a material shared across the skinning family.
      pushJob(o, g, o.userData.nsShade || o.material, start, end - start, matrix, tint, projectedSize, dist);
    }
  }
  function collect(o) {
    if (o.isDirectionalLight && o.intensity > lightPower) {
      lightDirection
        .setFromMatrixPosition(o.matrixWorld)
        .sub(lightTarget.setFromMatrixPosition(o.target.matrixWorld))
        .normalize();
      lightPower = o.intensity;
    }
    if (!(o.isMesh || o.isLine || o.isPoints) || !o.layers.test(jobCamera.layers)) return;
    const g = o.geometry;
    if (!g?.attributes?.position) return;
    const total = g.index?.count ?? g.attributes.position.count;
    if (o.isBatchedMesh) {
      for (let i = 0; i < o.maxInstanceCount; i++) {
        if (!o._instanceInfo?.[i]?.active || !o.getVisibleAt(i)) continue;
        const range = o.getGeometryRangeAt(o.getGeometryIdAt(i), batchRange);
        o.getMatrixAt(i, inst);
        world.multiplyMatrices(o.matrixWorld, inst);
        addJob(o, g, total, world, true, range.start, range.count, white);
      }
    } else if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, inst);
        world.multiplyMatrices(o.matrixWorld, inst);
        const tint = o.instanceColor ? instanceTint : white;
        if (o.instanceColor) o.getColorAt(i, tint);
        addJob(o, g, total, world, false, 0, 0, tint);
      }
    } else addJob(o, g, total, o.matrixWorld, false, 0, 0, white);
  }
  function render(scene, camera) {
    if (!image) resize(canvas.clientWidth || 1, canvas.clientHeight || 1, 1);
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    area();
    if (api.autoClear) {
      const paintedRoom = paintExam(scene,camera);
      clear(!paintedRoom, true, scene.background?.isColor ? scene.background : clearFallback);
      if(!paintedRoom)applyBackground(scene);
      diagnostics.visiblePixels = 0;
    }
    const counts = info.render;
    counts.frame = counts.frame + 1;
    counts.calls = 0;
    counts.triangles = 0;
    counts.lines = 0;
    counts.points = 0;
    diagnostics.objects = diagnostics.skippedMaterials = diagnostics.emptyObjects = 0;
    const contact = scene.userData?.nsExamination;
    spotStrength = contact?.strength || 0;
    if (spotStrength) {
      spotX = contact.x*w; spotY = contact.y*h;
      spotWidth = 1/Math.max(1, Math.min(w,h)*0.115);
    }
    jobCount = 0;
    jobCamera = camera;
    lightPower = 0;
    scene.traverseVisible(collect);
    if (jobs.length !== jobCount) jobs.length = jobCount;
    jobs.sort(byDrawOrder);
    for (let k = 0; k < jobCount; k++) {
      const j = jobs[k];
      mvp.multiplyMatrices(pv, j.matrix);
      normalMatrix.getNormalMatrix(j.matrix);
      reversed = j.matrix.determinant() < 0;
      drawRange(j.o, j.g, j.m, j.s, j.c, j.tint, j.size);
      counts.calls++;
    }
    diagnostics.objects = jobCount;
    // keep no scene object alive through the reused records
    for (let k = 0; k < jobCount; k++) {
      const j = jobs[k];
      j.o = j.g = j.m = j.matrix = j.tint = null;
    }
    jobCamera = null;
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
    setMobileHighDetail(high) { mobileHighDetail = Boolean(high); },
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
      rgba = colourWords = null;
      zbuf = motorMask = null;
      capacity = 0;
      clipXYZW = new Float32Array(0);
      screenXYZ = new Float64Array(0);
      inFront = new Uint8Array(0);
      vertexRGB = new Float64Array(0);
      jobs.length = jobPool.length = 0;
    }
  };
  resize(canvas.clientWidth || 1, canvas.clientHeight || 1, handheldDisplay ? doc.defaultView.devicePixelRatio : 1);
  return api;
}

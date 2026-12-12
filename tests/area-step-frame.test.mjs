/** An area key with a limb chosen (9 December 2026; tests/browser-keyboard-only.mjs failed at "an arrow key aims at an
 * area and it moves"): with a limb chosen, the picture is shifted up or down so that the limb's hand or foot keeps its
 * height on the screen (ns-app limbFraming, ns-scene-three frameLimbAtHeight: the camera's view window is offset, its
 * place and turn are not), and the frame aims the crosshair's ray through that shifted window (aimRay). The area step
 * solved its look for the camera's own line, so the crosshair came to rest beside the area it named. Checked here, with
 * the renderer's own camera arithmetic: the crosshair's ray under such a shift is the camera's line turned in pitch by an
 * amount that depends on the shift and the lens only, not on the look, so the turn measured on the camera as drawn
 * aims any look the step tries; and that the step uses it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE = await import(path.join(repo, 'vendor/three.module.js'));
const NC = await import(path.join(repo, 'scene/src/ns-camera.mjs'));
const appSrc = fs.readFileSync(path.join(repo, 'scene/src/ns-app.mjs'), 'utf8');

/** The ray through the middle of the window of a camera turned to (yaw, pitch), its window shifted by `offset` of its
 * height as frameLimbAtHeight shifts it. */
function crosshairRay(fov, aspect, offset, yaw, pitch) {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.03, 100);
  cam.position.set(0.1, 1.6, 0.2);
  cam.rotation.set(pitch, yaw, 0, 'YXZ');
  if (offset) cam.setViewOffset(aspect, 1, 0, offset, aspect, 1);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  const p = new THREE.Vector3(0, 0, 0.5).unproject(cam).sub(cam.position).normalize();
  return [p.x, p.y, p.z];
}
const angle = (a, b) => Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

test('the crosshair under a shifted window: the camera\'s line turned in pitch by the same amount for every look', () => {
  const DEG = Math.PI / 180;
  for (const [fov, aspect] of [[60, 1280 / 720], [70, 390 / 844], [55, 1600 / 900]]) for (const offset of [-0.31, -0.12, 0.08, 0.22]) {
    // the turn measured on the camera as drawn (one look) ...
    const y0 = 12 * DEG, p0 = -8 * DEG, turn = NC.lookOfDirection(crosshairRay(fov, aspect, offset, y0, p0)).pitch - p0;
    assert.ok(Math.abs(turn) > 0.01, `a shift turns the crosshair's ray (${(turn / DEG).toFixed(2)} degrees)`);
    assert.ok(Math.abs(NC.lookOfDirection(crosshairRay(fov, aspect, offset, y0, p0)).yaw - y0) < 1e-9, 'never sideways');
    // ... added to the line of any other look gives that look's crosshair ray
    for (const [y, p] of [[0, 0], [-40 * DEG, 25 * DEG], [75 * DEG, -30 * DEG], [170 * DEG, 10 * DEG]]) {
      const line = NC.gazeDirection(y, p), l = NC.lookOfDirection(line);
      const aimed = NC.gazeDirection(l.yaw, l.pitch + turn), truth = crosshairRay(fov, aspect, offset, y, p);
      assert.ok(angle(aimed, truth) < 1e-6, `fov ${fov}, shift ${offset}, look ${(y / DEG).toFixed(0)}/${(p / DEG).toFixed(0)}: ${angle(aimed, truth)} rad apart`);
      // (and the camera's own line is not the crosshair's: what the step aimed before)
      assert.ok(angle(line, truth) > 0.01);
    }
  }
  // no shift: the crosshair's ray is the camera's line
  assert.ok(angle(crosshairRay(60, 1.5, 0, 0.3, 0.2), NC.gazeDirection(0.3, 0.2)) < 1e-6);
});

test('the area step aims the crosshair\'s ray while the picture is shifted for the chosen limb, as the frame aims it', () => {
  const i = appSrc.indexOf('const crossTurn = () => {'), j = appSrc.indexOf('const pitchRange = c => {', i);
  assert.ok(i > 0 && j > i, 'the step has its crosshair turn');
  const step = appSrc.slice(i, j);
  // only where the frame aims through the shifted window (aimRay's own condition), measured once a step on the camera as drawn
  assert.match(step, /if \(!\(limbFraming && limbFraming\.offset && firstPersonNow\(\)\) \|\| !sceneFn\('rayAt'\) \|\| !sceneFn\('cameraState'\)\) return crossPitch;/);
  assert.match(step, /callScene\('rayAt', size\.width \/ 2, size\.height \/ 2\), c = callScene\('cameraState'\)/);
  assert.match(step, /NC\.lookOfDirection\(r\.dir\)\.pitch - c\.pitch/);
  // every look the step tries with the player's camera is turned by it
  assert.match(step, /const g = NC\.playerCameraPose\(cam, playerCamera, c\)\.gazeRay, turn = g \? crossTurn\(\) : 0;\s*if \(!turn\) return g;\s*const l = NC\.lookOfDirection\(g\.dir\);\s*return \{ origin: g\.origin, dir: NC\.gazeDirection\(l\.yaw, l\.pitch \+ turn\) \};/);
  assert.ok(appSrc.indexOf('if (aimNow.pointer || (limbFraming?.offset && firstPersonNow())) {') > j, 'the frame aims through the same shifted window');
  // the shift itself is not touched by the step
  assert.doesNotMatch(step, /frameLimbAtHeight|limbFraming\s*=/);
});

// Optical examination changes the reflected light only. The simulation owns input and time.
export function createExaminationLight({ THREE, canvas, keyLight, rimLight, rawDirection }) {
  const doc = canvas.ownerDocument;
  const events = new AbortController();
  const options = { passive: true, signal: events.signal };
  const motion = doc?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const direction = { value: new THREE.Vector3(...rawDirection).normalize() };
  const spot = { value: new THREE.Vector4(0, 0, 1, 0) };
  const pointer = { x: 0, y: 0, strength: 0 };
  let elapsed = 0, touchTimer;

  function point(event) {
    if (event.isPrimary === false || doc?.pointerLockElement) return;
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    pointer.x = (event.clientX - r.left) / r.width;
    pointer.y = (event.clientY - r.top) / r.height;
    pointer.strength = event.buttons || event.type === 'pointerdown' ? 0.75 : 0.48;
    clearTimeout(touchTimer);
    if (event.pointerType === 'touch') touchTimer = setTimeout(clear, 480);
  }
  function clear() { pointer.strength = 0; }
  for (const type of ['pointermove', 'pointerdown']) canvas.addEventListener(type, point, options);
  // A touch contact leaves the pointer surface immediately after pointerup.
  // Keep the short light long enough for the next rendered frame.
  canvas.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') clear(); }, options);
  canvas.addEventListener('pointercancel', clear, options);
  doc?.addEventListener('pointerlockchange', clear, options);

  function frame(dt, live, width, height) {
    const roam = live && !motion?.matches;
    if (roam) elapsed += Math.max(0, Math.min(dt, 250)) * 0.00048;
    const x = roam ? 0.69 * Math.sin(elapsed) : 0;
    const y = roam ? 0.14 * Math.sin(1.7 * elapsed) : 0;
    direction.value.set(rawDirection[0] + x, rawDirection[1] + y, rawDirection[2]).normalize();
    keyLight.position.set(0.6 + 2.0*x, 1.2 + 2.0*y, 0.8);
    rimLight.position.set(-0.35 - 0.85*x, 0.7 - y, -1.4);
    const size = Math.max(1, Math.min(width, height) * 0.115);
    if (!live) clear();
    spot.value.set(pointer.x*width, (1-pointer.y)*height, 1/size, pointer.strength);
  }

  function bind(shader) {
    Object.assign(shader.uniforms, { nsExamDirection: direction, nsExamSpot: spot });
    const hook = '#include <opaque_fragment>';
    shader.fragmentShader = 'uniform vec3 nsExamDirection;\nuniform vec4 nsExamSpot;\n' + shader.fragmentShader.replace(hook,
      `float nsExamRad = length(gl_FragCoord.xy - nsExamSpot.xy) * nsExamSpot.z;\n` +
      `outgoingLight *= 1.0 + nsExamSpot.w * (1.0 - smoothstep(0.0, 1.0, nsExamRad));\n${hook}`);
  }
  return { frame, bind, pointer, dispose() { events.abort(); clearTimeout(touchTimer); } };
}

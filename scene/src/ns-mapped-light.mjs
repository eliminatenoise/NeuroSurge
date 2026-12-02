/** Display light for a confirmed game action, attached to its motor key and mapped muscle. */
export const MAPPED_EYE_SHARE = 0.045;

// Single-pass optical approximation. A thin surface transmits light from a procedural
// core sampled farther along the eye ray, below that surface. Distances are scene metres.
export function patchMappedDepth(fragment, colour, level) {
  const hook = '#include <opaque_fragment>';
  if (!fragment.includes(hook)) return fragment;
  return fragment.replace(hook, `
    if (${level} > 0.0001) {
      float nsStrength = clamp(${level}, 0.0, 1.5);
      float nsFacing = abs(dot(normalize(normal), normalize(vViewPosition)));
      float nsPath = 0.0035 / max(0.32,nsFacing);
      vec3 nsInterior = cameraPosition + ((-vViewPosition - normalize(vViewPosition)*nsPath) * mat3(viewMatrix));
      float nsField = sin(180.0*nsInterior.y + sin(83.0*nsInterior.x) + 54.0*nsInterior.z);
      float nsInnerArc = 1.0-smoothstep(0.06,0.36,abs(nsField));
      float nsTransmission = (0.17+0.15*nsFacing)*min(nsStrength,1.0);
      vec3 nsOriginColour = clamp(${colour},0.0,1.0);
      vec3 nsCore = nsOriginColour*(1.25+2.10*nsInnerArc);
      outgoingLight = mix(outgoingLight,nsCore,nsTransmission) + nsOriginColour*nsStrength*0.36;
    }
    ${hook}`);
}

export function createMappedLight(THREE, composePatch) {
  const active = new Set();
  const links = [];
  let peak = 0;
  function prepare(material) {
    if (!material || material.userData.nsMappedLight) return;
    const signal = { value: new THREE.Vector4(0, 0, 0, 0) };
    material.userData.nsMappedLight = signal;
    composePatch(material, 'ns-mapped-endpoints-1', shader => {
      // Shared muscle materials read each posed mesh's own emission row.
      if (material.userData.nsMappedShared) return;
      shader.uniforms.nsMappedLight = signal;
      shader.fragmentShader = 'uniform vec4 nsMappedLight;\n' + patchMappedDepth(shader.fragmentShader,'nsMappedLight.rgb','nsMappedLight.a');
    });
    material.needsUpdate = true;
  }
  function mark(material, hue, gain) {
    if (!material || !(gain > 0)) return;
    prepare(material);
    const v = material.userData.nsMappedLight.value;
    if (gain <= v.w) return;
    v.set(0.28 + 0.72*hue[0], 0.52 + 0.48*hue[1], 0.78 + 0.22*hue[2], gain);
    active.add(material);
  }
  return {
    prepare,
    sites(source,own,mirror,hue,strength) {
      const gain = Math.min(1.5,1.5*Math.sqrt(Math.max(0,strength)));
      mark(source,hue,gain); mark(own,hue,gain); mark(mirror,hue,gain);
      peak=Math.max(peak,gain);
    },
    begin() {
      for (const material of active) material.userData.nsMappedLight.value.w = 0;
      active.clear(); links.length = 0; peak = 0;
    },
    connect(region, action, target, side, source, tissue, hue, strength) {
      const gain = Math.min(1.5, 1.5 * Math.sqrt(Math.max(0, strength)));
      if (!(gain > 0)) return;
      mark(source, hue, gain); mark(tissue, hue, gain);
      peak = Math.max(peak, gain);
      links.push({region, action, target, side, gain});
    },
    eyes(balls) {
      if (peak) for (const eye of balls) mark(eye.material, [0.20,0.48,0.80], MAPPED_EYE_SHARE*peak);
    },
    inspect() { return {links:links.map(row=>({...row})),peak,eyeShare:MAPPED_EYE_SHARE}; }
  };
}

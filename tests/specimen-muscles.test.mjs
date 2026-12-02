import assert from 'node:assert/strict';
import test from 'node:test';
import {MUSCLE_LOOK, MUSCLE_STEP, SPECIMEN_GROUP_TONES, linearOkLab, muscleGroupBaseInto, muscleGroupTone, specimenMuscleColorInto} from '../scene/src/ns-colors.mjs';
import {patchMuscleLookShaders} from '../scene/src/ns-scene-three.mjs';

test('the specimen colours preserve the spacing of the displayed light and warm steps in a muscle group', () => {
  for (const group of ['forearmFlexors','forearmExtensors','upperArmFlexors','upperArmExtensors','thighFront','thighBack','shinFront','calf']) {
    const original = muscleGroupTone(group);
    const target = SPECIMEN_GROUP_TONES[original.name];
    const rest = linearOkLab(specimenMuscleColorInto(group, original.linear.slice()));
    assert.ok(Math.abs(rest[1] - target.lab[1]) < 1e-6);
    assert.ok(Math.abs(rest[2] - target.lab[2]) < 1e-6);
    for (const layer of ['outer', 'deep']) {
      const steps = [];
      for (const light of MUSCLE_STEP.steps) for (const warmth of MUSCLE_STEP.warm.steps) {
        const rgb = muscleGroupBaseInto(group, 'test', layer, [0,0,0], undefined, undefined, light, MUSCLE_STEP, warmth);
        const before = linearOkLab(rgb), after = linearOkLab(specimenMuscleColorInto(group, rgb));
        assert.ok(Math.abs(after[0] - before[0]) < 1e-6);
        steps.push({before, after});
      }
      const distance = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
      for (const a of steps) for (const b of steps)
        assert.ok(Math.abs(distance(a.before,b.before) - distance(a.after,b.after)) < 1e-6);
    }
  }
});

test('compact WebGL uses the same ivory tendon mask without loading or filtering a fibre map', () => {
  const vs = '#include <begin_vertex>';
  const fs = ['uniform vec3 emissive;', 'vec3 vViewPosition;', 'reflectedLight', '#include <color_fragment>', '#include <roughnessmap_fragment>', '#include <emissivemap_fragment>', '#include <aomap_fragment>'].join('\n');
  const full = patchMuscleLookShaders(vs, fs, MUSCLE_LOOK.tendonCut);
  const compact = patchMuscleLookShaders(vs, fs, MUSCLE_LOOK.tendonCut, true);
  assert.match(full.fragmentShader, /texture2D\(nsSpecimenMap/);
  assert.doesNotMatch(compact.fragmentShader, /texture2D\(nsSpecimenMap|sampler2D nsSpecimenMap|float nsVNoise\(/);
  for (const {fragmentShader} of [full,compact]) assert.match(fragmentShader, /mix\( diffuseColor.rgb, nsMuscleTendon.rgb, nsMTd \)/);
});

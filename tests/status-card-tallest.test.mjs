// The status card's tallest state (ns-scene-three statusCardTallestWords). On a small upright phone at the full reading
// level the colour key was shown or not from the status card's height of the moment: at 360x640 the card grew by a line
// while a movement button or Grip was held (the colour link's words join the note while an area is switched on), the
// key no longer fitted under it and went, and came back about a second after the button was let go. The key is now
// chosen from a copy of the card with the words of its tallest state, a limb chosen and a button or Grip held, once
// for each window size, reading level and tutorial goal; tests/browser-phone-layout.mjs counts the key's changes on
// the phones themselves.
import assert from 'node:assert/strict';
import test from 'node:test';
import { statusCardTallestWords } from '../scene/src/ns-scene-three.mjs';
import { GLOW, HUD } from '../scene/src/ns-text.mjs';

const LIMBS = ['rightArm', 'rightLeg', 'leftLeg'].flatMap(l => [HUD.controllingLimb(l), HUD.controllingLimbTouch(l)]);
const longest = LIMBS.reduce((a, b) => (b.length > a.length ? b : a), '');

test('with no limb chosen, the card is measured with the longest limb line and the colour link\'s words in front of the note', () => {
  const w = statusCardTallestWords({ note: 'Grip holds the brain', space: '', guide: '', spoken: '', legend: GLOW.legend, limbLines: LIMBS });
  assert.equal(w.note, `${GLOW.legend} · Grip holds the brain`);
  assert.equal(w.space, longest);
  assert.match(w.space, /^Hold Out, In, Left or Right to move your right (hand|foot)\./);
  assert.equal(w.guide, '');
});

test('the words already shown are kept where they are as long: the chosen limb\'s line, a note with the colour link', () => {
  const space = `${HUD.controllingLimbTouch('rightArm')} · Grip holds the right arm`;
  const note = `${GLOW.legend} · Grip: nothing to hold here`;
  const w = statusCardTallestWords({ note, space, guide: 'Try this (2 of 10): Tap the same area again.', spoken: 'Try this (2 of 10): Tap the same area again.', legend: GLOW.legend, limbLines: LIMBS });
  assert.equal(w.note, note);
  assert.equal(w.space, space);
  assert.equal(w.guide, 'Try this (2 of 10): Tap the same area again.');
  // an empty note gets the colour link's words alone
  assert.equal(statusCardTallestWords({ legend: GLOW.legend, limbLines: LIMBS }).note, GLOW.legend);
});

test('in the tutorial the goal line is in the card even while it floats beside the brain or is blank for a moment', () => {
  const spoken = 'Try this (1 of 10): Tap a coloured area on the brain. Lift your finger to move its body part.';
  assert.equal(statusCardTallestWords({ guide: '', spoken, legend: GLOW.legend, limbLines: LIMBS }).guide, spoken);
  // ("Nice!" in front of the next goal: the longer of the two)
  assert.equal(statusCardTallestWords({ guide: `Nice! ${spoken}`, spoken, legend: GLOW.legend, limbLines: LIMBS }).guide, `Nice! ${spoken}`);
  // free play: no goal, and no line made up
  assert.equal(statusCardTallestWords({ guide: '', spoken: '', legend: GLOW.legend, limbLines: LIMBS }).guide, '');
});

// 16 December 2026: the movement's line, which comes and goes too ("Arm relaxing back to rest" for a moment after a
// button or Grip lets go): at 360x640 in free play it took the card 17 px past its measured foot and 3 px onto the key.
test('the movement\'s line is measured at the longer of the one shown and the relaxing arm\'s line', () => {
  const pulseLines = [HUD.pulseResidual];
  assert.equal(statusCardTallestWords({ legend: GLOW.legend, limbLines: LIMBS, pulseLines }).pulse, HUD.pulseResidual, 'none shown: the relaxing line');
  const long = 'Simulated signal: Bend left wrist toward the palm (0.6 s left)';
  assert.equal(statusCardTallestWords({ legend: GLOW.legend, limbLines: LIMBS, pulse: long, pulseLines }).pulse, long, 'a longer one shown is kept');
  assert.equal(statusCardTallestWords({ legend: GLOW.legend, limbLines: LIMBS }).pulse, '', 'nothing given: no line made up');
});

// On a touch page the status card's lines name the touch buttons, not keys (ns-text touchHudLine, applied by ns-app to
// the status card's lines while the touch set shows). At the full reading level on a phone the card said "Space holds
// the brain" and "Shift: the brain behind it" under the crosshair's line, "Press E to go back" after View, "Let go of
// Space and they stay" while Turn was held, and "W moves it farther, S nearer, and A/D sideways. Let go of Space" while
// Grip held the brain: keys a touch player does not have. tests/browser-touch-hud-words.mjs plays it on a phone.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as NT from '../scene/src/ns-text.mjs';

// words a touch player cannot act on: keys, the mouse, a click, Space's double tap (a lone A is left out: "A rough map")
const KEY_WORDS = /\b(?:Press|press|Enter|Esc|Space|Shift|[Cc]lick|mouse|cursor|pointer|keys?|Double tap)\b|(?:^|[\s(])[WSDERM](?=[\s,).:/]|$)|\bA\/D\b|\bW\/A\/S\/D\b/;
const H = NT.HUD;
const lines = {
  holds: H.controlTargets({ front: 'brain' }),
  mirrorAndBehind: H.controlTargets({ front: 'mirror', behind: 'brain' }),
  limbChosen: H.controlTargets({ front: 'leftLeg', behind: 'area', area: 'Left toes', limbsChosen: true }),
  trunk: H.controlTargets({ front: 'trunk', behind: 'trunk' }),
  reach: H.controlTargets({ front: 'mirror', behind: 'brain', reach: true }),
  arrow: H.controlTargets({ front: 'arrow', behind: 'brain' }),
  third: H.thirdPerson, first: H.firstPerson,
  holding: H.holdingItem('brain', false), holdingKept: H.holdingItem('mirror', true), grabbing: H.grabbing,
  turnHeld: H.spaceHeld, turnLetGo: H.spaceReleased, turnStep: H.turnStep, turnHint: `Left forearm: palm up${H.rotationHint}`,
  limb: H.controllingLimb('leftArm'), holdingLimb: H.holdingLimb('leftArm', false), slow: H.slowComputerTry, viewWhile: H.viewWhileHolding,
  // the other three limbs' lines name the hand or foot (a phone at 320x568 showed "W/A/S/D move your right hand" with
  // the right arm chosen), a view change the pose refuses, and the brain out of sight
  limbRightHand: H.controllingLimb('rightArm'), limbRightFoot: H.controllingLimb('rightLeg'), limbLeftFoot: H.controllingLimb('leftLeg'),
  holdingRightHand: H.holdingLimb('rightArm', false), holdingLeftFootKept: H.holdingLimb('leftLeg', true),
  viewKept: H.viewKept, brainAway: H.brainAwayHint, turnedFar: H.turnedFarHint
};

test('every status-card line a touch player can meet names keys on a desktop page and none on a touch page', () => {
  for (const [name, line] of Object.entries(lines)) {
    assert.match(line, KEY_WORDS, `${name}: the desktop words name a key (${line})`);
    const touch = NT.touchHudLine(line);
    assert.doesNotMatch(touch, KEY_WORDS, `${name}: ${touch}`);
  }
});

test('the touch words name what the touch set does', () => {
  const t = name => NT.touchHudLine(lines[name]);
  assert.equal(t('holds'), 'Grip holds the brain');
  assert.equal(t('mirrorAndBehind'), 'Grip holds the mirror body', 'no reach behind: the touch set has no Shift');
  assert.equal(t('limbChosen'), 'Grip chooses your left leg');
  assert.equal(t('trunk'), 'Grip: nothing to hold here');
  assert.equal(t('reach'), '');
  assert.equal(t('third'), 'Third-person view: you see your own back. Tap View to go back.');
  assert.equal(t('first'), 'Back in your own eyes. Tap View to see your back again.');
  assert.equal(t('holding'), 'Holding the brain. Turn your view to carry it. Out moves it farther, In nearer, and Left and Right sideways. Let go of Grip to leave it there.');
  assert.equal(t('turnHeld'), 'Turn held: all four limbs keep turning slowly (simulated). Let go of Turn and they stay.');
  assert.equal(t('turnStep'), 'Turn: every limb turns once (simulated)');
  assert.equal(t('turnHint'), 'Left forearm: palm up · tap Turn: all limbs turn');
  assert.equal(t('slow'), 'Try Picture quality: Low on the pause page.');
  assert.equal(t('viewWhile'), 'Let go of Grip first, then tap View.');
  assert.equal(t('limbRightHand'), 'Hold Out, In, Left or Right to move your right hand. Slide up or down on empty space to raise or lower it.');
  assert.equal(t('limbLeftFoot'), 'Hold Out, In, Left or Right to move your left foot. Slide up or down on empty space to raise or lower it.');
  assert.match(t('holdingRightHand'), /^Holding your right hand: drag empty space sideways, up or down\. Out moves it farther/);
  assert.match(t('viewKept'), /then tap View again\.$/);
  assert.equal(t('brainAway'), 'Lost the brain? Tap Pause, then Reset brain view to bring it back.');
  // several parts in one line: each is changed, a Shift part is left out
  assert.equal(NT.touchHudLine(`${lines.mirrorAndBehind} · ${lines.third}`), 'Grip holds the mirror body · Third-person view: you see your own back. Tap View to go back.');
});

test('the chosen limb\'s line reads the same whether the frame takes the touch line or the card\'s touch words make it', () => {
  // two ways reach a touch page: the frame picks HUD.controllingLimbTouch after a finger's press, and touchHudLine turns
  // the key line while the touch set shows; both must give one sentence
  for (const limb of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']) assert.equal(NT.touchHudLine(H.controllingLimb(limb)), H.controllingLimbTouch(limb), limb);
});

test('a line that names no key is left as it is', () => {
  for (const line of [H.qualifier, 'Looking at: brain glass, not a motor area (nothing switches on)', 'A rough map (representative).', '', null]) assert.equal(NT.touchHudLine(line), line);
});

test('on a touch page the information card\'s brain-glass lines name Grip and a tap, not Space and a click', async () => {
  // At the full reading level a phone's information card said "hold Space here to carry the brain" on the brain's glass,
  // and "Click a muscle ... Space on an arm or a leg chooses that limb" where the player's body was in front of it.
  const { infoOverlayModel } = await import('../scene/src/ns-app.mjs');
  const gazes = { glass: { target: 'glass' }, own: { target: 'glass', coveredBy: 'own' }, mirror: { target: 'glass', coveredBy: 'mirror' } };
  for (const [name, gaze] of Object.entries(gazes)) {
    const keys = infoOverlayModel({ gaze }), touch = infoOverlayModel({ gaze, touch: true });
    assert.match(keys.explanation, /\bSpace\b/, `${name}: the key words stay without the touch set`);
    assert.doesNotMatch(touch.explanation, KEY_WORDS, `${name}: ${touch.explanation}`);
    assert.match(touch.explanation, /\bGrip\b/, name);
    assert.notEqual(touch.key, keys.key, `${name}: a new key, so the card is drawn again when the touch set comes or goes`);
    assert.equal(touch.title, keys.title, name);
  }
});

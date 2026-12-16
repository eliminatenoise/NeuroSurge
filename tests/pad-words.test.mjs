// 16 December 2026: while a controller is in use, the status card's lines, the tips and the tutorial's lines name the
// controller's buttons, not keys (ns-text padHudLine, TIP_PAD, GUIDE.padGoals; ns-app applies them from the
// controller's first press until a key or a pointer press, unless the touch set shows). A controller player read "Space
// holds the brain", "Press E to go back", "W/A/S/D move your right hand" and the tutorial's "Press S to draw the chosen
// limb in": keys a controller does not have. tests/browser-pad-words.mjs plays it with an emulated controller.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as NT from '../scene/src/ns-text.mjs';
import { guideView, createGuide } from '../scene/src/ns-guide.mjs';
import { quietPromptText, quietPromptKeys } from '../scene/src/ns-quiet.mjs';

// words a controller player cannot act on: keys, the mouse, a click, Space's double tap ("press" stays: a controller's
// buttons are pressed; a lone A, X or Y is a button)
const KEY_WORDS = /\b(?:Enter|Esc|Space|Shift|[Cc]lick|mouse|cursor|pointer|keys?|Double tap)\b|(?:^|[\s(])[WSDERM](?=[\s,).:/]|$)|\bA\/D\b|\bW\/A\/S\/D\b/;
const H = NT.HUD;
const lines = {
  holds: H.controlTargets({ front: 'brain' }),
  mirrorAndBehind: H.controlTargets({ front: 'mirror', behind: 'brain' }),
  limbChosen: H.controlTargets({ front: 'leftLeg', behind: 'area', area: 'Left toes', limbsChosen: true }),
  trunk: H.controlTargets({ front: 'trunk', behind: 'trunk' }),
  reach: H.controlTargets({ front: 'mirror', behind: 'brain', reach: true }),
  third: H.thirdPerson, first: H.firstPerson,
  holding: H.holdingItem('brain', false), holdingKept: H.holdingItem('mirror', true), grabbing: H.grabbing,
  turnHeld: H.spaceHeld, turnLetGo: H.spaceReleased, turnStep: H.turnStep, turnHint: `Left forearm: palm up${H.rotationHint}`,
  limbRightHand: H.controllingLimb('rightArm'), limbLeftFoot: H.controllingLimb('leftLeg'),
  holdingLimb: H.holdingLimb('leftArm', false), holdingLeftFootKept: H.holdingLimb('leftLeg', true),
  slow: H.slowComputerTry, viewWhile: H.viewWhileHolding, viewKept: H.viewKept, brainAway: H.brainAwayHint, turnedFar: H.turnedFarHint
};

test('every status-card line names keys on a desktop page and none while a controller is in use', () => {
  for (const [name, line] of Object.entries(lines)) {
    if (line) assert.match(line, KEY_WORDS, `${name}: the desktop words name a key (${line})`);
    assert.doesNotMatch(NT.padHudLine(line), KEY_WORDS, `${name}: ${NT.padHudLine(line)}`);
  }
});

test('the controller\'s words name what its buttons do', () => {
  const p = name => NT.padHudLine(lines[name]);
  assert.equal(p('holds'), 'Right trigger holds the brain');
  assert.equal(p('mirrorAndBehind'), 'Right trigger holds the mirror body', 'no reach behind: a controller has no Shift');
  assert.equal(p('limbChosen'), 'Right trigger chooses your left leg');
  assert.equal(p('trunk'), 'Right trigger: nothing to hold here');
  assert.equal(p('reach'), '');
  assert.equal(p('third'), 'Third-person view: you see your own back. Press Y to go back.');
  assert.equal(p('turnHeld'), 'Right stick held: all four limbs keep turning slowly (simulated). Let go of the right stick and they stay.');
  assert.equal(p('turnStep'), 'Right stick pressed: every limb turns once (simulated)');
  assert.equal(p('turnHint'), 'Left forearm: palm up · press the right stick: all limbs turn');
  assert.equal(p('holding'), 'Holding the brain. Turn your view to carry it. The left stick moves it farther, nearer and sideways. Let go of the right trigger to leave it there.');
  assert.equal(p('viewWhile'), 'Let go of the right trigger first, then press Y.');
  assert.equal(p('brainAway'), 'Lost the brain? Press Menu, then Reset brain view to bring it back.');
  assert.equal(p('slow'), 'Try Picture quality: Low on the pause page.');
  // the chosen limb's line: the same sentence whether the frame takes HUD.controllingLimbPad or the words turn the key line
  for (const limb of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']) assert.equal(NT.padHudLine(H.controllingLimb(limb)), H.controllingLimbPad(limb), limb);
  assert.equal(H.controllingLimbPad('rightArm'), 'The left stick moves your right hand. Push the right stick up or down to raise or lower it.');
  // a line that names no key is left as it is
  for (const line of [H.qualifier, 'A rough map (representative).', '', null]) assert.equal(NT.padHudLine(line), line);
});

test('the controller\'s tips name its buttons', () => {
  const T = { ...NT.TIP, ...NT.TIP_PAD };
  assert.equal(T.spaceAim('brain', false), 'Right trigger holds the brain');
  assert.equal(T.spaceAim('brain', true), '', 'a controller cannot reach behind');
  assert.equal(T.holding('brain', true).hint, 'Let go of the right trigger.');
  assert.equal(T.limbTaken('rightLeg').hint, 'The left stick and your look move it');
  assert.equal(T.areaEnd(1), 'No more areas this way. Press left on the D-pad to go back.');
  assert.match(T.carryClick('Left thumb'), /^A: /);
  for (const k of ['brainBehind', 'brainAway', 'viewLost', 'viewLostUp', 'viewLostDown']) {
    assert.doesNotMatch(T[k].hint, KEY_WORDS, k);
    assert.match(T[k].hint, /Menu, then Reset brain view/, k);
  }
  assert.doesNotMatch(T.gripHolds(), KEY_WORDS);
});

test('the tutorial\'s lines with a controller: its own words, the same partial lines, and the touch lines first', () => {
  const F = { jointAim: true, thirdPerson: true }; // (the build's features: the tutorial's look and view steps)
  const at = done => createGuide({ tutorial: true, done, features: F });
  const all = ['lookStrip', 'pressArea', 'chooseLimb', 'aimJoint', 'moveHand', 'dragLimb', 'dragBrain', 'orbit', 'thirdPerson', 'readInfo'];
  for (let i = 0; i < all.length; i++) {
    const v = guideView(at(all.slice(0, i)), 0, { pad: true });
    assert.equal(v.goalId, all[i]);
    assert.equal(v.text, NT.GUIDE.padGoals[all[i]], all[i]);
    assert.equal(v.padPrompt, v.text);
    if (all[i] !== 'dragLimb' && all[i] !== 'orbit') assert.doesNotMatch(v.text, KEY_WORDS, `${all[i]}: ${v.text}`); // (the two drags say they need a mouse)
    // the keys' words without the controller, and the touch words on a touch page
    assert.notEqual(guideView(at(all.slice(0, i)), 0, {}).text, v.text, `${all[i]}: the keys' line differs`);
    assert.equal(guideView(at(all.slice(0, i)), 0, { pad: true, touch: true }).padPrompt, undefined, `${all[i]}: touch first`);
  }
  // the step that needs a drag says so
  assert.match(NT.GUIDE.padGoals.dragLimb, /needs a mouse or a touch screen/);
  assert.match(NT.GUIDE.padGoals.orbit, /needs a mouse or a touch screen/);
  // a partial line: in the view from behind, the look step asks for Y
  const s = at(all.slice(0, 3)); s.view = 'third';
  assert.equal(guideView(s, 0, { pad: true }).text, NT.GUIDE.padGoals.aimJointOutside);
  const m = at(all.slice(0, 4)); m.axes = { x: false, z: true };
  assert.equal(guideView(m, 0, { pad: true }).text, NT.GUIDE.padGoals.moveHandNeedX);
});

test('the card\'s short line shows the controller\'s line whole, with no key caps', () => {
  const F = { jointAim: true, thirdPerson: true };
  const v = guideView(createGuide({ tutorial: true, done: ['lookStrip', 'pressArea', 'chooseLimb', 'aimJoint'], features: F }), 0, { pad: true });
  assert.equal(quietPromptText(v, NT.GUIDE.short), NT.GUIDE.padGoals.moveHand);
  assert.equal(quietPromptKeys(v, NT.GUIDE.short), '');
  const k = guideView(createGuide({ tutorial: true, done: ['lookStrip', 'pressArea', 'chooseLimb'], features: F }), 0, {});
  assert.equal(quietPromptText(k, NT.GUIDE.short), NT.GUIDE.short.aimJoint, 'without the controller, the short line as before');
});

test('while a controller is in use the information card\'s brain-glass lines name the right trigger and A', async () => {
  // the card said "hold Space here to carry the brain" on the brain's glass and "Click a muscle ... Space on an arm or a
  // leg chooses that limb" where the player's body was in front of it, as it did on a touch page before its own words
  const { infoOverlayModel } = await import('../scene/src/ns-app.mjs');
  const gazes = { glass: { target: 'glass' }, own: { target: 'glass', coveredBy: 'own' }, mirror: { target: 'glass', coveredBy: 'mirror' } };
  for (const [name, gaze] of Object.entries(gazes)) {
    const keys = infoOverlayModel({ gaze }), pad = infoOverlayModel({ gaze, pad: true }), touch = infoOverlayModel({ gaze, touch: true, pad: true });
    assert.match(keys.explanation, /\bSpace\b/, `${name}: the key words stay without the controller`);
    assert.match(pad.explanation, /\bright trigger\b/, `${name}: ${pad.explanation}`);
    assert.doesNotMatch(pad.explanation, KEY_WORDS, `${name}: ${pad.explanation}`);
    assert.notEqual(pad.key, keys.key, `${name}: the card is drawn again when the words change`);
    assert.match(touch.explanation, /\bGrip\b/, `${name}: on a touch page the touch words come first`);
  }
});

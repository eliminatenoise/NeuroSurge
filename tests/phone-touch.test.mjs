// 2 December 2026 (a phone check of the game at 390x844 with touch): the tutorial, the hint line, the tips, the cards and
// the pause page named keys and the mouse to a player using the on-screen touch buttons; the tutorial's first step and
// its last step ("Press R") could not be done by touch, and none of its steps could be skipped by touch. These tests
// check the pure parts of the fixes, and of the touch tutorial published on main at the same time, as they work
// together: the touch words of the tutorial, the hint and the pause page, the tap that does the first step, the Info
// button and the skip button. (Namespace imports, so a missing part fails its own test.)
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as NG from '../scene/src/ns-guide.mjs';
import * as NQ from '../scene/src/ns-quiet.mjs';
import * as NT from '../scene/src/ns-text.mjs';
import * as NC from '../scene/src/ns-controls.mjs';
import * as NA from '../scene/src/ns-app.mjs';
import { fakeDoc, all, hasClass } from './fake-doc.mjs';

// Words a touch player cannot act on: keys, the mouse, a click.
const KEY_WORDS = /\b(?:Press|press|Enter|Esc|Space|Shift|[Cc]lick|mouse|keys?)\b|\bM:|(?:^|[\s(])[WASDERM](?=[\s,).:]|$)/;
const F = { thirdPerson: true, jointAim: true };

test('a tap at the tutorial\'s first step does that step and only that step; the next tap does the second', () => {
  const tap = { type: 'activate', regionId: 'rh_hand', isLeftArm: false, kind: 'effector', moves: true, source: 'click', touch: true };
  let g = NG.createGuide({ tutorial: true, features: F });
  assert.equal(NG.currentGoal(g), 'lookStrip');
  g = NG.guideStep(g, [tap], 1);
  assert.equal(NG.currentGoal(g), 'pressArea', 'the first tap does step 1 (before: it stayed at step 1)');
  assert.equal(g.done.pressArea, false, 'the same tap does not also do step 2');
  g = NG.guideStep(g, [tap], 4);
  assert.equal(NG.currentGoal(g), 'chooseLimb', 'the second tap does step 2');
  // a mouse click at the first step on an area that moves something does that step too, and only that step (an area
  // switched on directly, as by the look)
  const click = { ...tap }; delete click.touch;
  const m = NG.guideStep(NG.createGuide({ tutorial: true, features: F }), [click], 1);
  assert.equal(NG.currentGoal(m), 'pressArea');
  assert.equal(m.done.pressArea, false);
  // a tap on an area that moves nothing does not do it either, and asks for another colour
  const still = NG.guideStep(NG.createGuide({ tutorial: true, features: F }), [{ ...tap, moves: false }], 1);
  assert.equal(NG.currentGoal(still), 'lookStrip');
  assert.equal(still.lookStill, true);
});

test('a tap on a coloured area, which the game sends as a press of that area, still counts as a tap for the tutorial', async () => {
  // Since the press acts at once on what lies under the press point, ns-app turns a tap on an area into a 'muscle'
  // event with touch set. The activity's mark kept the touch flag only for a 'click', so the touch tutorial never saw
  // the tap and stayed at its first step (a phone check: the card read 1/10 after the tap).
  const { createActivity } = await import('../scene/src/ns-actions.mjs');
  const { DEFAULT_BODY_POSTURE, bodyPostureAngles, bodyPostureLimits } = await import('../scene/src/ns-body.mjs');
  const { BODY_MOTOR_MAP } = await import('../scene/src/ns-bodymap.mjs');
  const H = 1 / 60;
  const A = createActivity({ bodyRest: bodyPostureAngles(DEFAULT_BODY_POSTURE), bodyJointLimits: bodyPostureLimits(DEFAULT_BODY_POSTURE) });
  let s = A.step(A.state, [], 2.5);
  s = A.step(s, [{ type: 'gaze', kind: 'empty', at: 0 }], H);
  const press = { type: 'muscle', regionId: 'rh_knee', actionId: 'rh_knee_flex', regionOnly: false, viaArea: true, at: 0 };
  const tapped = A.stepGated(s, [{ ...press, touch: true }], H);
  assert.equal(tapped.marks.length, 1);
  assert.equal(tapped.marks[0].touch, true, 'the tap\'s mark keeps touch');
  const clicked = A.stepGated(s, [press], H);
  assert.equal(clicked.marks.length, 1);
  assert.equal(clicked.marks[0].touch, undefined, 'a mouse press of the same area is not a tap');
  const guideAfter = out => {
    const evs = NG.guideEventsFromFrame({ prev: { activity: s }, next: out.state, out, bodyMap: BODY_MOTOR_MAP });
    return NG.currentGoal(NG.guideStep(NG.createGuide({ tutorial: true, features: F }), evs, 3, { ...NG.GUIDE_OPTIONS, touch: true }));
  };
  assert.equal(guideAfter(tapped), 'pressArea', 'the tap does the touch tutorial\'s first step');
  assert.equal(guideAfter(clicked), 'lookStrip', 'on a touch page a press that is not a tap does not');
});

test('every touch line of the tutorial names a finger action or a touch button, never a key or the mouse', () => {
  // The touch lines are ns-text GUIDE.touchGoals. The tutorial shows them while a finger was the last pointer
  // (ns-guide guideView with { touch: true }), on the card (ns-quiet quietPromptText) and in the long line.
  const touch = NT.GUIDE.touchGoals, short = NT.GUIDE.short, T = { touch: true };
  assert.ok(touch && typeof touch === 'object', 'ns-text GUIDE.touchGoals');
  const seen = [];
  for (const id of NG.tutorialGoalIds(F)) {
    let g = NG.createGuide({ tutorial: true, features: F });
    for (const other of NG.tutorialGoalIds(F)) { if (other === id) break; g = NG.guideStep(g, [{ type: 'skip' }], 1, T); }
    const views = [NG.guideView(g, 9, T)];
    // the partial lines of the steps that have them
    if (id === 'lookStrip') views.push(NG.guideView(NG.guideStep(g, [{ type: 'activate', isLeftArm: false, kind: 'integration', source: 'click', touch: true, moves: false }], 9, T), 9, T));
    if (id === 'pressArea') views.push(NG.guideView(NG.guideStep(g, [{ type: 'activate', isLeftArm: false, kind: 'integration', source: 'click', touch: true, moves: false }], 9, T), 9, T));
    if (id === 'moveHand') { views.push(NG.guideView(NG.guideStep(g, [{ type: 'move', axis: 'x' }], 9, T), 9, T)); views.push(NG.guideView(NG.guideStep(g, [{ type: 'move', axis: 'z' }], 9, T), 9, T)); }
    if (id === 'thirdPerson' || id === 'aimJoint') views.push(NG.guideView(NG.guideStep(g, [{ type: 'view', mode: 'third' }], 9, T), 9, T));
    for (const v of views) {
      const w = NQ.quietPromptText({ ...v, nice: false }, short);
      assert.ok(w.length > 0, `${id}: the card has a line`);
      assert.equal(w, v.touchPrompt, `${id}: the card shows the touch line`);
      assert.ok(String(v.line).includes(w), `${id}: the long line holds the same words`);
      assert.doesNotMatch(w, KEY_WORDS, `${id}: "${w}" names no key and no mouse`);
      seen.push(w);
    }
  }
  assert.doesNotMatch(touch.aimJoint, /[↑↓]/, 'step 4 shows no up or down arrow: the touch arrows move the limb, a slide turns the look');
  assert.match(touch.aimJoint, /^Slide up or down on empty space/);
  assert.match(touch.lookStrip, /^Tap /);
  assert.match(touch.readInfo, /\bInfo\b/);
  assert.match(touch.thirdPerson, /\bView\b/);
  assert.match(touch.dragBrain, /\bGrip\b/);
  // Grip takes what the crosshair is on (often the mirror body after the limb steps), so the line names the aim first
  assert.ok(touch.dragBrain.indexOf('brain') < touch.dragBrain.indexOf('Grip'), 'the aim comes before Grip');
  for (const k of ['finished', 'skip']) assert.doesNotMatch(touch[k], KEY_WORDS, `${k}: ${touch[k]}`);
  assert.ok(new Set(seen).size >= 14, 'the ten steps and their partial lines');
  // without a finger the steps keep their keyboard words
  assert.equal(NQ.quietPromptText({ ...NG.guideView(NG.createGuide({ tutorial: true, features: F }), 9), nice: false }, short), short.lookStrip);
  assert.equal(short.skip, 'Enter: skip');
  assert.match(short.readInfo, /^Press R/);
});

test('the hint line and the pause page name the touch buttons while the touch set is on', () => {
  const playing = { mode: 'playing', locked: false };
  assert.equal(NA.shellToastText(playing, { touch: true }), NT.SHELL.touchLookHint);
  assert.equal(NA.shellToastText(playing), NT.SHELL.dragLookHint, 'desktop keeps the keys (with the look-follows-pointer setting off: drag to look)');
  assert.equal(NA.shellToastText(playing, { cursorLook: true }), 'Move the cursor to look. Click a brain area to activate it.', 'and its own line with the setting on');
  assert.equal(NA.shellToastText({ ...playing, lockFailed: true }, { touch: true }), NT.SHELL.touchLookHint);
  for (const hint of [NT.SHELL.touchLookHint, NT.SHELL.touchControlsHint]) { assert.doesNotMatch(hint, KEY_WORDS, hint); assert.match(hint, /\bPause\b/); }
  const menu = NT.SHELL.touchMenu;
  assert.ok(Array.isArray(menu) && menu.length === NT.SHELL.menu.length, 'one touch group for each group of keys');
  const words = menu.flatMap(g => [g.title, g.note || '', ...g.rows.flat()]).join(' | ');
  assert.doesNotMatch(words, KEY_WORDS, words);
  assert.doesNotMatch(words, /W A S D|Capture mouse/);
  for (const name of ['View', 'Info', 'Pause', 'Grip', 'Tap Turn', 'Drag empty space', 'Limb buttons']) assert.ok(words.includes(name), `names ${name}`);
  // every button of the touch set is named on the page by the word on it (main's Turn button had no row)
  const html = readFileSync(new URL('../scene/example/preview.html', import.meta.url), 'utf8');
  const set = html.slice(html.indexOf('<div id="ns-device-touch"'), html.indexOf('<div id="ns-hud"'));
  const buttons = [...set.matchAll(/<button\b[^>]*>([^<]+)<\/button>/g)].map(m => m[1].trim());
  assert.ok(buttons.includes('Turn') && buttons.length >= 9, `the touch set's buttons: ${buttons.join(', ')}`);
  for (const word of buttons) assert.ok(new RegExp(`\\b${word}\\b`).test(words), `the pause page names the ${word} button`);
  assert.equal(NT.SHELL.resumeTouch, 'Resume');
  // the pictures: the four movement buttons in the W A S D shape, named by the words on them (Out, In, Left and Right,
  // as main's buttons read), Grip in the space bar's place, the three action buttons
  const doc = fakeDoc(), card = doc.createElement('div');
  const root = NA.buildShellMenu(doc, card, menu);
  const caps = all(root, e => hasClass(e, 'ns-menu-key')).map(e => e.textContent);
  assert.deepEqual(caps, ['Out', 'Left', 'In', 'Right', 'Grip', 'View', 'Info', 'Pause']);
  assert.doesNotMatch(words, /[↑↓←→]|\barrows?\b/, 'no arrow signs: the buttons carry words');
  for (const name of ['Hold Out / In', 'Hold Left / Right']) assert.ok(words.includes(name), `names ${name}`);
  const keys = all(NA.buildShellMenu(doc, card, NT.SHELL.menu), e => hasClass(e, 'ns-menu-key')).map(e => e.textContent);
  assert.deepEqual(keys.slice(0, 5), ['W', 'A', 'S', 'D', 'Space'], 'the keyboard page keeps its pictures');
});

test('the touch buttons: Info does what R does, the movement buttons say what they do, and the game is told whether the set is on', () => {
  const html = readFileSync(new URL('../scene/example/preview.html', import.meta.url), 'utf8');
  const set = html.slice(html.indexOf('<div id="ns-device-touch"'), html.indexOf('<div id="ns-hud"'));
  assert.match(set, /<button type="button" data-control="info"[^>]*>Info<\/button>/, 'an Info button among the actions');
  // (the movement buttons carry words, Out, In, Left and Right, so the arrows' caption is gone)
  for (const [hold, word] of [['forward', 'Out'], ['back', 'In'], ['left', 'Left'], ['right', 'Right']]) {
    assert.match(set, new RegExp(`data-hold="${hold}"[^>]*aria-label="${word}, [^"]+"[^>]*>${word}</button>`), `${hold}: ${word}`);
  }
  assert.doesNotMatch(set, /ns-touch-caption/);
  // bindTouchHolds: the Info button calls onInfo; onShown hears the touch choice at the start and on each change
  const target = () => {
    const handlers = new Map();
    return { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(t, f) { handlers.set(t, [...(handlers.get(t) || []), f]); }, removeEventListener(t, f) { handlers.set(t, (handlers.get(t) || []).filter(x => x !== f)); },
      fire(t, e = {}) { const ev = { preventDefault() {}, stopPropagation() {}, ...e }; for (const f of handlers.get(t) || []) f(ev); return ev; } };
  };
  const view = target(), panel = target(), toggle = target();
  view.matchMedia = () => ({ matches: true });
  panel.querySelectorAll = () => [];
  const info = { ...target(), dataset: { control: 'info' }, closest(sel) { return sel === 'button[data-control]' ? this : null; } };
  const calls = [], shown = [];
  const holds = NC.bindTouchHolds({ view, panel, toggle, onGrip() {}, onView() { calls.push('view'); }, onPause() { calls.push('pause'); }, onInfo() { calls.push('info'); }, onShown(v) { shown.push(v); } });
  holds.setPlayable(true);
  panel.fire('click', { target: info, detail: 1 });
  assert.deepEqual(calls, ['info'], 'a tap on Info steps the information, as R does (before: nothing)');
  assert.deepEqual(shown, [true], 'told at the start: a coarse pointer turns the touch set on');
  assert.equal(holds.shown(), true);
  toggle.fire('click');
  assert.deepEqual(shown, [true, false], 'and on each change of the Touch controls switch');
  assert.equal(holds.shown(), false);
  holds.dispose();
});

test('the tutorial card\'s skip is a button a finger can tap', () => {
  const doc = fakeDoc(), root = doc.createElement('div');
  let skips = 0;
  const ui = NQ.createQuietUi({ doc, root, onSkip: () => { skips++; } });
  const prompt = all(root, e => hasClass(e, 'ns-prompt'))[0];
  const skip = all(root, e => hasClass(e, 'ns-prompt-skip'))[0];
  assert.equal(skip.tagName, 'BUTTON', 'a real button (before: plain words a tap could not use)');
  assert.equal(skip.getAttribute('aria-hidden'), null, 'the button is not hidden from a screen reader');
  ui.update({ prompt: 'Look at a coloured area', count: '1/10', skip: NT.GUIDE.short.skip, width: 1600, height: 900 });
  assert.equal(skip.textContent, 'Enter: skip', 'the keyboard words');
  ui.update({ prompt: NT.GUIDE.touchGoals.lookStrip, count: '1/10', skip: NT.GUIDE.touchGoals.skip, width: 390, height: 844 });
  assert.equal(skip.textContent, 'Skip step', 'the touch words');
  assert.equal(skip.hidden, false);
  // (9 December 2026: and the keys under the words, ns-quiet quietPromptKeys, shown only for a step whose short line
  // names none; hidden here)
  assert.deepEqual(prompt.children.map(c => c.className), ['ns-prompt-count', 'ns-prompt-words', 'ns-prompt-keys', 'ns-prompt-skip'], 'still three chunks, and the keys');
  assert.equal(prompt.children[2].hidden, true, 'no keys under a line that names its own');
  skip.listeners.click({ preventDefault() {} });
  assert.equal(skips, 1, 'a tap skips, as Enter does');
  // a card built without a skip action keeps plain words that are not read out
  const plain = doc.createElement('div');
  NQ.createQuietUi({ doc, root: plain });
  const words = all(plain, e => hasClass(e, 'ns-prompt-skip'))[0];
  assert.equal(words.tagName, 'SPAN');
  assert.equal(words.getAttribute('aria-hidden'), 'true');
});

// 9 December 2026: at the fuller reading level the status card said "W/A/S/D move your left foot" on a touch page too.
test('the status card names the touch buttons for the chosen limb on a touch page, and the keys elsewhere', () => {
  for (const [limb, part] of [['rightArm', 'right hand'], ['rightLeg', 'right foot'], ['leftLeg', 'left foot'], ['leftArm', 'limb']]) {
    const touch = NT.HUD.controllingLimbTouch(limb), keys = NT.HUD.controllingLimb(limb);
    assert.doesNotMatch(touch, KEY_WORDS, `${limb}: no key on a touch page (${touch})`);
    assert.doesNotMatch(touch, /W\/A\/S\/D|\bLook\b/, touch);
    assert.match(touch, /Out, In, Left or Right/, 'the movement buttons by the words on them');
    assert.match(touch, new RegExp(`your ${part}\\.`));
    assert.match(touch, /Slide up or down on empty space to raise or lower it\./, 'the look by a finger, as the touch tutorial says it');
    assert.match(keys, /^W\/A\/S\/D move your /, 'the keyboard line is as it was');
  }
  const src = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  // (16 December 2026: with a controller in use and no touch set, the controller's line, HUD.controllingLimbPad)
  assert.match(src, /\(touchTutorial && NT\.HUD\.controllingLimbTouch \? NT\.HUD\.controllingLimbTouch : padTutorial && NT\.HUD\.controllingLimbPad \? NT\.HUD\.controllingLimbPad : NT\.HUD\.controllingLimb\)\(limbLatch\)/, 'the frame picks the line by the touch set, then the controller');
});

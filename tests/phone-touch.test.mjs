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
  assert.equal(NA.shellToastText(playing), NT.SHELL.freeLookHint, 'desktop keeps the keys');
  assert.equal(NA.shellToastText({ ...playing, lockFailed: true }, { touch: true }), NT.SHELL.touchLookHint);
  for (const hint of [NT.SHELL.touchLookHint, NT.SHELL.touchControlsHint]) { assert.doesNotMatch(hint, KEY_WORDS, hint); assert.match(hint, /\bPause\b/); }
  const menu = NT.SHELL.touchMenu;
  assert.ok(Array.isArray(menu) && menu.length === NT.SHELL.menu.length, 'one touch group for each group of keys');
  const words = menu.flatMap(g => [g.title, g.note || '', ...g.rows.flat()]).join(' | ');
  assert.doesNotMatch(words, KEY_WORDS, words);
  assert.doesNotMatch(words, /W A S D|Capture mouse/);
  for (const name of ['View', 'Info', 'Pause', 'Grip', 'Drag empty space', 'Limb buttons']) assert.ok(words.includes(name), `names ${name}`);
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
  assert.deepEqual(prompt.children.map(c => c.className), ['ns-prompt-count', 'ns-prompt-words', 'ns-prompt-skip'], 'still three chunks');
  skip.listeners.click({ preventDefault() {} });
  assert.equal(skips, 1, 'a tap skips, as Enter does');
  // a card built without a skip action keeps plain words that are not read out
  const plain = doc.createElement('div');
  NQ.createQuietUi({ doc, root: plain });
  const words = all(plain, e => hasClass(e, 'ns-prompt-skip'))[0];
  assert.equal(words.tagName, 'SPAN');
  assert.equal(words.getAttribute('aria-hidden'), 'true');
});

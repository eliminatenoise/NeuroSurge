// A controller can do what the keys do (ns-gamepad, ns-app, ns-text SHELL.padMenu). Before, a standard controller had no
// button for the turn of all four limbs (a double Space, the touch Turn button), the pause page could not be walked with
// it (A, B and Menu all played on, whatever had the focus) and the pause page named no controller button. Now a press
// of the right stick (R3) turns the limbs as the touch Turn button does, the d-pad walks the pause page's controls and A
// presses the one it is on, and the pause page names the controller's buttons once the controller is used.
// tests/browser-pad.mjs plays it with an emulated controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindGamepad} from '../scene/src/ns-gamepad.mjs';
import {SPACE_GESTURE} from '../scene/src/ns-controls.mjs';
import * as NT from '../scene/src/ns-text.mjs';

function fixture({choose = () => false} = {}) {
  const view = new EventTarget();
  const pad = {index: 0, id: 'fixture', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({pressed: false, value: 0}))};
  let mode = 'game', t = 0;
  view.navigator = {getGamepads: () => [pad]};
  const actions = [];
  const controller = bindGamepad({view, scope: () => mode, perform: (name, value) => {
    actions.push(value === undefined ? [name] : [name, value]);
    return name === 'menuChoose' ? choose() : undefined;
  }});
  const poll = (ms = 16) => { t += ms; controller.poll(t); };
  const button = (index, value) => { pad.buttons[index] = {value, pressed: value >= 1}; };
  const named = name => actions.filter(a => a[0] === name);
  return {controller, actions, poll, button, named, mode: value => { mode = value; }};
}

test('a short press of the right stick turns the limbs once, as a tap of the touch Turn button', () => {
  const f = fixture(); f.poll();
  assert.ok(f.controller.readback().ready);
  f.button(11, 1); f.poll(); f.poll(100);
  f.button(11, 0); f.poll();
  assert.deepEqual(f.named('turn'), [['turn', 'step']]);
  // another press, another turn (each press is one turn, as each tap of Turn is)
  f.button(11, 1); f.poll(); f.button(11, 0); f.poll();
  assert.deepEqual(f.named('turn'), [['turn', 'step'], ['turn', 'step']]);
});

test('the right stick held pressed keeps the limbs turning until it is let go', () => {
  const f = fixture(); f.poll();
  f.button(11, 1); f.poll();
  assert.deepEqual(f.named('turn'), [['turn', 'step']]);
  f.poll(SPACE_GESTURE.tapMaxMs - 20);
  assert.equal(f.named('turn').length, 1, 'not yet held');
  f.poll(40);
  assert.deepEqual(f.named('turn'), [['turn', 'step'], ['turn', 'hold']]);
  f.poll(500); f.poll(500);
  assert.equal(f.named('turn').length, 2, 'one hold, however long');
  f.button(11, 0); f.poll();
  assert.deepEqual(f.named('turn'), [['turn', 'step'], ['turn', 'hold'], ['turn', 'stop']]);
  // the left trigger and View still do nothing (as tests/gamepad.test.mjs has them)
  f.button(6, 1); f.button(8, 1); f.poll(); f.poll(400); f.button(6, 0); f.button(8, 0); f.poll();
  assert.equal(f.actions.length, 3);
});

test('a held turn stops where it is when play stops (the pause page opens)', () => {
  const f = fixture(); f.poll();
  f.button(11, 1); f.poll(); f.poll(SPACE_GESTURE.tapMaxMs + 10);
  f.mode('menu'); f.poll();
  assert.deepEqual(f.named('turn'), [['turn', 'step'], ['turn', 'hold'], ['turn', 'stop']]);
  // still held on the pause page: nothing more
  f.poll(400);
  assert.equal(f.named('turn').length, 3);
});

test('on the pause page the d-pad walks the controls and A presses the one it is on; on Resume, B and Menu it plays on', () => {
  let chosen = true;
  const f = fixture({choose: () => chosen}); f.mode('menu'); f.poll();
  const press = i => { f.button(i, 1); f.poll(); f.button(i, 0); f.poll(); };
  press(13); press(13); press(12);
  assert.deepEqual(f.named('menuStep'), [['menuStep', 1], ['menuStep', 1], ['menuStep', -1]]);
  press(15); press(14);
  assert.deepEqual(f.named('menuSide'), [['menuSide', 1], ['menuSide', -1]]);
  press(0);
  assert.equal(f.named('menuChoose').length, 1);
  assert.equal(f.named('pause').length, 0, 'A pressed a control of the page: play does not go on');
  chosen = false;
  press(0);
  assert.equal(f.named('pause').length, 1, 'A on Resume plays on, as before');
  press(1); press(9);
  assert.equal(f.named('pause').length, 3, 'B and Menu play on, as before');
  assert.equal(f.named('menuChoose').length, 2, 'only A presses a control');
});

test('on the pause page A with B or Menu in the same frame: a control A presses keeps the page, else play goes on once', () => {
  let chosen = true;
  const f = fixture({choose: () => chosen}); f.mode('menu'); f.poll();
  const together = (...i) => { for (const b of i) f.button(b, 1); f.poll(); for (const b of i) f.button(b, 0); f.poll(); };
  together(0, 9); together(0, 1);
  assert.equal(f.named('menuChoose').length, 2);
  assert.equal(f.named('pause').length, 0, 'A pressed a control: the page stays, also with Menu or B');
  chosen = false;
  together(0, 9);
  assert.equal(f.named('pause').length, 1, 'A on Resume with Menu: play goes on, once');
});

test('the pause page names the controller\'s buttons for the turn, the information level and its own controls', () => {
  const groups = NT.SHELL.padMenu;
  assert.ok(Array.isArray(groups) && groups.length === NT.SHELL.menu.length, 'one group for each group of the keys');
  const rows = groups.flatMap(g => g.rows);
  const row = re => rows.find(r => re.test(r[1]));
  assert.match(row(/turn once/)[0], /\bR3\b/, 'the turn: R3');
  assert.match(row(/information/)[0], /^X$/, 'the information level: X, the button the game reads for it');
  assert.match(row(/on this page/)[0], /D-pad/, 'the pause page: the d-pad');
  assert.match(row(/grip/)[0], /\bRT\b/);
  assert.match(row(/eye and outside/)[0], /^Y$/);
  // the rows name buttons and sticks, never a key or the mouse
  for (const [what] of rows) assert.doesNotMatch(what, /\b(Space|Esc|Shift|Enter|[Cc]lick|mouse|pointer|W|A S D)\b/, what);
  assert.match(NT.SHELL.resumePad, /Menu or B/);
  // the key caps of the pictures hold short names only (a longer one wraps inside its cap)
  for (const g of groups) for (const k of g.keys) assert.ok(k.length <= 4, `${g.id}: ${k}`);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { bindTouchHolds, createControls, gripInputSources } from '../scene/src/ns-controls.mjs';

function target() {
  const handlers = new Map();
  return {
    addEventListener(type, fn) {
      const list = handlers.get(type) || [];
      list.push(fn);
      handlers.set(type, list);
    },
    removeEventListener(type, fn) {
      handlers.set(type, (handlers.get(type) || []).filter(f => f !== fn));
    },
    fire(type, event = {}) {
      const e = {preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...event};
      for (const fn of handlers.get(type) || []) fn(e);
      return e;
    },
    attrs: {},
    setAttribute(key, value) { this.attrs[key] = value; }
  };
}

function fixture() {
  const view = target(), panel = target(), toggle = target();
  view.matchMedia = () => ({matches:true});
  const buttons = {};
  for (const name of ['forward','back','left','right','grip','view','pause']) {
    const action = name === 'view' || name === 'pause';
    buttons[name] = {
      ...target(), dataset:action ? {control:name} : {hold:name},
      closest(selector) { return selector === (action ? 'button[data-control]' : 'button[data-hold]') ? this : null; },
      setPointerCapture(id) { this.lastCaptured = id; }
    };
  }
  panel.querySelectorAll = () => Object.values(buttons).filter(b => b.dataset.hold);
  const base = createControls(), keys = gripInputSources(base);
  let state = base.state, clock = 100;
  const changes = [], actions = [];
  const input = bindTouchHolds({view, panel, toggle,
    onGrip(down) {
      changes.push(down);
      state = down ? keys.keyDown(state,'Space',clock++,{directGrip:true})
        : keys.keyUp(state,'Space',clock++,{releaseGrip:true});
    },
    onView() {actions.push('view');},
    onPause() {actions.push('pause');}
  });
  input.setPlayable(true);
  return {
    view, panel, toggle, buttons, input, changes, actions,
    get state() {return state;},
    get axes() {return input.axes(base.axes(state));},
    key(down, key) {state = down ? keys.keyDown(state,key,clock++) : keys.keyUp(state,key,clock++);},
    press(name, id) {return panel.fire('pointerdown', {target:buttons[name], pointerType:'touch', pointerId:id});},
    switch(name) {return panel.fire('click', {target:buttons[name], detail:0});},
    keyboard(type, name, code, repeat = false) {return panel.fire(type, {target:buttons[name],code,repeat});}
  };
}

test('distinct pointer owners can carry diagonally and release each component separately', () => {
  const f = fixture();
  f.press('grip',1);f.press('right',2);f.press('forward',3);f.press('grip',4);
  assert.deepEqual(f.axes,{x:1,z:1});
  assert.equal(f.buttons.forward.attrs['aria-pressed'],'true');
  assert.equal(f.state.keys.Space,true);
  f.view.fire('pointerup',{pointerId:1});
  assert.equal(f.state.keys.Space,true);
  f.panel.fire('lostpointercapture',{pointerId:2});
  assert.deepEqual(f.axes,{x:0,z:1});
  f.view.fire('pointercancel',{pointerId:4});
  assert.equal(f.state.keys.Space,false);
  f.view.fire('pointercancel',{pointerId:3});
  assert.deepEqual(f.axes,{x:0,z:0});
  assert.deepEqual(f.changes,[true,false]);
  assert.equal(f.input.active(),false);
});

test('touch lifts and cancellations preserve physically held W and Space', () => {
  for (const touchFirst of [false,true]) {
    const f=fixture();
    if (touchFirst) {f.press('forward',1);f.press('grip',2);}
    f.key(true,'KeyW');f.key(true,'Space');
    if (!touchFirst) {f.press('forward',1);f.press('grip',2);}
    f.view.fire('pointercancel',{pointerId:1});f.view.fire('pointerup',{pointerId:2});
    assert.deepEqual(f.axes,{x:0,z:1});
    assert.equal(f.state.keys.Space,true);
    assert.equal(f.state.events.filter(e=>e.type==='grasp'&&e.down).length,1);
    f.key(false,'KeyW');f.key(false,'Space');
    assert.deepEqual(f.axes,{x:0,z:0});
    assert.equal(f.state.keys.Space,false);
    if(touchFirst) assert.equal(f.state.space.grasp,'none');
  }
});

test('lifting the keyboard\'s hold preserves a remaining touch; direct Grip has no keyboard tap latch', () => {
  const f=fixture();f.key(true,'Space');f.press('grip',2);f.key(false,'Space');
  assert.equal(f.state.keys.Space,true);
  f.view.fire('pointerup',{pointerId:2});f.press('grip',3);f.view.fire('pointerup',{pointerId:3});
  assert.equal(f.state.space.grasp,'none');
  assert.equal(f.state.events.some(e=>e.type==='turn'),false);
  assert.deepEqual(f.state.events.filter(e=>e.type==='grasp').map(e=>e.down),[true,false,true,false]);
});

test('keyboard and click-only switch controls expose independent pressed state without latching pointer clicks', () => {
  const f=fixture();
  assert.equal(f.keyboard('keydown','forward','Enter').defaultPrevented,true);
  f.keyboard('keydown','forward','Enter',true);f.keyboard('keydown','grip','Space');
  assert.deepEqual(f.axes,{x:0,z:1});assert.equal(f.state.keys.Space,true);
  f.keyboard('keyup','forward','Enter');assert.deepEqual(f.axes,{x:0,z:0});
  f.view.fire('keyup',{code:'Space'});assert.equal(f.state.space.grasp,'none');
  f.switch('grip');f.switch('left');
  assert.deepEqual(f.axes,{x:-1,z:0});assert.equal(f.buttons.grip.attrs['aria-pressed'],'true');
  f.press('grip',2);f.view.fire('pointerup',{pointerId:2});
  f.panel.fire('click',{target:f.buttons.grip,detail:1,pointerType:'touch'});
  assert.equal(f.state.keys.Space,true);
  f.switch('grip');f.switch('left');assert.equal(f.state.keys.Space,false);
  assert.equal(f.buttons.left.attrs['aria-pressed'],'false');
});

test('closing the panel releases its share; game cancellation discards stale input before reopening', () => {
  const f=fixture();f.press('grip',1);f.press('right',2);f.key(true,'KeyW');f.key(true,'Space');
  f.toggle.fire('click');assert.equal(f.panel.hidden,true);assert.deepEqual(f.axes,{x:0,z:1});assert.equal(f.state.keys.Space,true);
  f.toggle.fire('click');f.press('left',3);f.switch('back');f.input.cancel();
  assert.equal(f.input.active(),false);assert.deepEqual(f.axes,{x:0,z:1});
  f.input.setPlayable(false);f.press('left',4);f.switch('left');
  assert.deepEqual(f.axes,{x:0,z:1});assert.equal(f.panel.hidden,true);
  f.input.setPlayable(true);f.switch('view');f.switch('pause');
  assert.deepEqual(f.actions,['view','pause']);assert.equal(f.panel.hidden,false);
  f.input.dispose();f.press('right',6);assert.deepEqual(f.axes,{x:0,z:1});
});

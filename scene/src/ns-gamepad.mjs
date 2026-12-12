import {SPACE_GESTURE} from './ns-controls.mjs';

const DEAD_ZONE = 0.2;
const LOOK_PIXELS_PER_SECOND = 480;
const CLAMP = value => Math.max(-1, Math.min(1, value));
const REST = Object.freeze({x: 0, z: 0});
const BUTTON = Object.freeze({
  activate: 0, back: 1, info: 2, view: 3, previousLimb: 4, nextLimb: 5,
  grip: 7, pause: 9, up: 12, down: 13, previous: 14, next: 15,
});
// A press of the right stick (R3) turns all four limbs, as the second press of a double Space and the touch Turn button
// do: a press gives one turn ('step'); held tapMaxMs it keeps them turning ('hold') until it is let go ('stop'). Without
// it a controller had no way to the turn. (The left trigger and View stay free, as tests/gamepad.test.mjs has them.)
const TURN_BUTTON = 11;

// Standard mapping and radial dead zone shared with the Movement Mirror controls.
export function stick(horizontal, vertical) {
  const x = Number.isFinite(horizontal) ? CLAMP(horizontal) : 0;
  const y = Number.isFinite(vertical) ? CLAMP(vertical) : 0;
  const magnitude = Math.hypot(x, y);
  if (magnitude <= DEAD_ZONE) return [0, 0];
  const gain = (Math.min(magnitude, 1) - DEAD_ZONE) / ((1 - DEAD_ZONE) * magnitude);
  return [x * gain, y * gain];
}

/** Poll once per visible frame. Connection, focus and menu changes require neutral controls. */
export function bindGamepad({view, scope, perform, onMovement}) {
  let active = null, mode = null, ready = false, priorButtons = [], lastMs = null;
  let movement = REST, gripping = false, accessible = true;
  let turnDownMs = null, turnHeld = false;

  function setMovement(value, observedMs) {
    const changed = movement.x !== value.x || movement.z !== value.z;
    movement = value;
    if (changed && typeof onMovement === 'function') onMovement(observedMs);
  }
  function clear(observedMs) {
    setMovement(REST, observedMs);
    gripping = false;
    ready = false;
    lastMs = null;
    priorButtons = [];
    endTurn(false);
  }
  function release(observedMs) {
    const wasGripping = gripping;
    endTurn(true);
    clear(observedMs);
    if (wasGripping) perform('grip', false);
  }
  // A turn held with the right stick pressed stops where it is when the stick is let go, or when the game stops reading
  // the pad.
  function endTurn(stop) {
    const held = turnHeld;
    turnDownMs = null;
    turnHeld = false;
    if (held && stop) perform('turn', 'stop');
  }
  function matches(pad) {
    return Boolean(pad && active && pad.index === active.index && pad.id === active.id);
  }
  function disconnect(event) {
    if (!matches(event.gamepad)) return;
    active = null;
    release(event.timeStamp);
  }
  view.addEventListener('gamepaddisconnected', disconnect);

  function poll(now) {
    const nextMode = scope();
    if (nextMode !== mode) {
      release(now);
      mode = nextMode;
    }
    if (mode === 'inactive' || !accessible) return;
    let pad;
    try {
      const pads = Array.from(view.navigator.getGamepads() || []);
      pad = pads.find(device => device?.connected && device.mapping === 'standard' && matches(device))
        || pads.find(device => device?.connected && device.mapping === 'standard');
    } catch {
      accessible = false;
      active = null;
      release(now);
      return;
    }
    if (!matches(pad)) {
      if (active || pad) release(now);
      active = pad ? {index:pad.index, id:pad.id} : null;
    }
    if (!pad) return;
    const axes = pad.axes || [];
    const [x, y] = stick(axes[0], axes[1]);
    const [lookX, lookY] = stick(axes[2], axes[3]);
    const buttons = Array.from(pad.buttons || [], b => Boolean(b && (b.pressed || b.value >= 0.55)));
    const began = name => buttons[BUTTON[name]] && !priorButtons[BUTTON[name]];
    const dt = lastMs === null ? 0 : Math.min(0.05, Math.max(0, (now - lastMs) / 1000));
    lastMs = now;
    if (!ready) {
      ready = !(x || y || lookX || lookY || buttons.some(Boolean));
    } else if (mode === 'menu') {
      // On the pause page the d-pad walks its controls ('menuStep': -1 back, 1 on; left and right also step a list or a
      // slider, 'menuSide') and A presses the control it is on ('menuChoose', true when it pressed one). A on Resume or
      // Start, B and Menu play on, as before.
      const step = began('up') ? -1 : began('down') ? 1 : 0, side = began('previous') ? -1 : began('next') ? 1 : 0;
      if (step) perform('menuStep', step);
      if (side) perform('menuSide', side);
      if (began('activate') && perform('menuChoose') === true) {
        // A pressed a control of the page: the page stays.
      } else
      if (began('activate') || began('pause') || began('back')) perform('pause');
    } else if (mode === 'game') {
      if (began('pause') || began('back')) {
        perform('pause');
      } else {
        setMovement(x || y ? {x, z:-y} : REST, now);
        if (movement !== REST) perform('intent');
        if ((lookX || lookY) && dt > 0) perform('look', [lookX * LOOK_PIXELS_PER_SECOND * dt, lookY * LOOK_PIXELS_PER_SECOND * dt]);
        for (const name of ['previousLimb','nextLimb','previous','next','up','down','activate','view','info']) {
          if (began(name)) perform(name);
        }
        const held = Boolean(buttons[BUTTON.grip]);
        if (held !== gripping) {
          gripping = held;
          perform('grip', held);
        }
        const turning = Boolean(buttons[TURN_BUTTON]);
        if (turning && turnDownMs === null) {
          turnDownMs = now;
          perform('turn', 'step');
        } else if (turning && !turnHeld && now - turnDownMs >= SPACE_GESTURE.tapMaxMs) {
          turnHeld = true;
          perform('turn', 'hold');
        } else if (!turning && turnDownMs !== null) endTurn(true);
      }
    }
    priorButtons = buttons;
  }
  return {
    poll,
    cancel:clear,
    axes(keys, touch = REST) {
      if (movement === REST && !touch.x && !touch.z) return keys;
      return {x:CLAMP(keys.x + touch.x + movement.x), z:CLAMP(keys.z + touch.z + movement.z)};
    },
    readback() { return {mode, connected:Boolean(active), ready, grip:gripping, axes:{...movement}}; },
    dispose() {
      clear();
      view.removeEventListener('gamepaddisconnected', disconnect);
    },
  };
}

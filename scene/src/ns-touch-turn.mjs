// A direct turn never produces a grasp. Pointer, keyboard and switch activation
// all drive the same turn phases as the second Space press.
import {SPACE_GESTURE} from './ns-controls.mjs';

export function bindTouchTurn({button, view, canPlay, emit, now}) {
  if (!button) return null;
  let contact = null, start = 0, holding = false, timer = null;
  const events = [];
  const on = (target, kind, handler) => {
    target.addEventListener(kind, handler);
    events.push(() => target.removeEventListener(kind, handler));
  };
  function hold() {
    if (contact === null || holding || !canPlay()) return;
    holding = true;
    emit('hold', start + SPACE_GESTURE.tapMaxMs);
  }
  function begin(id) {
    if (contact !== null || !canPlay()) return false;
    contact = id;
    start = now();
    holding = false;
    button.setAttribute('aria-pressed', 'true');
    emit('step', start);
    timer = view.setTimeout(hold, SPACE_GESTURE.tapMaxMs);
    return true;
  }
  function finish(cancelled, sendStop = true) {
    if (contact === null) return false;
    const end = now();
    view.clearTimeout(timer);
    if (!cancelled && !holding && end - start >= SPACE_GESTURE.tapMaxMs) hold();
    const stop = holding || cancelled;
    contact = null;
    holding = false;
    button.setAttribute('aria-pressed', 'false');
    if (stop && sendStop) emit('stop', end);
    return true;
  }
  on(button, 'pointerdown', e => {
    if (e.button !== 0 || !begin(e.pointerId)) return;
    e.preventDefault();
    try { button.setPointerCapture(e.pointerId); } catch { /* A contact can end during capture. */ }
  });
  on(button, 'pointerup', e => { if (contact === e.pointerId) { e.preventDefault(); finish(false); } });
  for (const type of ['pointercancel', 'lostpointercapture'])
    on(button, type, e => { if (contact === e.pointerId) finish(true); });
  const keyboard = e => e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
  on(button, 'keydown', e => {
    if (!keyboard(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) begin(e.code);
  });
  on(button, 'keyup', e => {
    if (!keyboard(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (contact === e.code) finish(false);
  });
  on(button, 'click', e => {
    // Native keyboard events above prevented the default click. A screen reader
    // or switch can still invoke the button directly, without a pointer.
    if (e.detail === 0 && contact === null && canPlay()) emit('step', now());
  });
  on(button, 'blur', () => finish(true));
  on(view, 'blur', () => finish(true));
  on(view, 'pagehide', () => finish(true));
  const panel = button.closest('#ns-device-touch');
  const visibility = panel && view.MutationObserver ? new view.MutationObserver(() => {
    if (panel.hidden) finish(true);
  }) : null;
  if (visibility) visibility.observe(panel, {attributes: true, attributeFilter: ['hidden']});
  return {
    cancel: (sendStop = true) => finish(true, sendStop),
    dispose() { finish(true); visibility?.disconnect(); for (const remove of events) remove(); }
  };
}

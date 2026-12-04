import assert from 'node:assert/strict';
import test from 'node:test';
import {createShellState, shellReduce, shellToastText, shellNoticeText, SHELL_TEXT} from '../scene/src/ns-app.mjs';

test('starting and resuming show drag-to-look instructions with a free pointer', () => {
  const ready = shellReduce(createShellState(), {type:'ready'});
  assert.equal(ready.mode, 'playing');
  assert.equal(ready.unlockedPlay, true);
  assert.match(shellToastText(ready), /Drag empty space/);
  const paused = shellReduce(ready, {type:'esc', atMs:0});
  const resumed = shellReduce(paused, {type:'playUnlocked'});
  assert.equal(resumed.mode, 'playing');
  assert.equal(resumed.unlockedPlay, true);
  assert.equal(resumed.locked, false);
});

test('an explicit capture can fail or release back to free play', () => {
  const ready = shellReduce(createShellState(), {type:'ready'});
  const paused = shellReduce(ready, {type:'pause'});
  const requested = shellReduce(paused, {type:'play'});
  assert.equal(requested.unlockedPlay, false);
  const refused = shellReduce(requested, {type:'lockError'});
  assert.equal(refused.mode, 'playing');
  assert.equal(refused.unlockedPlay, true);
  assert.match(shellToastText(refused), /Mouse capture unavailable/);

  const captured = shellReduce(requested, {type:'locked'});
  assert.equal(captured.locked, true);
  assert.equal(shellToastText(captured), '');
  const released = shellReduce(captured, {type:'unlocked', atMs:1000});
  assert.equal(released.mode, 'paused');
  const resumed = shellReduce(released, {type:'esc', atMs:2000});
  assert.equal(resumed.mode, 'playing');
  assert.equal(resumed.unlockedPlay, true);
  assert.match(shellToastText(resumed), /Drag empty space/);
});

// 3 December 2026: since dbdad5c the look follows the pointer by default (the Esc page's "Turn the view by moving the
// cursor"). That mode keeps its own hint line. With the setting cleared the pointer no longer turns the view, only a drag
// on empty space does, and the hint line and a refused capture's notice say so (they said "Move the pointer to look" and
// "Use the free pointer to look", which only the default mode does).
test('the hint line and a refused capture name the way to look of the mode in use', () => {
  const ready = shellReduce(createShellState(), {type:'ready'});
  const cursorLine = 'Move the cursor to look. Click a brain area to activate it.';
  assert.equal(shellToastText(ready, {cursorLook:true}), cursorLine, 'the default mode: its own line');
  assert.equal(shellToastText({...ready, lockFailed:true}, {cursorLook:true}), cursorLine);
  assert.equal(shellToastText(ready, {cursorLook:false}), SHELL_TEXT.dragLookHint);
  assert.match(SHELL_TEXT.dragLookHint, /^Drag empty space to look/);
  assert.doesNotMatch(SHELL_TEXT.dragLookHint, /pointer|cursor/i);
  // a capture asked for from the pause page and refused
  const requested = shellReduce(shellReduce(ready, {type:'pause'}), {type:'play'});
  const refused = shellReduce(requested, {type:'lockError'});
  assert.equal(shellToastText(refused, {cursorLook:false}), SHELL_TEXT.dragLockRefused);
  assert.match(SHELL_TEXT.dragLockRefused, /^Mouse capture unavailable\. Drag empty space to look/);
  const refusedPaused = shellReduce(shellReduce(ready, {type:'esc', atMs:0}), {type:'lockError'});
  assert.equal(refusedPaused.notice, SHELL_TEXT.lockRefused);
  assert.equal(shellNoticeText(refusedPaused, {cursorLook:false}), SHELL_TEXT.dragLockRefused, 'the notice in the setting-off mode');
  assert.equal(shellNoticeText(refusedPaused, {cursorLook:true}), SHELL_TEXT.lockRefused, 'the notice in the default mode, unchanged');
  assert.equal(shellNoticeText({...refusedPaused, notice:'Something else'}, {cursorLook:false}), 'Something else', 'other notices unchanged');
});

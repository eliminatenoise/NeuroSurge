// 2 December 2026 (a phone check of the game at 390x844 with touch): the information card said "KEY A (hold)" to a player
// holding the on-screen left arrow, the grip card named Space, and the tips named W A S D, Space, a click and Esc. With
// the touch set on, the cards' key rows and the tips name the touch buttons, a tap and Pause (ns-text reachInfoCard and
// graspInfoCard with { touch: true }, TIP_TOUCH). (Namespace import, so a missing part fails its own test.)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as NT from '../scene/src/ns-text.mjs';

// Words a touch player cannot act on: keys, the mouse, a click.
const KEY_WORDS = /\b(?:Press|press|Enter|Esc|Space|Shift|[Cc]lick|mouse|keys?)\b|\bM:|(?:^|[\s(])[WASDERM](?=[\s,).:]|$)/;

test('the cards and the tips name Grip, the movement buttons, a tap and Pause while the touch set is on', () => {
  const reach = NT.reachInfoCard([{ dir: 'left', level: 1 }], { touch: true });
  assert.equal(reach.rows[0][1], 'Hold Left', 'the key row names the movement button held, by its word (before: "A (hold)")');
  assert.equal(NT.reachInfoCard([{ dir: 'forward', level: 1 }, { dir: 'right', level: 0.5 }], { touch: true }).rows[0][1], 'Hold Out + Right');
  assert.equal(NT.reachInfoCard([{ dir: 'left', level: 1 }]).rows[0][1], 'A (hold)');
  assert.notEqual(reach.key, NT.reachInfoCard([{ dir: 'left', level: 1 }]).key, 'the card is drawn again when the words change');
  const grip = NT.graspInfoCard({ phase: 'close', holding: 'brain' }, { touch: true });
  assert.doesNotMatch(`${grip.lead} ${grip.rows[0][1]}`, /Space/);
  assert.match(grip.rows[0][1], /^Grip/);
  const none = NT.graspInfoCard({ phase: 'close', holding: null, chosen: 'leftLeg' }, { touch: true });
  assert.match(none.lead, /Out, In, Left, Right and your look move it/);
  const T = NT.TIP_TOUCH;
  assert.ok(T && typeof T === 'object', 'ns-text TIP_TOUCH');
  assert.equal(T.limbTaken('leftLeg').title, 'Left leg');
  assert.doesNotMatch(T.limbTaken('leftLeg').hint, KEY_WORDS);
  assert.equal(T.limbTaken('leftLeg').hint, 'Out, In, Left, Right and your look move it', 'the words on the movement buttons');
  assert.equal(T.holding('brain').hint, 'Let go of Grip.');
  assert.match(T.carryClick('Bend left elbow'), /^Tap: bend left elbow$/);
  for (const k of ['brainBehind', 'brainAway', 'viewLost', 'viewLostUp', 'viewLostDown']) {
    assert.doesNotMatch(T[k].hint, KEY_WORDS, `${k}: ${T[k].hint}`);
    assert.match(T[k].hint, /tap Pause, then Reset brain view/);
  }
  assert.doesNotMatch(T.gripHolds(false), KEY_WORDS);
});

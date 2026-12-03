// 2 December 2026: pressing on a touch screen. On a 390x844 phone the coloured "Left arm" label was the obvious thing
// to tap at the tutorial's first step, and the tap moved nothing (the label lets the press through, and its middle lay
// on no movement place). These are the rules of the press on a label; tests/browser-touch-press.mjs checks them in the
// page. (The tutorial's own words and steps for a touch screen are not part of this change.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PILL_PRESS, ringOffsets } from '../scene/src/ns-app.mjs';

test('a press on a label searches outward, nearest point first, within searchPx', () => {
  assert.equal(PILL_PRESS.on, true);
  const o = ringOffsets(12, 4);
  assert.deepEqual(o[0], [0, 0], 'the middle first');
  const d = o.map(([x, y]) => Math.hypot(x, y));
  for (let i = 1; i < d.length; i++) assert.ok(d[i] >= d[i - 1], 'never further before nearer');
  assert.ok(d.every(v => v <= 12));
  assert.equal(new Set(o.map(p => p.join(','))).size, o.length, 'each point once');
  assert.equal(o.length, 29, 'every grid point within the radius: 1 + 4 + 4 + 4 + 8 + 4 + 4');
  for (const [x, y] of o) assert.ok(x % 4 === 0 && y % 4 === 0);
  const full = ringOffsets();
  assert.ok(full.length > 250 && full.length < 350, `about pi x 10 x 10 points: ${full.length}`);
});

test('the game redirects a press on a label to a place of the label\'s own areas', () => {
  const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  assert.match(app, /const pill = pillPressFor\(aimNow\.x, aimNow\.y, cs\.pointer, touchClick\);\s*pillAim = pill && !pill\.kept \? pill : null;\s*pillPressNow = pill;/);
  // (3 December 2026: main's press acts on the click's pressHit, the place under the press point; the redirect is
  // sent there, else it moved only the aim and the tap pressed what lay under the label)
  assert.match(app, /const hit = pillPressNow \? \{ item: 'brain', kind: 'area', regionId: pillPressNow\.regionId, actionId: pillPressNow\.actionId \} : event\.pressHit;/);
  // a finger lit nothing under the label: the place under it is pressed only when it is one of the label's own areas
  const i = app.indexOf('function pillPressFor('), body = app.slice(i, app.indexOf('\n      }\n', i));
  assert.match(body, /if \(!touch\) return null;\s*if \(pill\.regionIds\.includes\(here\.at\.regionId\)\) return \{[^}]*kept: true \};/, 'a mouse presses the place its pointer lit under the label; a tap one of the label\'s own areas');
  const scene = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
  assert.match(scene, /labelAt, \/\/ \(2 December 2026, ns-app PILL_PRESS\)/);
});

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
  // (9 December 2026: else a tap on no label, tapHit, below)
  assert.match(app, /const hit = pillPressNow \? \{ item: 'brain', kind: 'area', regionId: pillPressNow\.regionId, actionId: pillPressNow\.actionId \} : tapHit \|\| event\.pressHit;/);
  // a finger lit nothing under the label: the place under it is pressed only when it is one of the label's own areas
  const i = app.indexOf('function pillPressFor('), body = app.slice(i, app.indexOf('\n      }\n', i));
  assert.match(body, /if \(!touch\) return null;\s*if \(pill\.regionIds\.includes\(here\.at\.regionId\)\) return \{[^}]*kept: true \};/, 'a mouse presses the place its pointer lit under the label; a tap one of the label\'s own areas');
  const scene = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
  assert.match(scene, /labelAt, \/\/ \(2 December 2026, ns-app PILL_PRESS\)/);
});

// 9 December 2026: a tap on no label. Main's press names the area whose triangle the finger hits (its meshes), but the
// areas are drawn point by point along the strip (REGION_BORDER: a fragment an area does not own is discarded), so near
// the edge of an area a triangle can be one area's while the point on it is drawn as the next one's. On a 390x844 phone
// a tap on the middle of a place, as the game's own picker names it, pressed the area beside it at 3 of 26 places tried
// (and the right knee's bending pressed the big toe's curl in every run of tests/browser-touch-press.mjs that day). A tap
// that main's press finds on an area now presses the place the look's picker names under the finger, as a tap kept on a
// label's own area already did; a mouse's click is as before.
test('a tap on no label presses the place the look\'s picker names under the finger, not the area of the triangle hit', () => {
  const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  const at = app.indexOf('function tapPlaceFor('), fn = app.slice(at, app.indexOf('\n      }\n', at));
  assert.ok(at > 0);
  assert.match(fn, /sim\.placeNear\(simState, \(px, py\) => callScene\('rayAt', px, py\), \{ x, y \}\)/, 'the same picker as the label\'s kept tap and the place audit');
  assert.match(fn, /return here && here\.at && typeof here\.at\.regionId === 'string' \? \{ regionId: here\.at\.regionId, actionId: here\.at\.actionId \|\| null \} : null;/);
  assert.match(app, /if \(!pill && touchClick\) tapPlaceNow = tapPlaceFor\(aimNow\.x, aimNow\.y\);/, 'only a tap, and only on no label');
  assert.match(app, /pillPressNow = null; tapPlaceNow = null;\n\s*if \(PILL_PRESS\.on && live && aimNow\.pointer/, 'asked afresh each frame');
  // only a press main found on an area is renamed (a muscle, a bone or the empty room stay as main's press found them)
  assert.match(app, /const tapHit = tapPlaceNow && \(event\.touch \|\| event\.touchControl\) && event\.pressHit\.item === 'brain' && event\.pressHit\.kind === 'area'\s*\? \{ \.\.\.event\.pressHit, regionId: tapPlaceNow\.regionId, actionId: tapPlaceNow\.actionId \} : null;/);
  assert.match(app, /const hit = pillPressNow \? \{ item: 'brain', kind: 'area', regionId: pillPressNow\.regionId, actionId: pillPressNow\.actionId \} : tapHit \|\| event\.pressHit;/);
  // the label's own rule comes first (pill), and the QA record of a label's press is made only for a label's
  assert.ok(app.indexOf('if (!pill && touchClick) tapPlaceNow') > app.indexOf('const pill = pillPressFor(aimNow.x, aimNow.y, cs.pointer, touchClick);'));
  assert.match(app, /if \(pill\) pillPressLast = \{/);
});

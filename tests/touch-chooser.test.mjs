// 2 December 2026 (ns-app TOUCH_CHOOSER): on a touch screen every movement place is smaller than a fingertip (on a
// 390x844 phone the hip's places were 10 to 25 square px, and a tap 4 px off "Lift right thigh" started a neighbour or
// nothing in 4 of 4 tries). The motor area the aim is on lists its movements by name instead of a zoom. These are the
// rules; tests/browser-touch-chooser.mjs checks the list in the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOUCH_CHOOSER, CHOOSER_LITTLE, CHOOSER_NO_END, CHOOSER_FIT, CHOOSER_TUTORIAL, chooserListStep, touchChooserModel, chooserWords, chooserRoom, chooserCost, chooserOnBoxes, chooserPick, infoMoves } from '../scene/src/ns-app.mjs';
import { plainTitle } from '../scene/src/ns-text.mjs';
import { TIP_KEEP_OFF } from '../scene/src/ns-quiet.mjs';
import { BODY_MOTOR_MAP } from '../scene/src/ns-bodymap.mjs';

test('on a touch screen the aimed area lists its movements by name; with a mouse, or for one movement, nothing', () => {
  assert.equal(TOUCH_CHOOSER.on, true);
  const hip = BODY_MOTOR_MAP.regions.find(r => r.id === 'lh_hip');
  const moves = hip.actions.map(a => ({ id: a.id, label: chooserWords(a.plainLabel || a.label, 'Right hip') }));
  const m = touchChooserModel({ touch: true, area: hip, title: 'Right hip', moves, currentId: 'lh_hip_abduct' });
  assert.equal(m.regionId, 'lh_hip');
  assert.equal(m.moves.length, hip.actions.length);
  assert.deepEqual(m.moves.map(q => q.id), hip.actions.map(a => a.id), 'in the map\'s own order');
  assert.deepEqual(m.moves.filter(q => q.current).map(q => q.id), ['lh_hip_abduct']);
  assert.ok(m.moves.every(q => q.label.length >= 3 && !/\bright\b/i.test(q.label)), 'short words: the side is in the title');
  assert.equal(touchChooserModel({ touch: false, area: hip, title: 'Right hip', moves }), null, 'a mouse aims at the place itself');
  assert.equal(touchChooserModel({ touch: true, area: hip, title: 'Right hip', moves: moves.slice(0, 1) }), null);
  assert.equal(touchChooserModel({ touch: true, area: null, moves }), null);
  assert.equal(touchChooserModel({ touch: true, area: hip, moves, on: false }), null);
});

test('the chooser\'s words leave out what its title already says', () => {
  assert.equal(chooserWords('Lift right thigh', 'Right hip'), 'Lift thigh');
  assert.equal(chooserWords('Swing right thigh down and back', 'Right hip'), 'Swing thigh down and back');
  assert.equal(chooserWords('Bend left elbow', 'Left elbow'), 'Bend');
  assert.equal(chooserWords('Swing right thigh in', 'Right hip'), 'Swing thigh in');
  // whole words only: a title that is part of a word takes nothing (no area has this title; the real ones follow)
  assert.equal(chooserWords('Raise both eyebrows', 'Brows'), 'Raise both eyebrows');
  // a little word before the title's words goes with them (these read "Raise both", "Wrinkle the", "Purse the",
  // "Stretch the wide", "Open the" and "Clench the")
  assert.equal(chooserWords('Raise both eyebrows', 'Eyebrows'), 'Raise');
  assert.equal(chooserWords('Wrinkle the nose', 'Nose'), 'Wrinkle');
  assert.equal(chooserWords('Purse the lips', 'Lips'), 'Purse');
  assert.equal(chooserWords('Stretch the lips wide', 'Lips'), 'Stretch wide');
  assert.equal(chooserWords('Open the jaw', 'Jaw'), 'Open');
  assert.equal(chooserWords('Clench the jaw', 'Jaw'), 'Clench');
  assert.equal(chooserWords('Move jaw to the left', 'Jaw'), 'Move to the left');
  assert.equal(chooserWords('Lift the upper lip', 'Lips'), 'Lift the upper lip');
  // words that would end on a little word are not shortened at all
  assert.equal(chooserWords('Turn to the trunk', 'Trunk'), 'Turn to the trunk');
  assert.equal(chooserWords('Turn right sole outward', 'Right ankle'), 'Turn sole outward');
});

test('every area of the body map, under its own title, lists whole phrases', () => {
  // (the check of the list: the words were tried on a title no area has; "Wrinkle the", "Purse the", "Stretch the
  // wide", "Open the", "Clench the" and "Raise both" were on the phone's list)
  const little = new Set(CHOOSER_LITTLE), noEnd = new Set(CHOOSER_NO_END);
  let listed = 0, shortened = 0;
  for (const region of BODY_MOTOR_MAP.regions) {
    const title = plainTitle(region);
    const seen = new Set();
    for (const m of infoMoves(region, { leftArm: region.isLeftArm === true })) {
      const words = chooserWords(m.label, title), where = `${region.id} "${m.label}" under "${title}" reads "${words}"`;
      listed++;
      if (words !== m.label) shortened++;
      assert.ok(words.length >= 3, where);
      assert.equal(words, words.trim(), where);
      assert.doesNotMatch(words, /\s\s/, where);
      assert.match(words, /^[A-Z]/, where);
      const w = words.toLowerCase().match(/[a-z]+/g) || [], from = m.label.toLowerCase().match(/[a-z]+/g) || [];
      assert.ok(!noEnd.has(w[w.length - 1]), `${where}: ends on a little word`);
      // a little word keeps the word it stood before ("the palm" stays "the palm", never "the" before another word)
      for (let i = 0; i < w.length; i++) {
        if (!little.has(w[i])) continue;
        assert.ok(from.some((q, k) => q === w[i] && from[k + 1] === w[i + 1]), `${where}: "${w[i]}" has lost its word`);
      }
      // nothing is added, and the words keep their order
      let k = 0;
      for (const q of w) { k = from.indexOf(q, k); assert.ok(k >= 0, `${where}: "${q}" is not in the label in that order`); k++; }
      assert.ok(!seen.has(words), `${where}: the same words twice on one list`);
      seen.add(words);
    }
  }
  assert.ok(listed >= 100 && shortened >= 60, `${listed} movements listed, ${shortened} shortened`);
});

test('the list keeps clear of the touch buttons, the tutorial card and the brain where the window allows', () => {
  // (the check of the list) a phone held sideways, 844x390: the touch buttons begin at y = 188
  const buttons = [[740, 188, 784, 232], [788, 188, 838, 232], [740, 236, 838, 280]], brain = [242, -100, 604, 311];
  const old = [648, 8, 836, 234]; // one column of six 30 px names, as it was drawn
  assert.ok(chooserCost(old, { buttons, brain, height: 390 }).hard > 4000, 'it lay on View and Pause');
  const two = [611, 8, 836, 177]; // two columns of 44 px names, as drawn now
  assert.deepEqual(chooserCost(two, { buttons, brain, height: 390 }), { hard: 0, soft: 0, hint: 0 });
  // within gapPx of a button is not clear, but is only `soft` in the way
  const near = chooserCost([611, 8, 836, 185], { buttons, brain, height: 390 });
  assert.equal(near.hard, 0);
  assert.ok(near.soft > 0);
  // past the window's foot, and on the tutorial card, a name cannot be tapped
  assert.ok(chooserCost([700, 8, 836, 400], { height: 390 }).hard > 0);
  assert.ok(chooserCost([234, 8, 382, 241], { card: [8, 8, 252, 100], height: 844 }).hard > 0, 'over the card\'s right end, as it was');
  assert.equal(chooserCost([258, 8, 382, 254], { card: [8, 8, 252, 100], height: 844 }).hard, 0);
  // the brain's box is `soft`: the movement places lie in it
  assert.ok(chooserCost([459, 8, 659, 170], { brain: [160, -96, 509, 299], height: 375 }).soft > 0);
  // its outermost px hold no place: a list 3 px into it is clear (390x844: two columns of finger-high names end at
  // y = 184 over a brain that begins at 181)
  assert.deepEqual(chooserCost([182, 8, 382, 184], { brain: [76, 181, 316, 460], height: 844 }), { hard: 0, soft: 0, hint: 0 });
  assert.ok(chooserCost([182, 8, 382, 184 + CHOOSER_FIT.brainEdgePx], { brain: [76, 181, 316, 460], height: 844 }).soft > 0);
  assert.ok(CHOOSER_FIT.brainEdgePx > 0 && CHOOSER_FIT.brainEdgePx <= 12);
  assert.deepEqual(chooserCost(null), { hard: Infinity, soft: Infinity, hint: Infinity });
  assert.deepEqual(chooserCost([5, 5, 5, 9]), { hard: Infinity, soft: Infinity, hint: Infinity }, 'an empty box is no arrangement');
});

test('beside the tutorial card the list is as narrow as the room, and below it when there is none', () => {
  const F = CHOOSER_FIT;
  assert.deepEqual(chooserRoom({ cols: 1, width: 390 }), { topPx: F.edgePx, roomPx: null }, 'no card: the style sheet\'s own width');
  // 390 wide with the card to x = 252: 390 - 8 - 258 = 124 px of room, enough for one column, not for two
  assert.deepEqual(chooserRoom({ cols: 1, width: 390, card: [8, 8, 252, 100] }), { topPx: 8, roomPx: 124 });
  assert.deepEqual(chooserRoom({ cols: 2, width: 390, card: [8, 8, 252, 100] }), { topPx: 106, roomPx: null });
  // a card too wide for even one column: the list starts below it
  assert.deepEqual(chooserRoom({ cols: 1, width: 390, card: [8, 8, 300, 80] }), { topPx: 86, roomPx: null });
  // two columns are as narrow as the room right of the brain's box, never under their least width
  assert.deepEqual(chooserRoom({ cols: 2, width: 844, brain: [242, -100, 604, 311] }), { topPx: 8, roomPx: 226 });
  assert.deepEqual(chooserRoom({ cols: 2, width: 667, brain: [160, -96, 509, 299] }), { topPx: 8, roomPx: F.minWidthPx[2] });
  assert.deepEqual(chooserRoom({ cols: 1, width: 667, brain: [160, -96, 509, 299] }), { topPx: 8, roomPx: null }, 'one column keeps its width');
  assert.ok(F.minWidthPx[1] >= 100 && F.minWidthPx[2] >= 2 * 90, 'room for the words');
  // (3 December 2026) beside the column of touch buttons of a phone held sideways (844x390: its left edge at x = 740):
  // the list ends gapPx left of it, two columns at their least width, the card's room counted from there
  assert.deepEqual(chooserRoom({ cols: 2, width: 844, brain: [230, -108, 616, 328], card: [16, 14, 308, 76], beside: 740 }), { topPx: 8, roomPx: F.minWidthPx[2], rightPx: 844 - 740 + F.gapPx });
  assert.deepEqual(chooserRoom({ cols: 2, width: 667, brain: [149, -104, 520, 316], beside: 563 }), { topPx: 8, roomPx: F.minWidthPx[2], rightPx: 110 });
  assert.deepEqual(chooserRoom({ cols: 2, width: 844, brain: [242, -100, 604, 311], beside: null }), { topPx: 8, roomPx: 226 }, 'no buttons to stand beside: as before');
});

test('the list starts under the limits line of a wide window, and under the status card of a tall one where it fits (section 245)', () => {
  const F = CHOOSER_FIT;
  // the limits line across the top of a phone held sideways, to y = 19 (two rows at 667x375: to y = 34): the list
  // starts gapPx under it
  assert.deepEqual(chooserRoom({ cols: 1, width: 844, under: 19 }), { topPx: 19 + F.gapPx, roomPx: null });
  assert.deepEqual(chooserRoom({ cols: 2, width: 667, under: 34, beside: 540 }), { topPx: 34 + F.gapPx, roomPx: null, rightPx: 667 - 540 + F.gapPx });
  assert.deepEqual(chooserRoom({ cols: 1, width: 844, under: null }), { topPx: F.edgePx, roomPx: null }, 'no line: as before');
  assert.deepEqual(chooserRoom({ cols: 1, width: 844, under: 0 }), { topPx: F.edgePx, roomPx: null });
  // under the line and below a tutorial card too wide to stand beside: the lower of the two starts
  assert.deepEqual(chooserRoom({ cols: 1, width: 390, card: [8, 8, 300, 80], under: 19 }), { topPx: 86, roomPx: null });
  assert.deepEqual(chooserRoom({ cols: 1, width: 390, card: [8, 8, 300, 20], under: 40 }), { topPx: 46, roomPx: null });
  // a list on the limits line is in the way like one on a touch button
  const line = [86, 0, 758, 19];
  assert.equal(chooserCost([508, 8, 708, 184], { line, height: 390 }).hard, 200 * 11, 'as it was drawn: 200x11 px on the line');
  assert.deepEqual(chooserCost([508, 25, 708, 201], { line, height: 390 }), { hard: 0, soft: 0, hint: 0 });
  assert.deepEqual(chooserCost([508, 8, 708, 184], { line: null, height: 390 }), { hard: 0, soft: 0, hint: 0 }, 'no line given (a tall window): as before');
  // a tall window: the place under the status card is taken only where the list there lies on no card
  const tablet = [[12, 28, 756, 119], [48, 0, 720, 19], [12, 552, 756, 709], [12, 717, 632, 818]];
  assert.equal(chooserOnBoxes([560, 125, 760, 301], tablet), 0, 'a tablet: under the status card the list lies on nothing');
  assert.equal(chooserOnBoxes([560, 8, 760, 184], tablet), 196 * (119 - 28) + 160 * 11, 'where it stood: on the status card and the limits line');
  const phone = [[12, 59, 378, 162], [12, 0, 378, 51], [12, 312, 378, 520], [12, 530, 254, 618]];
  assert.equal(chooserOnBoxes([234, 199, 382, 509], phone), 144 * 197, 'a phone: under the status card it would lie on the colour key');
  assert.equal(chooserOnBoxes([560, 125, 760, 301], [null, [0, 0, 0, 0]]), 0, 'a missing or empty box counts for nothing');
  assert.equal(chooserOnBoxes(null, tablet), Infinity);
  assert.ok(Number.isInteger(F.infoFrames) && F.infoFrames >= 2, 'the list is measured again for a few frames after the level or the card changes');
});

test('the arrangement taken is the one least in the way, taller names first', () => {
  const tries = CHOOSER_FIT.tries;
  assert.deepEqual(tries.map(t => `${t.cols}${t.rows}${t.beside ? '-beside' : ''}`), ['1tall', '2tall', '1short', '2short', '2tall-beside', '2short-beside', '1short-beside', '2tight', '2tight-beside', '1tight-beside']);
  assert.deepEqual(tries.filter(t => t.lastResort).map(t => `${t.cols}${t.rows}`), ['2tight', '2tight', '1tight'], 'the small names, and only they, are a last resort');
  assert.equal(tries[tries.length - 1].lastResort, true);
  // (the rule of the pick, on the five arrangements at the top right; the one beside the buttons is checked below)
  const top = tries.filter(t => !t.beside), pick = costs => chooserPick(costs, top);
  const c = (hard, soft) => ({ hard, soft });
  assert.equal(pick([]), -1);
  assert.equal(pick([c(Infinity, Infinity)]), -1);
  assert.equal(pick([c(0, 0), c(0, 0)]), 0, 'the first that is clear');
  // on a button is worse than anything else: 844x390 with six names
  assert.equal(pick([c(8300, 0), c(0, 0)]), 1);
  // the small names only when every other arrangement is on a button (667x375 with six names)
  assert.equal(pick([c(8300, 9075), c(1693, 9739), c(5314, 7604), c(1027, 9364), c(0, 6520)]), 4);
  assert.equal(pick([c(4351, 9000), c(0, 6437), c(0, 6255), c(0, 6077), c(0, 4812)]), 1, 'taller names are kept for a little more of the brain\'s box');
  assert.equal(pick([c(0, 9800), c(0, 9900), c(0, 4234), c(0, 5000), c(0, 3000)]), 2, 'but not for much more of it');
  assert.equal(pick([c(500, 0), c(900, 0), c(700, 0), c(500, 0), c(100, 0)]), 4, 'on a button everywhere: the least of it');
  // (3 December 2026) with main's touch buttons, as drawn at 844x390 and 667x375 with the hip's six names: nothing at
  // the top right is clear but the small names (at 667x375 not even they), and the finger-high names beside the
  // buttons are taken over them, though they lie on part of the brain's box; a window with no buttons to stand beside
  // skips that arrangement (null). (The six arrangements of that time, section 252 added four.)
  const six = tries.filter(t => !t.beside || (t.cols === 2 && t.rows === 'tall'));
  assert.deepEqual(six.map(t => `${t.cols}${t.rows}${t.beside ? '-beside' : ''}`), ['1tall', '2tall', '1short', '2short', '2tall-beside', '2tight']);
  assert.equal(chooserPick([c(10060, 176), c(4062, 293), c(8124, 352), c(2745, 625), c(0, 13000), c(0, 0)], six), 4);
  assert.equal(chooserPick([c(10060, 12529), c(5093, 10052), c(8696, 9756), c(4062, 8953), c(0, 27000), c(1278, 7557)], six), 4);
  assert.equal(chooserPick([c(10060, 176), c(4062, 293), c(8124, 352), c(2745, 625), null, c(0, 0)], six), 5);
  assert.equal(chooserPick([c(0, 0), c(0, 0), c(0, 0), c(0, 0), c(0, 13000), c(0, 0)], six), 0, 'a clear arrangement at the top right comes first');
  assert.ok(CHOOSER_FIT.softKeep > 0.5 && CHOOSER_FIT.softKeep < 1);
});

test('a chosen name is the area\'s ordinary press, and the tip keeps off the list', () => {
  const app = readFileSync(new URL('../scene/src/ns-app.mjs', import.meta.url), 'utf8');
  assert.match(app, /type: 'muscle', regionId: c\.regionId, actionId: c\.actionId, regionOnly: false/);
  assert.ok(TIP_KEEP_OFF.cards.includes('.ns-move-chooser'));
  // one listener pair on the list's box, whatever the number of names and however often it is drawn again (each
  // drawing added two listeners per name to the page's list, never taken off)
  const draw = app.slice(app.indexOf('function drawMoveChooser('), app.indexOf('function fitMoveChooser('));
  assert.ok(draw.length > 200);
  assert.equal((draw.match(/listen\(/g) || []).length, 2, 'pointerdown and click, once, on the box');
  assert.match(draw, /closest\('\.ns-move-chooser-move'\)/);
  // a mouse click after a touch puts the list away on a screen that takes both
  assert.match(app, /if \(touchClick\) chooser\.touched = true;\s*else if \(timing\.events\.some\(event => event\?\.type === 'click'\)\) chooser\.touched = false;/);
  const css = readFileSync(new URL('../scene/example/quiet.css', import.meta.url), 'utf8');
  assert.match(css, /\.ns-move-chooser \{ position: absolute; top: var\(--ns-chooser-top, 8px\); right: var\(--ns-chooser-right, 8px\);/, 'at the top right, below the tutorial card when there is no room beside it, or left of the touch buttons (CHOOSER_FIT beside)');
  assert.match(css, /max-width: min\(38%, 210px, var\(--ns-chooser-room, 210px\)\);/);
  assert.match(css, /\.ns-move-chooser-move \{ min-height: 30px;/);
  assert.match(css, /\.ns-move-chooser\[data-rows="tall"\] \.ns-move-chooser-move \{ min-height: 44px; \}/, 'finger-high where the window allows');
});

// 9 December 2026 (ns-app CHOOSER_TUTORIAL): the list that the taps of the tutorial's first two steps opened stayed open
// to its end and covered the tutorial's last line and the status card on phones.
test('the tutorial puts the list away when it goes on past the steps that ask for an area, and at its end; the aim brings it back', () => {
  assert.equal(CHOOSER_TUTORIAL.on, true);
  assert.deepEqual([...CHOOSER_TUTORIAL.steps], ['lookStrip', 'pressArea']);
  const run = (frames, s = null) => frames.map(f => (s = chooserListStep(s, { touch: true, ...f })));
  // step 1's tap lists the area; step 2 asks for it again, so the change to step 2 leaves it; the change to step 3 puts it
  // away although the aim is still on it (the tap's place), and it stays away while the aim stays there
  let r = run([{ goal: 'lookStrip' }, { goal: 'lookStrip', gazeId: 'neck', tap: true }, { goal: 'pressArea', gazeId: 'neck' },
    { goal: 'pressArea', gazeId: 'neck', tap: true }, { goal: 'chooseLimb', gazeId: 'neck', tap: true }, { goal: 'chooseLimb', gazeId: 'neck' }, { goal: 'chooseLimb', gazeId: 'neck' }]);
  assert.deepEqual(r.map(x => x.list), ['keep', 'set', 'set', 'set', 'clear', 'keep', 'keep']);
  assert.equal(r[6].shut, 'neck');
  // a new tap on the same area lists it again, and then it stays while the step lasts, wherever the aim goes
  r = run([{ goal: 'chooseLimb', gazeId: 'neck', tap: true }, { goal: 'chooseLimb' }, { goal: 'chooseLimb' }], r[6]);
  assert.deepEqual(r.map(x => x.list), ['set', 'keep', 'keep']);
  assert.equal(r[2].shut, null);
  // the aim that leaves the area put away and comes back, or goes to another area, lists it as before
  const shutAgain = run([{ goal: 'aimJoint', gazeId: 'neck' }], r[2])[0];
  assert.equal(shutAgain.list, 'clear', 'the next step puts it away again');
  r = run([{ goal: 'aimJoint' }, { goal: 'aimJoint', gazeId: 'neck' }], shutAgain);
  assert.deepEqual(r.map(x => x.list), ['keep', 'set']);
  assert.deepEqual(run([{ goal: 'aimJoint', gazeId: 'jaw' }], shutAgain).map(x => x.list), ['set']);
  // the end of the tutorial (no step) puts it away; after it nothing more is put away
  r = run([{ goal: null, gazeId: 'jaw' }, { goal: null, gazeId: 'jaw' }, { goal: null, gazeId: 'jaw', tap: true }, { goal: null }, { goal: null }], { goal: 'readInfo', shut: null });
  assert.deepEqual(r.map(x => x.list), ['clear', 'keep', 'set', 'keep', 'keep']);
  // without a tutorial step change it is the list's own rule: the area the aim is on; a tap on nothing, or a mouse, clears it
  assert.deepEqual(run([{ gazeId: 'jaw' }, {}, { tap: true }]).map(x => x.list), ['set', 'keep', 'clear']);
  assert.equal(chooserListStep({ goal: null, shut: null }, { touch: false }).list, 'clear');
  // the rule off: never put away by the tutorial
  assert.equal(chooserListStep({ goal: 'pressArea', shut: null }, { touch: true, gazeId: 'neck', goal: 'chooseLimb', on: false }).list, 'set');
});

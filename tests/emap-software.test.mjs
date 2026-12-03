// The electrical map's modules in Software drawing. The Canvas 2D renderer cannot draw the map: its lines are made in
// a WebGL shader, so the map's card holds one plain sentence that says what to do, and the blue lines stay. (The game
// no longer starts the map from play: the M key was taken out on main. These checks keep to the modules themselves.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ambientLinesShown } from '../scene/src/ns-emap-ambient.mjs';
import { createEmapCard } from '../scene/src/ns-emap-card.mjs';
import { EMAP as WORDS } from '../scene/src/ns-text.mjs';
import { fakeDoc, all, hasClass } from './fake-doc.mjs';

const source = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the blue lines give way to the map only where the map can be drawn', () => {
  // WebGL: as before. The lines are off while the map is on and while it eases out.
  assert.equal(ambientLinesShown({ enabled: true, mapOn: false, mapAmount: 0, software: false }), true);
  assert.equal(ambientLinesShown({ enabled: true, mapOn: true, mapAmount: 0, software: false }), false);
  assert.equal(ambientLinesShown({ enabled: true, mapOn: true, mapAmount: 1, software: false }), false);
  assert.equal(ambientLinesShown({ enabled: true, mapOn: false, mapAmount: 0.4, software: false }), false);
  // Software drawing: M does not take them away.
  assert.equal(ambientLinesShown({ enabled: true, mapOn: true, mapAmount: 0, software: true }), true);
  assert.equal(ambientLinesShown({ enabled: true, mapOn: false, mapAmount: 0, software: true }), true);
  // A map drawn in WebGL a moment ago (the WebGL context was lost during play) first eases out.
  assert.equal(ambientLinesShown({ enabled: true, mapOn: true, mapAmount: 0.4, software: true }), false);
  // A view that shows no such lines shows none in either drawing.
  assert.equal(ambientLinesShown({ enabled: false, mapOn: false, mapAmount: 0, software: false }), false);
  assert.equal(ambientLinesShown({ enabled: false, mapOn: true, mapAmount: 0, software: true }), false);
  assert.equal(ambientLinesShown(), true);
});

test('the map card holds one plain sentence in Software drawing, and its legend again in WebGL', () => {
  const doc = fakeDoc(), root = doc.createElement('div');
  const card = createEmapCard({ doc, root, text: WORDS });
  const note = all(card.el, e => hasClass(e, 'ns-emap-plain-note'));
  assert.equal(note.length, 1);
  assert.equal(note[0].textContent, WORDS.software);
  assert.equal(hasClass(card.el, 'ns-emap-plain'), false, 'the legend at the start');
  assert.equal(card.setPlain(true), true);
  assert.ok(hasClass(card.el, 'ns-emap-card') && hasClass(card.el, 'ns-emap-plain'));
  assert.equal(card.setPlain(true), false, 'written only when it changes');
  assert.equal(card.setPlain(false), true);
  assert.ok(hasClass(card.el, 'ns-emap-card') && !hasClass(card.el, 'ns-emap-plain'));
  // words without that sentence: the card stays the legend
  const { software, ...older } = WORDS;
  const plainless = createEmapCard({ doc, root: doc.createElement('div'), text: older });
  assert.equal(all(plainless.el, e => hasClass(e, 'ns-emap-plain-note')).length, 0);
  assert.equal(plainless.setPlain(true), false);
  assert.equal(hasClass(plainless.el, 'ns-emap-plain'), false);
});

test('the sentence is plain and names the link the page really has, where the page has it', () => {
  assert.match(WORDS.software, /^Software drawing cannot show this map\./);
  assert.match(WORDS.software, /"Lightweight WebGL"/);
  // the link's words while Software drawing is in use
  assert.match(source('scene/example/device-entry.js'), /drawingLink\.textContent = software \? 'Lightweight WebGL' : 'Software drawing'/);
  // the line of links is kept at the foot of the page in every mode
  assert.match(WORDS.software, /at the foot of the page\.$/);
  assert.match(source('scene/example/quiet.css'), /\.preview-note, \.preview-note\[class\] \{\s*position: fixed; left: 10px; bottom: 6px; top: auto;/);
  assert.doesNotMatch(WORDS.software, /shader|renderer|canvas|GPU|context/i);
  assert.ok(WORDS.software.length <= 110, 'short enough for the small card');
});

test('in a narrow window the plain card is low and wide and starts below the tutorial prompt', () => {
  const css = source('scene/example/quiet.css');
  const plain = css.indexOf('.ns-app[data-ns-emap="on"]:not([data-ns-phase="loading"]) .ns-emap-card.ns-emap-plain { display: block;');
  const narrow = css.indexOf('.ns-app[data-ns-emap="on"]:not([data-ns-phase="loading"]) .ns-emap-card.ns-emap-plain { width: min(344px, calc(100vw - 16px)); padding: 6px 10px; }');
  assert.ok(plain > 0 && narrow > plain, 'the narrow window\'s width comes after the usual one, so it wins there');
  const rest = css.slice(plain);
  // the same windows as the usual card's own narrow rule
  assert.match(rest, /@media \(max-width: 900px\), \(max-aspect-ratio: 1\/1\) \{\s+\.ns-app\[data-ns-emap="on"\]:not\(\[data-ns-phase="loading"\]\) \.ns-emap-card\.ns-emap-plain \{ width: min\(344px, calc\(100vw - 16px\)\); padding: 6px 10px; \}\s+\.ns-emap-card\.ns-emap-plain \.ns-emap-head \{ margin-bottom: 2px; \}\s+\}/);
  assert.ok(css.includes('@media (max-width: 900px), (max-aspect-ratio: 1/1) {\n  .ns-emap-card { top: 64px; right: 8px; width: min(230px, calc(100vw - 16px));'), 'the usual card keeps its own narrow rule');
  // below the prompt where the two share a column, at the levels that show the prompt; lower still where the prompt
  // is taller. The full level keeps the card's place under the status panel.
  assert.match(rest, /@media \(max-width: 660px\) \{\s+\.ns-app:not\(\[data-ns-read="more"\]\) \.ns-emap-card\.ns-emap-plain \{ top: 108px; \}\s+\}/);
  assert.match(rest, /@media \(max-width: 359px\) \{\s+\.ns-app:not\(\[data-ns-read="more"\]\) \.ns-emap-card\.ns-emap-plain \{ top: 122px; \}\s+\.ns-emap-card\.ns-emap-plain \.ns-emap-plain-note \{ font-size: 11px; \}\s+\}/);
  assert.ok(rest.indexOf('@media (max-width: 359px)') > rest.indexOf('@media (max-width: 660px)'), 'the narrower window\'s rule is the later one');
  // Every rule added for the narrow window names the plain form, so the legend drawn in WebGL is not touched.
  const added = rest.slice(rest.indexOf('@media (max-width: 900px), (max-aspect-ratio: 1/1) {'), rest.indexOf('@media (max-width: 359px)') + 260);
  const selectors = [...added.matchAll(/^\s+(\.[^{]+)\{/gm)].map(m => m[1].trim());
  assert.equal(selectors.length, 5);
  for (const selector of selectors) assert.ok(selector.includes('.ns-emap-card.ns-emap-plain'), selector);
});

test('the card\'s plain form is styled after the legend\'s rules and is shown at every reading level', () => {
  const css = source('scene/example/quiet.css');
  const plain = css.indexOf('.ns-app[data-ns-emap="on"]:not([data-ns-phase="loading"]) .ns-emap-card.ns-emap-plain {');
  assert.ok(plain > 0);
  // every other rule that shows, hides or sizes the card comes earlier, so the plain form wins where they tie
  for (const rule of ['.ns-app[data-ns-read="off"] .ns-emap-card', '.ns-app[data-ns-emap="on"][data-ns-read="more"]:not([data-ns-phase="loading"]) .ns-emap-card {',
    '.ns-app[data-ns-read="more"] .ns-emap-more { display: block; }', '.ns-app[data-ns-read="more"] .ns-emap-card { top:']) {
    const at = css.lastIndexOf(rule);
    assert.ok(at > 0 && at < plain, rule);
  }
  assert.match(css, /\.ns-emap-card\.ns-emap-plain > :is\(\.ns-emap-rows, \.ns-emap-honest, \.ns-emap-more\) \{ display: none; \}/);
  assert.match(css, /\.ns-emap-plain-note \{ display: none;/);
  assert.match(css, /\.ns-emap-card\.ns-emap-plain \.ns-emap-plain-note \{ display: block; \}/);
});

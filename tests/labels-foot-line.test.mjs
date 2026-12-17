// 17 December 2026 (DESIGN-DECISIONS section 247): the page's foot line of links is among the boxes the area labels
// (and the tutorial cue's words) keep off, word by word, and the 3D arrows' plan does not move for it. Wiring only;
// browser-labels-foot-line checks the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const three = readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');

test('wiring: the foot line\'s words are boxes for the labels only', () => {
  const at = three.indexOf("for (const note of root.querySelectorAll('.preview-note')) {");
  assert.ok(at > 0, 'the foot line is read');
  const block = three.slice(at, at + 700);
  assert.match(block, /roWatch\(note\);/, 'watched for a change of size (the line wraps in a narrow window)');
  assert.match(block, /for \(const e of Array\.from\(note\.children \|\| \[\]\)\) \{/, 'word by word');
  assert.match(block, /hudRectCache\.push\(\{ x0: r\.left - o\.left, y0: r\.top - o\.top, x1: r\.right - o\.left, y1: r\.bottom - o\.top, quiet: true, foot: true \}\);/);
  // (inside readHudRectsNow, before every box is marked as words)
  const read = three.indexOf('function readHudRectsNow(key) {'), words = three.indexOf('for (const r of hudRectCache) { r.words = r !== tipZone; r.weight = LABEL_WORDS_WEIGHT; }');
  assert.ok(read > 0 && at > read && at < words, 'read with the other boxes');
  // (the arrows' own plan leaves out every box flagged quiet)
  assert.match(three, /if \(r\.info \|\| r\.orient \|\| r\.chip \|\| r\.quiet\) continue;/);
});

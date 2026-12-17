// 17 December 2026 (DESIGN-DECISIONS section 246): the look-around hint and the colour key with "Sources and rights"
// open on a phone held upright. The open key does not dock; the hint, placed over the information card, lay on the
// list's last lines. The key is now noted docked or not, so the hint goes between the two groups of touch buttons
// (portraitHintBetween, as for the docked key); with no such strip it is not drawn while it would lie on the key
// (portraitHintOnKey). And the key drawn over the status card has a solid ground (setLegendOver, quiet.css).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = n => readFileSync(new URL(`../scene/${n}`, import.meta.url), 'utf8');

test('the hint\'s words lie on the colour key\'s when they share more than onKeyPx of height', async () => {
  const { portraitHintOnKey, portraitHintBetween, PORTRAIT_HINT } = await import('../scene/src/ns-app.mjs');
  // (the key's box less its padding, 9 px; the hint's box less its own, 5 px)
  // 390x844, "Sources and rights" open: the key y 250-522, the hint 482-522
  assert.equal(portraitHintOnKey({ y0: 259, y1: 513 }, 517, 30), true);
  // 360x640: the key y 59-362, the hint 328-368
  assert.equal(portraitHintOnKey({ y0: 68, y1: 353 }, 363, 30), true);
  // 375x667: the key ends at 346 and the hint stands from 355 to 395
  assert.equal(portraitHintOnKey({ y0: 68, y1: 337 }, 390, 30), false);
  // 375x667 in the tutorial: the docked key y 249-359 and the hint 355-395 share 4 px of padding, and no words
  assert.equal(portraitHintOnKey({ y0: 258, y1: 350 }, 390, 30), false);
  // words that touch, or share no more than onKeyPx, are not on each other
  assert.equal(portraitHintOnKey({ y0: 68, y1: 360 }, 390, 30), false);
  assert.equal(portraitHintOnKey({ y0: 68, y1: 360 + PORTRAIT_HINT.onKeyPx }, 390, 30), false);
  assert.equal(portraitHintOnKey({ y0: 68, y1: 361 + PORTRAIT_HINT.onKeyPx }, 390, 30), true);
  // a key that starts under the hint
  assert.equal(portraitHintOnKey({ y0: 400, y1: 600 }, 390, 30), false);
  // no key; no place; a hint whose height is not known counts as wordsPx tall
  assert.equal(portraitHintOnKey(null, 390, 30), false);
  assert.equal(portraitHintOnKey({ y0: 68, y1: 353 }, NaN, 30), false);
  assert.equal(portraitHintOnKey({ y0: 68, y1: 353 }, 363, NaN), true);
  assert.equal(portraitHintOnKey({ y0: 68, y1: 363 - PORTRAIT_HINT.wordsPx }, 363, NaN), false);
  // where a strip between the buttons takes the hint (390x844) it is drawn there; at 360x640 there is none
  const groups = (W, H) => [{ x0: 6, x1: 100, y0: H - 222, y1: H - 130 }, { x0: W - 129.6, x1: W - 6, y0: H - 270, y1: H - 130 }]; // (the two groups as laid out)
  assert.deepEqual(portraitHintBetween({ y0: 250, y1: 522 }, 522, 844, groups(390, 844)), { left: 106, bottom: 130, maxWidth: 148 }, 'the open key at 390x844: between the buttons');
  assert.equal(portraitHintBetween({ y0: 59, y1: 362 }, 368, 640, groups(360, 640)), null, 'the open key at 360x640: no strip');
});

test('wiring: the key is noted docked or not, a spot with hide draws nothing, and the key over the status card is marked', () => {
  const app = src('src/ns-app.mjs'), three = src('src/ns-scene-three.mjs'), quiet = src('example/quiet.css');
  assert.match(app, /e\.classList\.contains\('ns-panel-legend'\)\) \{ upperKey = \{ y0, y1: r\.bottom - o\.top \}; upperKeyEl = e; \}/);
  assert.doesNotMatch(app, /dockedKey/);
  assert.match(app, /between = portraitHintBetween\(upperKey, hintFoot, H, groups\);/);
  assert.match(app, /if \(!between && upperKey\) \{\n[^]*?hide = portraitHintOnKey\(\{ y0: upperKey\.y0 \+ pad\(upperKeyEl, 'paddingTop'\), y1: upperKey\.y1 - pad\(upperKeyEl, 'paddingBottom'\) \}, hintFoot - hb, /);
  assert.match(app, /else if \(hide && hintPortSpot\) hintPortSpot = \{ \.\.\.hintPortSpot, hide: true \};/);
  assert.match(app, /st\.opacity = spot && spot\.hide === true \? '0' : '';/);
  assert.match(app, /\$\{spot\.align\},\$\{spot\.hide === true \? 1 : 0\}/, 'a change of hide alone places the hint again');
  assert.match(three, /if \(i === 1 && legendSlot\) \{[^\n]*setLegendOver\(false\); return; \}/);
  assert.match(three, /const use = chosen \|\| candidates\.find\(clearPanels\) \|\| \(i === 1 && Number\.isFinite\(legendOpenH\) \? at\(left, top\) : candidates\[0\]\);/, 'the open key with no clear place: at the top');
  assert.match(three, /h = i === 1 && size && Number\.isFinite\(legendOpenH\) \? legendOpenH : size \? size\[1\] : d\.y1 - d\.y0;/, 'the open key is placed by its height at the list\'s cap');
  assert.match(three, /if \(!\(reserved && reserved\.layout === 'portrait' && LEGEND_FIT\.on\) && detailsBody\.style && detailsBody\.style\.maxHeight\) detailsBody\.style\.maxHeight = '';/, 'the list\'s cap is taken off outside the upright window');
  assert.match(app, /if \(between && infoBox && between\.left < infoBox\.x1 - 2 && [^\n]*\) between = null;/, 'not between the buttons where the information card stands');
  assert.match(three, /if \(i === 1\) setLegendOver\(Boolean\(statusDrawn && size\) && /);
  assert.match(three, /legend\.setAttribute\('data-ns-over', 'status'\); else legend\.removeAttribute\('data-ns-over'\);/);
  assert.match(quiet, /\.ns-hud \.ns-panel-legend\[data-ns-over="status"\] \{ background: #090d14; \}/);
  // (closed again: stale only until the key's height is reported anew, and docked by the closed height as last measured)
  assert.match(three, /details\.addEventListener\('toggle', \(\) => \{ partSeen\.clear\(\); markLegendStale\(panelSizes && panelSizes\[1\] \? panelSizes\[1\]\[1\] : NaN\); \}\);/);
  assert.match(three, /if \(!stale && !keep\) portraitLegendFullPx = h \+ drop\(legendLevel\);/);
  assert.doesNotMatch(three, /if \(!stale\) portraitLegendFullPx = /);
  assert.match(three, /partSeen\.clear\(\); levelStaleCalls = 0; portraitLegendFullPx = NaN; \}/, 'a change of the window: the closed height is measured anew');
});

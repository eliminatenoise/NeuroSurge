// 18 December 2026 (DESIGN-DECISIONS section 249): a small desktop window wider than tall. Up to 600 px wide the style
// sheet's rule for narrow windows, meant for an upright phone, set the look-around hint as one line across the whole
// width at the height of the upright band: in a window wider than tall the cards stand at the sides, and the line lay
// on both (600x400 at the full reading level: 113x25 px of the status card and of the information card) and crossed
// the brain. And the limb buttons' row, which the hint lifts over the page's foot line from 601 px, stood on the line's
// first row (3 to 8 px of four links). The hint now keeps the place it has in wider windows, in the middle of the foot,
// and the row stands over the foot line by the style sheet too, so it is clear of it while the hint is away (the mouse
// captured; here the hint is taken away by hand).
// At 600x400 and 568x320, a limb chosen, an area stepped to, at the short and the full level and with the cards off:
// the hint lies on no card, the row on no link of the foot line and not on the hint, and the hint is at most about
// half the window wide. At 620x420 and 640x480 with the hint away: the row lies on no link. At 800x600, where the foot
// line has one row, the row with the hint away stands 34 px over the foot as before.
// And on a phone held sideways (568x320) with the touch set switched off the same holds: there the hint's words stay
// the same, so its place and the row's are measured again when the touch set goes or comes (the keys hold it).
// And a window made smaller during play (1280x720 to 600x400, 800x600 to 500x400, 1280x720 to 568x320) ends as one
// opened at that size: the limb buttons over the hint, nothing on anything.
// On update 111 it fails at 600x400 (the row on "Game editions" and three more links; run on, the hint on both cards).
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; NS_TEST_ROOT
// for another tree).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST); await once(server, 'listening');
const host = HOST + ':' + server.address().port; allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
const errors = [], all = [];
const measure = () => {
  const shown = e => { if (!e || e.closest('[hidden]')) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false; const q = e.getBoundingClientRect(); return q.width > 1 && q.height > 1; };
  const box = sel => { const e = document.querySelector(sel); return shown(e) ? e.getBoundingClientRect() : null; };
  // (more than 2 px both ways: boxes that only touch are not on each other)
  const meet = (a, b) => { if (!a || !b) return null; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return w > 2 && h > 2 ? `${Math.round(w)}x${Math.round(h)}` : null; };
  const hint = box('.ns-shell-toast'), row = box('.ns-limbs'), status = box('.ns-hud .ns-panel-info'), card = box('.ns-infopanel');
  // (a link that wraps is read line by line, not as the box around both lines)
  const links = [...document.querySelectorAll('.preview-note > *')].filter(shown).flatMap(e => [...e.getClientRects()].map(r => [(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 20), r]));
  const hits = [];
  for (const [name, a, b] of [['the hint on the status card', hint, status], ['the hint on the information card', hint, card], ['the row on the hint', row, hint], ['the row on the status card', row, status], ['the row on the information card', row, card]]) { const m = meet(a, b); if (m) hits.push(`${name} ${m}`); }
  for (const [n, r] of links) { const m = meet(row, r); if (m) hits.push(`the row on "${n}" ${m}`); const k = meet(hint, r); if (k) hits.push(`the hint on "${n}" ${k}`); }
  return { hits, links: links.length, footRows: links.map(l => l[1].top).sort((x, y) => x - y).reduce((n, t, i, ts) => n + (i === 0 || t - ts[i - 1] > 10 ? 1 : 0), 0), footTop: Math.round(Math.min(...links.map(l => l[1].top))), hint: hint ? [hint.left, hint.top, hint.right, hint.bottom].map(Math.round) : null,
    touch: document.querySelectorAll('#ns-device-touch:not([hidden]) button').length,
    row: row ? [row.left, row.top, row.right, row.bottom].map(Math.round) : null, cards: [status, card].filter(Boolean).length, read: document.querySelector('#ns-app')?.dataset.nsRead || '' };
};
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const open = async (W, H, touch = false) => {
  const ctx = await browser.newContext(touch ? { viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: PHONE } : { viewport: { width: W, height: H } });
  await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => ['ready', 'playing'].includes(window.__nsQA?.inspect?.().shell.mode), null, { timeout: 120000 });
  await page.keyboard.press('Enter').catch(() => {});
  await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  return { ctx, page };
};
try {
  // (the hint showing: the two sizes the narrow windows' rule covered)
  for (const [W, H] of [[600, 400], [568, 320]]) {
    const { ctx, page } = await open(W, H);
    const press = async (key, state) => { await page.keyboard.press(key); await page.waitForTimeout(1200); all.push({ size: `${W}x${H}`, W, H, state, kind: 'hint', ...(await page.evaluate(measure)) }); };
    await press('3', 'a limb chosen');
    await press('ArrowRight', 'an area stepped to');
    await press('r', 'the full level');
    await press('e', 'the full level, the view from behind');
    await press('e', 'the full level, the eye view again');
    await press('r', 'the cards off');
    await press('r', 'the short level again');
    await ctx.close();
  }
  // (the hint away, as while the mouse is captured: the row by the style sheet alone)
  for (const [W, H] of [[620, 420], [640, 480], [600, 400], [800, 600]]) {
    const { ctx, page } = await open(W, H);
    await page.keyboard.press('3'); await page.waitForTimeout(900);
    await page.evaluate(() => { document.querySelector('.ns-shell-toast').hidden = true; });
    await page.waitForTimeout(700);
    all.push({ size: `${W}x${H}`, W, H, state: 'the hint away', kind: 'away', ...(await page.evaluate(measure)) });
    await page.keyboard.press('r'); await page.waitForTimeout(1200);
    all.push({ size: `${W}x${H}`, W, H, state: 'the hint away, the full level', kind: 'away', ...(await page.evaluate(measure)) });
    await ctx.close();
  }
  // (a phone held sideways, the touch set switched off with "Touch controls": the hint's words stay the same there, so
  // its place and the row's were not measured again; and with the set on again both are back where they were)
  {
    const [W, H] = [568, 320];
    const { ctx, page } = await open(W, H, true);
    const note = async state => { all.push({ size: `${W}x${H} phone`, W, H, state, kind: 'phone', ...(await page.evaluate(measure)) }); };
    const tapTouchControls = async () => {
      const at = await page.evaluate(() => { const e = [...document.querySelectorAll('.preview-note > *')].find(x => /Touch controls/.test(x.innerText || '') && x.getClientRects().length); if (!e) return null; const q = e.getClientRects()[0]; return [q.left + q.width / 2, q.top + q.height / 2]; });
      assert.ok(at, 'the "Touch controls" link shows');
      await page.touchscreen.tap(...at); await page.waitForTimeout(1300);
    };
    // (the hint is not drawn while the picture of the controls shows at the start)
    await page.waitForFunction(() => { const t = document.querySelector('.ns-shell-toast'); return t && !t.hidden && Number(getComputedStyle(t).opacity) > 0.05; }, null, { timeout: 20000 });
    await page.waitForTimeout(600);
    await note('the touch set on');
    await tapTouchControls(); await note('the touch set off');
    await page.keyboard.press('r'); await page.waitForTimeout(1200); await note('the touch set off, the next level');
    await page.keyboard.press('r'); await page.waitForTimeout(1200); await page.keyboard.press('r'); await page.waitForTimeout(1200);
    await tapTouchControls(); await note('the touch set on again');
    await ctx.close();
  }
  // (a window made smaller during play: the foot line's top is measured as laid out and written before the limb
  // buttons are measured against the hint; before, from 1280x720 to 600x400 they were left on the hint, 40 px of it)
  {
    const { ctx, page } = await open(1280, 720);
    await page.keyboard.press('3'); await page.waitForTimeout(900);
    for (const [W, H] of [[600, 400], [800, 600], [500, 400], [1280, 720], [568, 320]]) {
      await page.setViewportSize({ width: W, height: H }); await page.waitForTimeout(1500);
      all.push({ size: `${W}x${H}`, W, H, state: 'after a resize', kind: 'resize', ...(await page.evaluate(measure)) });
    }
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state} (${a.read}): hint ${JSON.stringify(a.hint)}, row ${JSON.stringify(a.row)}, ${a.cards} cards, the foot line in ${a.footRows} row(s); ${a.hits.length ? a.hits.join('; ') : 'nothing on anything'}`);
for (const a of all) {
  assert.ok(a.links >= 5 && a.row, `${a.size}, ${a.state}: the foot line and the limb buttons show`);
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: the hint, the limb buttons, the cards and the foot line lie clear of each other`);
  if (a.kind === 'hint') {
    assert.ok(a.hint, `${a.size}, ${a.state}: the hint shows`);
    // (not the one line across the window: at most half the window and its padding)
    assert.ok(a.hint[2] - a.hint[0] <= a.W / 2 + 4, `${a.size}, ${a.state}: the hint is not a line across the window (${a.hint[2] - a.hint[0]} px of ${a.W})`);
    // (and at the foot, not across the brain: its top in the lower half)
    assert.ok(a.hint[1] > a.H / 2, `${a.size}, ${a.state}: the hint stands in the lower half (${a.hint[1]} of ${a.H})`);
  } else if (a.kind === 'away') assert.equal(a.hint, null, `${a.size}, ${a.state}: the hint is away`);
  else if (a.kind === 'resize') assert.ok(a.hint && a.row[3] <= a.hint[1], `${a.size}, ${a.state}: the limb buttons stand over the hint (${a.row[3]} <= ${a.hint && a.hint[1]})`);
}
assert.equal(all.filter(a => a.kind === 'resize').length, 5);
{
  const ph = all.filter(a => a.kind === 'phone'), by = n => ph.find(a => a.state === n);
  assert.equal(ph.length, 4);
  assert.ok(by('the touch set on').touch > 0 && by('the touch set on again').touch > 0 && by('the touch set off').touch === 0, 'the touch set goes and comes back');
  for (const a of ph.filter(a => a.touch === 0)) {
    assert.ok(a.hint && a.hint[2] - a.hint[0] <= a.W / 2 + 4 && a.hint[1] > a.H / 2, `${a.size}, ${a.state}: the hint stands at the foot, half the window wide (${JSON.stringify(a.hint)})`);
    assert.ok(a.row[3] <= a.hint[1], `${a.size}, ${a.state}: the limb buttons stand over the hint (${a.row[3]} <= ${a.hint[1]})`);
  }
  assert.deepEqual([by('the touch set on again').hint, by('the touch set on again').row], [by('the touch set on').hint, by('the touch set on').row], 'with the touch set on again the hint and the limb buttons are back where they were');
}
// (the full level draws both cards in the windows wider than tall: the states the hint lay on them)
for (const size of ['600x400', '568x320']) assert.ok(all.some(a => a.size === size && a.kind === 'hint' && a.cards === 2), `${size}: both cards show at the full level`);
// (the foot line has two rows in the small windows, one at 800x600: there the row keeps its 34 px over the foot)
for (const a of all.filter(a => a.kind === 'away')) {
  if (a.size === '800x600') { assert.equal(a.footRows, 1); assert.equal(a.H - a.row[3], 34, `800x600, ${a.state}: the row stands 34 px over the foot`); }
  else { assert.ok(a.footRows >= 2, `${a.size}: the foot line takes two rows (${a.footRows})`); assert.ok(a.H - a.row[3] > 34, `${a.size}, ${a.state}: the row stands over the line (${a.H - a.row[3]} px over the foot)`); }
}
assert.deepEqual(errors, []);
console.log('browser-small-wide-windows: ok');

// 17 December 2026 (DESIGN-DECISIONS section 246): on a phone held upright with the touch set, at the full reading
// level, a tap on the colour key's "Sources and rights" opens its list. The open key does not dock: it stands over the
// band, and the look-around hint, placed over the information card, lay on the list's last lines for as long as the
// list was open (390x844: 40 px of the hint on the key; 412x915 and 414x896: 25 px; 360x640: 34 px). On the smallest
// phones (360x640, 375x667) the open key stands at the top, on the status card, whose words showed through the key's
// see-through ground.
// The hint now goes between the two groups of touch buttons while the open key stands in its place, as it does for the
// docked key (portraitHintBetween); where there is no such strip it is not drawn while it would lie on the key
// (portraitHintOnKey); and the key has a solid ground while it lies on the status card (setLegendOver, quiet.css).
// And in the frame the list opened, the key, still measured whole, was placed at the top, on the status card, for that
// one frame (390x844: from 59 to 331 px, then from 250 to 522): it is now placed by its height with the list at its
// cap, and every place it is given on the way is read here (a MutationObserver on its style and its dock).
// And closed again, the key, already short, stood where it had stood open for 14 more frames before it docked: it now
// docks in the pass the list closes in, or three frames later where it drops parts to dock (360x640, 375x667). The
// key's box is read after every frame from the closing tap on.
// At five phone sizes, free play at the full level: closed, open, closed again.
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
  const shown = e => e && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0;
  const drawn = e => shown(e) && Number(getComputedStyle(e).opacity) >= 0.05;
  const meet = (a, b) => [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)];
  const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  const key = document.querySelector('.ns-hud .ns-panel-legend'), hint = document.querySelector('.ns-shell-toast');
  const status = document.querySelector('.ns-hud .ns-panel-info'), card = document.querySelector('.ns-infopanel');
  const buttons = [...document.querySelectorAll('#ns-device-touch:not([hidden]) button, .ns-limbs button')].filter(shown).map(b => [b.innerText.trim(), b]);
  const hits = [];
  // (more than 2 px both ways: boxes that only touch are not on each other)
  const on = (n, e, list) => { for (const [m, b] of list) { if (!shown(b)) continue; const [w, h] = meet(e.getBoundingClientRect(), b.getBoundingClientRect()); if (w > 2 && h > 2) hits.push(`${n} on ${m} ${Math.round(w)}x${Math.round(h)}`); } };
  if (drawn(hint)) on('the hint', hint, [['the status card', status], ['the information card', card], ...buttons]);
  // (the hint and the key: their words, each box less its padding; at 375x667 in the tutorial the two boxes share 4 px of padding)
  if (drawn(hint) && shown(key)) {
    const inner = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { left: r.left + parseFloat(cs.paddingLeft), right: r.right - parseFloat(cs.paddingRight), top: r.top + parseFloat(cs.paddingTop), bottom: r.bottom - parseFloat(cs.paddingBottom) }; };
    const [w, h] = meet(inner(hint), inner(key));
    if (w > 2 && h > 2) hits.push(`the hint's words on the colour key's ${Math.round(w)}x${Math.round(h)}`);
  }
  // (and the key itself keeps off the buttons and the information card, open or closed: section 227)
  if (shown(key)) on('the colour key', key, [['the information card', card], ...buttons]);
  const over = shown(key) && shown(status) ? meet(key.getBoundingClientRect(), status.getBoundingClientRect()) : [0, 0];
  const ground = getComputedStyle(key).backgroundColor, alpha = /^rgba\(/.test(ground) ? Number(ground.replace(/^rgba\(|\)$/g, '').split(',')[3]) : /^rgb\(/.test(ground) ? 1 : NaN;
  return { read: document.querySelector('#ns-app').dataset.nsRead, open: Boolean(key.querySelector('details[open]')), docked: key.getAttribute('data-ns-docked'), key: shown(key) ? box(key) : null,
    hint: drawn(hint) ? box(hint) : null, hintThere: shown(hint), keyOnStatus: over[0] > 2 && over[1] > 2 ? over.map(Math.round) : null, alpha, buttons: buttons.length, hits };
};
try {
  for (const [W, H] of [[390, 844], [412, 915], [414, 896], [360, 640], [375, 667]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(2000);
    const tapAt = async (find, what) => {
      const b = await page.evaluate(find);
      assert.ok(b, `${W}x${H}: ${what} is there`);
      await page.touchscreen.tap(b[0], b[1]);
      await page.waitForTimeout(1500);
    };
    const info = () => { const e = [...document.querySelectorAll('#ns-device-touch button')].find(x => x.innerText.trim() === 'Info'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const sources = () => { const e = document.querySelector('.ns-hud .ns-panel-legend details > summary'); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.left + Math.min(40, r.width / 2), r.top + r.height / 2]; };
    await tapAt(info, 'the Info button');
    all.push({ size: `${W}x${H}`, state: 'closed', ...(await page.evaluate(measure)) });
    // (every place the key is given from the tap on: how much of it lies on the status card, px)
    await page.evaluate(() => {
      const key = document.querySelector('.ns-hud .ns-panel-legend'), status = document.querySelector('.ns-hud .ns-panel-info');
      window.__onStatus = [];
      new MutationObserver(() => { const a = key.getBoundingClientRect(), b = status.getBoundingClientRect(); window.__onStatus.push([Math.round(a.top), Math.round(Math.min(a.right, b.right) - Math.max(a.left, b.left)), Math.round(Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))]); })
        .observe(key, { attributes: true, attributeFilter: ['style', 'data-ns-docked'] });
    });
    await tapAt(sources, '"Sources and rights"');
    all.push({ size: `${W}x${H}`, state: 'open', onTheWay: await page.evaluate(() => window.__onStatus.slice()), ...(await page.evaluate(measure)) });
    // (the key's box after every frame from the closing tap on: read in a task that follows the frame's own work)
    await page.evaluate(() => {
      const key = document.querySelector('.ns-hud .ns-panel-legend'), ch = new MessageChannel();
      window.__closing = []; window.__closingOn = true;
      ch.port1.onmessage = () => { const r = key.getBoundingClientRect(); window.__closing.push([key.querySelector('details').open ? 1 : 0, Math.round(r.top), Math.round(r.bottom)]); };
      const tick = () => { ch.port2.postMessage(0); if (window.__closingOn) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await tapAt(sources, '"Sources and rights"');
    const closing = await page.evaluate(() => { window.__closingOn = false; return window.__closing.slice(); });
    all.push({ size: `${W}x${H}`, state: 'closed again', closing, ...(await page.evaluate(measure)) });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const a of all) console.log(`${a.size} ${a.state} (${a.read}, open ${a.open}, docked ${a.docked}): key ${JSON.stringify(a.key)} hint ${JSON.stringify(a.hint)} key on the status card ${JSON.stringify(a.keyOnStatus)} ground alpha ${a.alpha} hits ${JSON.stringify(a.hits)}`);
const state = (size, s) => all.find(a => a.size === size && a.state === s);
for (const a of all) {
  assert.ok(a.buttons >= 8, `${a.size}: the touch set shows`);
  assert.equal(a.read, 'more', `${a.size}: the full reading level`);
  assert.ok(a.key, `${a.size}, ${a.state}: the colour key shows`);
  assert.equal(a.open, a.state === 'open', `${a.size}, ${a.state}: "Sources and rights" is ${a.state === 'open' ? 'open' : 'closed'}`);
  assert.ok(a.hintThere, `${a.size}, ${a.state}: the hint is in the page`);
  assert.deepEqual(a.hits, [], `${a.size}, ${a.state}: the hint, where it is drawn, lies on no button and no card, and its words on none of the colour key's; the colour key lies on no button and not on the information card`);
  // (the key's own ground is see-through, 0.84; over the status card its words would show through)
  if (a.keyOnStatus) assert.equal(a.alpha, 1, `${a.size}, ${a.state}: the colour key has a solid ground while it lies on the status card`);
  else assert.ok(a.alpha < 1, `${a.size}, ${a.state}: clear of the status card the colour key keeps its see-through ground (${a.alpha})`);
}
// (where the open key ends clear of the status card, no place it was given on the way lay on the card)
for (const size of ['390x844', '412x915', '414x896']) {
  const a = state(size, 'open');
  console.log(`${size}: the opening key's places (top, and its part on the status card): ${JSON.stringify(a.onTheWay)}`);
  assert.equal(a.keyOnStatus, null, `${size}: the open colour key ends clear of the status card`);
  assert.ok(a.onTheWay.length >= 1, `${size}: the opening key's places were read`);
  assert.deepEqual(a.onTheWay.filter(r => r[1] > 2 && r[2] > 2), [], `${size}: on its way the opening key is placed on no part of the status card`);
}
for (const size of ['390x844', '412x915', '414x896', '375x667']) assert.ok(state(size, 'open').hint, `${size}: the hint is drawn while "Sources and rights" is open (it has a place off the key)`);
assert.equal(state('360x640', 'open').hint, null, '360x640: with no place off the open key the hint is not drawn');
for (const size of ['390x844', '412x915', '414x896', '360x640', '375x667']) {
  // (frames from the first one with the list closed in which the key is not yet where it ends; 14 or 15 on update 108)
  const c = state(size, 'closed again').closing, from = c.findIndex(r => r[0] === 0), after = from < 0 ? [] : c.slice(from), end = after[after.length - 1];
  const onTheWay = after.filter(r => r[1] !== end[1] || r[2] !== end[2]).length;
  console.log(`${size}: closed again, ${after.length} frames read, the key not yet at its place in ${onTheWay} of them`);
  assert.ok(after.length >= 20, `${size}: the closing key was read for 20 frames or more (${after.length})`);
  assert.ok(onTheWay <= 6, `${size}: closed again, the key is at its place within 6 frames (${onTheWay})`);
}
for (const size of ['390x844', '412x915', '414x896', '360x640', '375x667']) {
  const a = state(size, 'closed'), b = state(size, 'closed again');
  assert.ok(a.hint && b.hint, `${size}: the hint is drawn while "Sources and rights" is closed`);
  assert.deepEqual(b.hint, a.hint, `${size}: closed again, the hint is back where it was`);
  assert.deepEqual(b.key, a.key, `${size}: closed again, the colour key is back where it was`);
  assert.equal(b.docked, 'band', `${size}: closed again, the colour key is docked`);
}
assert.deepEqual(errors, []);
console.log('browser-open-key-hint: ok');

// 17 December 2026 (DESIGN-DECISIONS section 238): every motor area can be aimed at with the brain as it starts, not
// turned. Section 13 found 4 of the 44 areas the map had then out of reach from above (the tongue and the lowest
// in-between area on each side), and the status card said so on every face area: "More face areas (the tongue) are
// round the side of the brain: drag the brain to turn it." With the eye view and the map of 54 areas that no longer
// held, and the line showed even with the crosshair on the tongue. At 1280x720 and 800x600, from the start view, the
// arrow keys' walk (right to its end, left to its end, right again) reaches every area the game's own gaze test finds a
// look for (inspect regionTargets), and that is all 54; the brain is not turned on the way. On each tongue area at the
// full reading level the cards name the tongue and no longer send the player round the side. No page error.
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
const errors = [], rows = [];
try {
  for (const [W, H] of [[1280, 720], [800, 600]]) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
    await page.waitForTimeout(3000);
    const targets = await page.evaluate(() => (window.__nsQA.inspect({ regionTargets: true }).regionTargets || []).map(t => t.id));
    const orbitBefore = await page.evaluate(() => { const o = window.__nsQA.inspect().state.view.orbit; return o ? [o.yaw, o.pitch] : null; });
    const seen = new Set(); let last = -1;
    const walk = async key => {
      for (let i = 0; i < 80; i++) {
        await page.keyboard.press(key); await page.waitForTimeout(150);
        const s = await page.evaluate(() => window.__nsQA.inspect().areaStep);
        if (!s || s.seq === last) continue;
        last = s.seq;
        if (s.end) return;
        if (s.to) seen.add(s.to);
      }
    };
    await walk('ArrowRight'); await walk('ArrowLeft'); await walk('ArrowRight');
    const orbitAfter = await page.evaluate(() => { const o = window.__nsQA.inspect().state.view.orbit; return o ? [o.yaw, o.pitch] : null; });
    const turned = orbitBefore && orbitAfter ? Math.round(Math.hypot(orbitAfter[0] - orbitBefore[0], orbitAfter[1] - orbitBefore[1]) * 1000) / 1000 : null;
    // each tongue area at the full reading level
    const tongue = [];
    await page.keyboard.press('r'); await page.waitForTimeout(800);
    for (const id of ['rh_tongue', 'lh_tongue']) {
      let on = false;
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
        for (let i = 0; i < 80 && !on; i++) {
          await page.keyboard.press(key); await page.waitForTimeout(150);
          const s = await page.evaluate(() => window.__nsQA.inspect().areaStep);
          if (s && s.end) break;
          if (s && s.to === id) on = true;
        }
        if (on) break;
      }
      await page.waitForTimeout(1200);
      const text = await page.evaluate(() => [...document.querySelectorAll('.ns-hud .ns-panel, .ns-infopanel')].filter(e => e.offsetWidth > 0).map(e => e.innerText).join(' ').replace(/\s+/g, ' '));
      tongue.push({ id, on, names: /Tongue/.test(text), side: /round the side|drag the brain to turn it/i.test(text), read: await page.evaluate(() => document.querySelector('#ns-app').dataset.nsRead) });
    }
    rows.push({ size: `${W}x${H}`, targets, seen: [...seen].sort(), turned, tongue });
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
for (const r of rows) console.log(`${r.size}: ${r.targets.length} areas with a look, the walk reached ${r.seen.length}; the brain's turn moved by ${r.turned}; tongue ${JSON.stringify(r.tongue)}`);
for (const r of rows) {
  assert.equal(r.targets.length, 54, `${r.size}: the game's gaze test finds a look for all 54 areas with the brain as it starts`);
  assert.deepEqual(r.seen, [...r.targets].sort(), `${r.size}: the arrow keys' walk reaches every one of them`);
  assert.ok(r.turned === 0, `${r.size}: the brain is not turned on the way (its turn moved by ${r.turned})`);
  for (const t of r.tongue) {
    assert.ok(t.on && t.read === 'more' && t.names, `${r.size}: the walk reaches ${t.id}, and at the full level the cards name the tongue (${JSON.stringify(t)})`);
    assert.ok(!t.side, `${r.size}: on ${t.id} no line sends the player round the side of the brain (${JSON.stringify(t)})`);
  }
}
assert.deepEqual(errors, []);

// 17 December 2026 (DESIGN-DECISIONS section 241): at the end of the arrow keys' walk, the full card said "No more motor
// areas that way from here. Press Left to go back, or turn the brain to bring more areas into view." With the brain as it
// starts every motor area is in the walk's reach (section 238), so the second half sent the player looking for areas
// that are not hidden. It now shows only once the brain is turned 10 degrees or more (ns-app AREA_END_TURNED_DEG). At
// 1280x720, at the full level: at the end of the walk with the brain as it starts, the words end at "to go back."; after
// a drag on the brain has turned it, at the other end they offer turning it again. No page error.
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
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => { try { localStorage.setItem('neurosurge.guide.v1', JSON.stringify({ v: 2, tutorial: true, done: [], hidden: true })); } catch {} });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__nsQA?.inspect?.().shell.mode === 'playing', null, { timeout: 120000 });
await page.waitForTimeout(2500); await page.keyboard.press('r'); await page.waitForTimeout(800);
let last = -1;
const toEnd = async key => { for (let i = 0; i < 80; i++) { await page.keyboard.press(key); await page.waitForTimeout(150); const s = await page.evaluate(() => window.__nsQA.inspect().areaStep); if (!s || s.seq === last) continue; last = s.seq; if (s.end) break; } await page.waitForTimeout(400); };
const note = () => page.evaluate(() => { const t = document.querySelector('.ns-hud .ns-panel-info')?.innerText.replace(/\s+/g, ' ') || ''; const i = t.indexOf('No more motor areas'); return i >= 0 ? t.slice(i, i + 140) : null; });
const orbit = () => page.evaluate(() => { const o = window.__nsQA.inspect().state.view.orbit; return o ? [Math.round(o.yaw * 10) / 10, Math.round(o.pitch * 10) / 10] : null; });
await toEnd('ArrowRight');
const unturned = { orbit: await orbit(), note: await note() };
console.log('unturned', JSON.stringify(unturned));
// turn the brain: a drag that starts on it (the walk ended on an area, so the crosshair's middle is on the brain)
await page.mouse.move(640, 360); await page.waitForTimeout(150); await page.mouse.down();
for (let i = 1; i <= 14; i++) { await page.mouse.move(640 + 18 * i, 360); await page.waitForTimeout(25); }
await page.mouse.up(); await page.waitForTimeout(800);
console.log('after drag', JSON.stringify(await orbit()));
await toEnd('ArrowLeft');
const turned = { orbit: await orbit(), note: await note() };
console.log('turned', JSON.stringify(turned), 'errors', errs.length);
await browser.close(); server.close();
assert.deepEqual(unturned.orbit, [0, 0], 'the brain as it starts');
assert.ok(unturned.note && /^No more motor areas that way from here\. Press\s+Left to go back\.(?!.*turn the brain)/.test(unturned.note), `the brain as it starts: the walk's end words do not send the player to turn the brain (${JSON.stringify(unturned.note)})`);
assert.ok(turned.orbit && Math.abs(turned.orbit[0]) >= 10, `the drag turned the brain (${JSON.stringify(turned.orbit)})`);
assert.ok(turned.note && /to go back, or turn the brain to bring more areas into view\./.test(turned.note), `the brain turned: the words offer turning it (${JSON.stringify(turned.note)})`);
assert.deepEqual(errs, []);

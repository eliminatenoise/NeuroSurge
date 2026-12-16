// 16 December 2026 (found with random input): seeded random input on the game page at 1600x900 (keys held for a moment,
// pointer moves, clicks, short drags, the Esc page opened and closed, pauses), the game read after every input: it stays
// in play, raises no error and holds finite joint places, look and limb ends. With seed 11 the 43rd input, the 3 key
// choosing the right leg while the look aimed the new limb before its hold was taken, stopped the game with "Cannot set
// properties of null (setting 'world')" (ns-app stepLimbHoldCore: the joint aim's branch wrote to a hold that was not
// there yet), on every run. A click on a link is kept on the page (the run is about the game, not the links).
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests; NS_TEST_ROOT
// for another tree; NS_RANDOM_SEEDS=11,12 and NS_RANDOM_STEPS=80 to choose the runs).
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
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const SEEDS = (process.env.NS_RANDOM_SEEDS || '11').split(',').map(Number);
const STEPS = Number(process.env.NS_RANDOM_STEPS || 80);
const W = 1600, H = 900;
const KEYS = ['w', 'a', 's', 'd', 'Space', 'e', 'r', '1', '2', '3', '4', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'f', 'c', 'Shift'];
const report = { runs: [] };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  for (const seed0 of SEEDS) {
    let seed = seed0;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const context = await browser.newContext({ viewport: { width: W, height: H } });
    await context.addInitScript(() => { document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('a[href]')) e.preventDefault(); }, true); });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    const read = () => page.evaluate(() => {
      const s = window.__nsQA.inspect(), g = s.bodyJointTargets || {}, c = s.controls || {};
      const bad = Object.entries(g).filter(([, v]) => typeof v === 'number' && !Number.isFinite(v)).map(([k]) => k);
      for (const k of ['yaw', 'pitch']) if (typeof c[k] === 'number' && !Number.isFinite(c[k])) bad.push('controls.' + k);
      if (s.limbs && s.limbs.ends) for (const [k, e] of Object.entries(s.limbs.ends)) if (e && Array.isArray(e.end) && !e.end.every(Number.isFinite)) bad.push('end.' + k);
      return { mode: s.shell && s.shell.mode, error: s.error || null, bad };
    });
    const log = [];
    const run = { seed: seed0, steps: 0, errors };
    for (let i = 0; i < STEPS; i++) {
      const r = rnd();
      let what;
      if (r < 0.35) { const k = pick(KEYS), ms = Math.floor(rnd() * 600); what = `key ${k} ${ms} ms`; await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); }
      else if (r < 0.55) { const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H); what = `move ${x},${y}`; await page.mouse.move(x, y, { steps: 3 }); }
      else if (r < 0.7) { const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H); what = `click ${x},${y}`; await page.mouse.click(x, y); }
      else if (r < 0.85) { const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H), dx = Math.floor((rnd() - 0.5) * 300), dy = Math.floor((rnd() - 0.5) * 300); what = `drag ${x},${y} by ${dx},${dy}`; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up(); }
      else if (r < 0.9) { what = 'Esc twice'; await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); }
      else { const ms = Math.floor(rnd() * 800); what = `wait ${ms} ms`; await page.waitForTimeout(ms); }
      log.push(what);
      run.steps = i + 1;
      const st = await read();
      assert.ok(st.mode !== 'error' && !st.error, `seed ${seed0}, input ${i + 1} (${what}): the game stopped: ${st.error} (the inputs before: ${log.slice(-8).join(' | ')})`);
      assert.deepEqual(st.bad, [], `seed ${seed0}, input ${i + 1} (${what}): numbers that are not finite`);
      // (a page left open by Esc, or the start page, is closed again so the run goes on in play)
      if (st.mode === 'paused' || st.mode === 'intro') { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
    }
    assert.deepEqual(errors, [], `seed ${seed0}: no page errors`);
    report.runs.push(run);
    await context.close();
  }
  console.log(JSON.stringify(report, null, 1));
} catch (error) {
  console.log(JSON.stringify(report, null, 1));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

// 2 December 2026 (ns-scene-three LABEL_SEE), in Chromium at 1600x900 with the software drawing, the eye view at the
// start. The area labels sit over the strip, and most of each hip movement's place lay under the "Left leg", "Right leg"
// and "Belly and back" labels (only 29 to 52 of 160 to 299 square px of the six hip swings were uncovered): the player
// could aim at those movements, since the labels let the pointer through, but could not see the coloured patch aimed at.
// Now a label is drawn see-through while the aim rests on a motor area on it or beside it, and comes back when the aim
// leaves. Checked: with the pointer on each hip place that lies under a label (the game's own picker over the label's
// box), the label over it is drawn at an opacity of 0.3 or less, or, when it is the aimed area's own label (the one
// whose outline turns yellow), it keeps that outline at full strength and its name at half strength and only its fill
// is taken away, so the player still sees which label names the aimed area; with the pointer away from the strip every
// label shown is back at full strength.
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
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
const width = 1600, height = 900, away = [width - 40, height - 150];
const errors = [];
const report = { errors, checks: [] };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width, height } });
  // (the look follows the pointer by default now, cursorLook; this check aims with the free pointer and turns the look
  // with a drag, so it turns cursorLook off in the stored settings, as the pause page's switch does)
  await page.addInitScript(() => { try { const k = 'neurosurge.settings.v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), cursorLook: false })); } catch { /* no storage */ } });
  page.setDefaultTimeout(120_000);
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('http://' + host + '/scene/example/preview.html?graphics=software', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing', null, { timeout: 300_000 });
  await page.waitForTimeout(1500);
  for (let i = 0; i < 12 && (await page.evaluate(() => document.querySelector('.ns-prompt-count')?.textContent ?? '')); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); } // (the tutorial, skipped)
  await page.mouse.move(...away); await page.waitForTimeout(1500);
  const shownLabels = () => page.evaluate(() => [...document.querySelectorAll('.ns-region-label')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0).map(e => { const r = e.getBoundingClientRect(); return { group: e.dataset.nsRegionGroup, words: e.textContent.trim(), box: [Math.floor(r.left), Math.floor(r.top), Math.ceil(r.right), Math.ceil(r.bottom)], opacity: Number(getComputedStyle(e).opacity) }; }));
  const labels = await shownLabels();
  report.atStart = labels.map(l => [l.words, l.opacity]);
  assert.ok(labels.every(l => l.opacity > 0.99), 'at the start every label is drawn at full strength');
  const legs = labels.filter(l => /leg|Belly/.test(l.words));
  assert.ok(legs.length >= 3, 'the leg and trunk labels are shown');
  for (const L of legs) {
    const a = await page.evaluate(b => window.__nsQA.inspect({ placesAudit: { box: b, step: 1, spots: true } }).placesAudit, L.box);
    for (const r of (a && a.rows) || []) {
      if (!/_hip\//.test(r.key) || !Array.isArray(r.spot) || r.px < 9) continue; // (a hip place, three by three px or more under the label)
      await page.mouse.move(...r.spot, { steps: 3 });
      await page.waitForTimeout(500);
      const now = await page.evaluate(g => { const e = document.querySelector(`.ns-region-label[data-ns-region-group="${g}"]`), s = window.__nsQA.inspect(), m = s.motion || {};
        const c = e ? getComputedStyle(e) : null, alpha = v => { const m = /rgba?\(([^)]+)\)/.exec(v || ''); if (!m) return null; const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return p.length > 3 ? p[3] : 1; };
        return { shown: Boolean(e && !e.hidden), opacity: c ? Number(c.opacity) : null, own: Boolean(e && e.dataset.hover === 'true'), fill: c ? alpha(c.backgroundColor) : null, edge: c ? c.borderTopColor : null, ink: c ? alpha(c.color) : null, gaze: `${s.state.gaze.regionId}/${s.state.gaze.regionActionId}`, moving: (m.contracting || []).length + (m.returning || []).length }; }, L.group);
      const row = { label: L.words, place: r.key, pxUnder: r.px, spot: r.spot, ...now };
      report.checks.push(row);
      console.log(JSON.stringify(row));
      assert.equal(now.gaze, r.key, `${L.words} / ${r.key}: the aim is on that hip place`);
      if (now.shown && now.own) {
        // the aimed area's own label: the outline stays, the fill goes, the name is at half strength
        assert.ok(now.opacity > 0.99 && now.edge === 'rgb(255, 243, 160)', `${L.words} / ${r.key}: the aimed area's own label keeps its yellow outline at full strength (${now.opacity}, ${now.edge})`);
        assert.ok(now.fill !== null && now.fill <= 0.1, `${L.words} / ${r.key}: its fill is taken away (${now.fill})`);
        assert.ok(now.ink !== null && now.ink >= 0.4 && now.ink <= 0.6, `${L.words} / ${r.key}: its name is at half strength (${now.ink})`);
      } else if (now.shown) assert.ok(now.opacity <= 0.3, `${L.words} / ${r.key}: the label over the aimed place is see-through (${now.opacity})`);
    }
  }
  const seen = report.checks.filter(c => c.shown);
  assert.ok(seen.length >= 4, `see-through checked on ${seen.length} hip places under a shown label`);
  assert.ok(seen.some(c => c.own) && seen.some(c => !c.own), `both kinds met: the aimed area's own label (${seen.filter(c => c.own).length}) and another area's label (${seen.filter(c => !c.own).length})`);
  await page.mouse.move(...away, { steps: 3 });
  await page.waitForTimeout(800);
  const end = await shownLabels();
  report.atEnd = end.map(l => [l.words, l.opacity]);
  assert.ok(end.length >= 4 && end.every(l => l.opacity > 0.99), 'with the aim away every label shown is back at full strength');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.failure = String(error && error.stack ? error.stack.split('\n').slice(0, 3).join('\n') : error);
  console.log(JSON.stringify(report, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  server.close();
}

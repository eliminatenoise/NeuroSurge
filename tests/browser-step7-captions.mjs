// 25 November 2026 (DESIGN-DECISIONS section 211): the tutorial's step "Drag the brain to turn it" (the seventh then), in
// Chromium at the two window sizes where its captions lay on each other. The step showed a caption by each of the
// brain's four arrows: they used the shorter words, none lay on another, and none lay on a ring or mark of the
// tutorial, with no limb, a leg and an arm chosen. (3 December 2026: dbdad5c, "Control and activate limbs directly in
// first-person play", took the brain's arrows and their captions out; the brain is turned by a drag. The step is now
// checked by its own card and marks: its words say to drag the brain, no arrow caption is shown, and the tutorial's marks
// lie inside the window and on no other mark, with no limb, a leg and an arm chosen.)
// Run with Node and Playwright (NS_PLAYWRIGHT_MODULE, NS_CHROMIUM, NS_ANGLE as for the other browser tests).
// NS_SIZES=800x600,1024x768 chooses the windows. NS_STEP7_SCREENSHOTS=<prefix> saves pictures.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = process.env.NS_TEST_ROOT ? resolve(process.env.NS_TEST_ROOT) : fileURLToPath(new URL('../', import.meta.url));
const { createHandler, HOST } = await import(pathToFileURL(resolve(root, 'serve-local.mjs')));
const { chromium } = await import(process.env.NS_PLAYWRIGHT_MODULE || 'playwright');
const { GUIDE } = await import(pathToFileURL(resolve(root, 'scene/src/ns-text.mjs')));
const allowedHosts = new Set();
const server = createServer(createHandler({ root, allowedHosts }));
server.listen(0, HOST);
await once(server, 'listening');
const host = HOST + ':' + server.address().port;
allowedHosts.add(host);
const args = ['--disable-background-networking'];
if (process.env.NS_ANGLE) args.push('--use-angle=' + process.env.NS_ANGLE);
const sizes = (process.env.NS_SIZES || '800x600,1024x768').split(',').map(s => s.split('x').map(Number));
const errors = [];
const report = { errors, sizes: [] };
let browser;

try {
  browser = await chromium.launch({ executablePath: process.env.NS_CHROMIUM || undefined, args });
  report.chromium = browser.version();
  // (the card shows the step's words, a sentence's full stop left off)
  const noStop = w => String(w).trim().replace(/\.$/, '');
  const stepWords = new Set([GUIDE.goals.orbit, GUIDE.short.orbit, GUIDE.tutorialGoals.orbit].map(noStop));
  for (const [width, height] of sizes) {
    const tag = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(45_000);
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto('http://' + host + '/scene/example/preview.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#ns-app')?.dataset.nsPhase === 'playing');
    await page.waitForTimeout(800);
    const step = () => page.evaluate(() => document.querySelector('.ns-prompt-count')?.textContent ?? '');
    // (the eighth step of ten since the look step of section 216; the seventh of nine when this test was written)
    for (let i = 0; i < 10 && (await step()) !== '8/10'; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
    assert.equal(await step(), '8/10', `${tag}: the tutorial is at "Drag the brain to turn it"`);
    assert.equal(await page.evaluate(() => document.querySelector('.ns-scene-overlay')?.getAttribute('data-ns-guide-goal') ?? null), 'orbit', `${tag}: that step is the turn of the brain`);
    await page.mouse.move(width / 2, height - 12); // off the picture's objects: no arrow is pointed at
    const boxes = () => page.evaluate(() => {
      const seen = e => e.getClientRects().length > 0 && !e.hidden && getComputedStyle(e).visibility !== 'hidden';
      const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(v => Math.round(v * 10) / 10); };
      return { captions: [...document.querySelectorAll('.ns-arrow-tip')].filter(seen).map(e => ({ which: e.getAttribute('data-ns-arrow-tip'), words: e.textContent, box: box(e) })),
        marks: [...document.querySelectorAll('.ns-guide-cues .ns-guide-mark')].filter(seen).map(e => ({ which: String(e.className), box: box(e) })),
        words: document.querySelector('.ns-prompt-words')?.textContent ?? '' };
    });
    const over = (a, b) => { const x = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), y = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return x > 0.5 && y > 0.5 ? [Math.round(x), Math.round(y)] : null; };
    const one = { size: tag, cases: [] };
    for (const key of [null, '2', '4']) { // no limb key yet, a leg, an arm: the joint's mark and its words change
      if (key) await page.keyboard.press(key);
      await page.waitForTimeout(1400);
      const { captions, marks, words } = await boxes();
      const name = key ? `limb key ${key}` : 'as the step opens';
      assert.ok(stepWords.has(noStop(words)), `${tag}, ${name}: the card says to drag the brain ("${words}")`);
      assert.deepEqual(captions.map(c => c.words), [], `${tag}, ${name}: no arrow caption is shown`);
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i];
        assert.ok(m.box[0] >= 0 && m.box[1] >= 0 && m.box[2] <= width && m.box[3] <= height, `${tag}, ${name}: the mark ${m.which} is inside the window (${m.box})`);
        for (let j = i + 1; j < marks.length; j++) assert.equal(over(m.box, marks[j].box), null, `${tag}, ${name}: the marks ${m.which} and ${marks[j].which} do not lie on each other`);
      }
      one.cases.push({ name, words, marks: marks.map(m => `${m.which} @ ${m.box.map(Math.round)}`) });
      if (process.env.NS_STEP7_SCREENSHOTS) await page.screenshot({ path: `${process.env.NS_STEP7_SCREENSHOTS}-${tag}-${key || 'start'}.png` });
    }
    report.sizes.push(one);
    await page.close();
  }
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

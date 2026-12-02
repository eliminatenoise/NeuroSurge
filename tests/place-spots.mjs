// 27 November 2026 (section 219, ns-brain VIEW_PLACES): where to look at each movement in a browser check. The places are
// fitted to the view in the game (the area labels drawn over the strip left out), so a check no longer keeps fixed look
// spots: it asks the game's own picker for every pixel of the strip (inspect({ placesAudit: { spots: true } })) and looks
// at the middle of the largest square of each movement's place. Not a test file itself (the browser checks import it).
export async function placeSpots(page, { box = null } = {}) {
  const b = box || await page.evaluate(() => [0, 0, window.innerWidth - 1, Math.round(window.innerHeight * 0.62)]);
  const a = await page.evaluate(b => window.__nsQA.inspect({ placesAudit: { box: b, step: 1, spots: true } }).placesAudit, b);
  if (!a || !Array.isArray(a.rows)) throw new Error(`the place audit did not run: ${JSON.stringify(a && a.error)}`);
  const out = {};
  for (const r of a.rows) if (Array.isArray(r.spot) && r.spot.every(Number.isFinite)) out[r.key] = r.spot;
  return out;
}
// the left-arm dots as drawn now, by movement id: { actionId: [x, y] }
export async function dotSpots(page) {
  const d = await page.evaluate(() => window.__nsQA.inspect({ dots: true }).dots);
  const out = {};
  for (const q of Array.isArray(d) ? d : []) if (q.shown) out[q.actionId] = [q.x, q.y];
  return out;
}

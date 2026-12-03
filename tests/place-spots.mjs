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
// 3 December 2026 (ns-app PILL_PRESS): as placeSpots, but a spot that lies under a shown area label of other areas is
// moved to the largest square of the same movement's place outside those labels, where there is one (searched above,
// below, left and right of each label that covers it). A finger has no hover, so a tap on a label goes to that label's
// own areas (data-ns-regions: a place under its own label is tapped as it is); on a phone since main's latest change
// some places lie under the labels of other areas, and a check that means to tap the place itself taps the part of
// it that is seen, at least marginPx from those labels (the labels move as the list of an area's movements comes and
// goes: read the spots just before the tap). A spot with no such part is kept as it is, or with `drop` left out.
export async function placeSpotsClear(page, { box = null, marginPx = 6, drop = false } = {}) {
  const b = box || await page.evaluate(() => [0, 0, window.innerWidth - 1, Math.round(window.innerHeight * 0.62)]);
  const out = await placeSpots(page, { box: b });
  const labels = await page.evaluate(() => [...document.querySelectorAll('.ns-region-label')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0)
    .map(e => { const r = e.getBoundingClientRect(); return { box: [r.left, r.top, r.right, r.bottom], regions: String(e.dataset.nsRegions || '').split(' ').filter(Boolean) }; }));
  const on = (p, L, m = marginPx) => p[0] >= L.box[0] - m && p[0] <= L.box[2] + m && p[1] >= L.box[1] - m && p[1] <= L.box[3] + m;
  const under = (p, key) => labels.some(L => !L.regions.includes(key.split('/')[0]) && on(p, L));
  const covered = Object.keys(out).filter(k => under(out[k], k));
  if (!covered.length) return out;
  const best = {};
  for (const { box: L } of labels) {
    if (!covered.some(k => on(out[k], { box: L }))) continue;
    const g = marginPx + 1;
    const parts = [[b[0], b[1], b[2], Math.floor(L[1]) - g], [b[0], Math.ceil(L[3]) + g, b[2], b[3]], [b[0], b[1], Math.floor(L[0]) - g, b[3]], [Math.ceil(L[2]) + g, b[1], b[2], b[3]]]
      .filter(q => q[2] - q[0] >= 4 && q[3] - q[1] >= 4);
    for (const q of parts) {
      const a = await page.evaluate(q => window.__nsQA.inspect({ placesAudit: { box: q, step: 1, spots: true } }).placesAudit, q);
      for (const r of a && Array.isArray(a.rows) ? a.rows : []) {
        if (!covered.includes(r.key) || !Array.isArray(r.spot) || !r.spot.every(Number.isFinite) || under(r.spot, r.key)) continue;
        if (!best[r.key] || r.square > best[r.key].square) best[r.key] = { spot: r.spot, square: r.square };
      }
    }
  }
  for (const k of covered) { if (best[k]) out[k] = best[k].spot; else if (drop) delete out[k]; }
  return out;
}

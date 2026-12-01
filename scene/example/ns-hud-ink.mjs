// Keep HUD text and native controls intact, including overlays that pass input to the game.
const surfaces = '.preview-note, #ns-hud, #ns-shell-root, #ns-device-touch, [data-ns-scene-overlay], .ns-guide-cues';
function glyph(node, offset, x, y) {
  const range = document.createRange();
  for (const i of [offset, offset - 1]) {
    if (i < 0 || i >= node.length || !node.data[i].trim()) continue;
    range.setStart(node, i); range.setEnd(node, i + 1);
    const r = range.getBoundingClientRect();
    if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return range;
  }
}
function underPointer(x, y, target) {
  const caret = document.caretPositionFromPoint?.(x, y);
  const legacy = caret ? null : document.caretRangeFromPoint?.(x, y);
  const node = caret?.offsetNode ?? legacy?.startContainer;
  if (node?.nodeType === Node.TEXT_NODE && node.parentElement?.closest(surfaces)) {
    const hit = glyph(node, caret?.offset ?? legacy?.startOffset ?? 0, x, y);
    if (hit) return hit;
  }
  // Native caret hit testing passes through non-intercepting HUD layers. Test only
  // text in their painted rectangles; overlay clicks continue to reach the canvas.
  if (target?.id !== 'ns-canvas') return;
  const range = document.createRange();
  for (const panel of document.querySelectorAll('#ns-hud, [data-ns-scene-overlay], .ns-guide-cues')) {
    const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      range.selectNodeContents(n);
      if (![...range.getClientRects()].some(r => x>=r.left && x<r.right && y>=r.top && y<r.bottom)) continue;
      for (let i=0; i<n.length; i++) {
        const hit = glyph(n,i,x,y);
        if (hit) return hit;
      }
    }
  }
}
const registry = globalThis.CSS?.highlights;
if (registry && typeof Highlight !== 'undefined') {
  let pending = null, raf = 0, release = 0;
  const remove = name => registry.delete('ns-ink-'+name);
  function mark(e, name) {
    if (document.pointerLockElement || !document.getSelection()?.isCollapsed || e.isPrimary === false) return;
    const hit = underPointer(e.clientX, e.clientY, e.target);
    if (hit) registry.set('ns-ink-'+name,new Highlight(hit)); else remove(name);
  }
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    pending = e;
    if (!raf) raf = requestAnimationFrame(() => { raf=0; if (pending) mark(pending,'hover'); });
  }, { passive: true });
  document.addEventListener('pointerdown', e => {
    mark(e,'press'); clearTimeout(release); release=setTimeout(() => remove('press'),480);
  }, { passive:true, capture:true });
  function clear() { pending=null; remove('hover'); remove('press'); }
  document.documentElement.addEventListener('pointerleave', clear);
  document.addEventListener('pointercancel', clear);
  document.addEventListener('pointerlockchange', clear);
  document.addEventListener('selectionchange', () => { if (!document.getSelection()?.isCollapsed) clear(); });
}

/** NeuroSurge (project code, CC0), 12 December 2026: the layer stack of the lightweight packs, made when the packs were
 * built (tools/build-compact-lift.mjs; see ns-body bodyWorldsLayersFromFile), so that a phone does not compute it at
 * every start. This module fetches the file, checks its bytes against the pin below and unpacks it; the game then takes
 * it only for exactly the body it has prepared, and computes the stack as before whenever this gives nothing.
 * Only the packs named by COMPACT_LIFT_FILE.packIndexSha256 have such a file; the standard packs compute as before. */
import { readAll } from './ns-pack-loader.mjs';

/** The file (packs/COMPACT-LIFT.bin, gzipped) and the pack index it was made for; written by tools/build-compact-lift.mjs. */
export const COMPACT_LIFT_FILE = Object.freeze({ file: 'COMPACT-LIFT.bin', bytes: 1499980, sha256: '112916504a5a2cd1aa6f5b013eecf2f45a3278f0c9d2014119e3aaf66c400beb', packIndexSha256: 'd58e7a3e8d4712b3ac23edc187a50278581fad311e593cecaefb8c80a12eaeb8' });
/** No answer for this long, or no further byte for this long, and the file is given up (the stack is then computed). */
export const LIFT_ANSWER_MS = 15000;

const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
const text = err => String(err && err.message ? err.message : err);

/**
 * Start fetching the stack file for the packs whose index has the SHA-256 packIndexSha256. Returns null when there is no
 * file for those packs (nothing is fetched); else a promise that never rejects: { bytes (uncompressed), packIndexSha256 }
 * or { bytes: null, error } (the game then computes the stack). A copy whose bytes do not match the pin is asked for once
 * more, past the browser's cache. The game takes the file only if it is there when the stack is needed (ns-app).
 */
export function startLiftFile({ win = globalThis.window, packIndexSha256, pin = COMPACT_LIFT_FILE, url = null, answerMs = LIFT_ANSWER_MS } = {}) {
  if (!win || !pin || !packIndexSha256 || pin.packIndexSha256 !== packIndexSha256 || !(pin.bytes > 0)) return null;
  try { url = url || new URL(`../../packs/${pin.file}`, import.meta.url).href; } catch { return null; }
  const once = async cache => {
    const ac = typeof win.AbortController === 'function' ? new win.AbortController() : null;
    let timer = null;
    // (the reason first, then the abort: the aborted fetch's own error would otherwise come first and hide it)
    const given = new Promise((resolve, reject) => { timer = win.setTimeout(() => { reject(new Error('no answer')); if (ac) ac.abort(); }, answerMs); });
    given.catch(() => {});
    try {
      // (a low priority: where the browser honours it, the packs, which the game cannot start without, go first)
      const response = await Promise.race([win.fetch(url, { cache, priority: 'low', ...(ac ? { signal: ac.signal } : {}) }), given]);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      win.clearTimeout(timer); timer = null;
      const bytes = await readAll(response, { onBytes: () => {}, stallMs: answerMs, setTimer: (f, ms) => win.setTimeout(f, ms), clearTimer: t => win.clearTimeout(t), abort: () => ac && ac.abort() });
      if (bytes.length !== pin.bytes || hex(await win.crypto.subtle.digest('SHA-256', bytes)) !== pin.sha256) throw new Error('the file does not match its pin');
      return bytes;
    } finally { if (timer !== null) win.clearTimeout(timer); }
  };
  return (async () => {
    try {
      if (typeof win.DecompressionStream !== 'function' || !win.crypto || !win.crypto.subtle) return { bytes: null, error: 'this browser cannot unpack the file' };
      let gz;
      // (nothing for answerMs, or no further byte for answerMs: given up, not asked for again; anything else once more)
      try { gz = await once('default'); } catch (err) { if (/^(?:no answer|no data for)/.test(text(err))) throw err; gz = await once('reload'); }
      const stream = new win.Blob([gz]).stream().pipeThrough(new win.DecompressionStream('gzip'));
      return { bytes: new Uint8Array(await new win.Response(stream).arrayBuffer()), packIndexSha256 };
    } catch (err) { return { bytes: null, error: text(err) }; }
  })();
}

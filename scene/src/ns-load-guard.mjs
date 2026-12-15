/** NeuroSurge load guard (19 November 2026; the fault it answers: the game could hang on its loading page without
 * end).
 *
 * The page's FIRST script, and it imports nothing: whatever else fails to arrive, this one file is enough to say so.
 * It watches the whole load and puts a plain panel on the page, with a "Try again" button, when
 *   - a script of the game cannot be had (the error event of a <script data-ns-needed> element: one missing file among
 *     the launcher's fifty leaves the launcher never run, so nothing inside the launcher can report it);
 *   - a script throws before the launcher has taken over (for example an address the launcher refuses);
 *   - nothing has advanced for LOAD_STALL_MS: no file has arrived, no byte of a pack, no step of the build
 *     (a request that never answers, a worker that never speaks, a promise nobody settles). The panel goes away by
 *     itself if loading then moves again. Long before that, after LOAD_QUIET_MS, the bar's word becomes "Waiting";
 *   - the launcher reports that loading failed (fail()).
 * A browser that runs the page's module but cannot parse the game's program file is told instead that it is too old
 * (programParseFailed; 16 December 2026).
 * The launcher and the page's second small script (early-load.mjs) hand it the loading bar and the bar's own record
 * of the last real news (attach()); until then every file the browser finishes counts as news (resource timing).
 *
 * installLoadGuard() is safe to call again: it returns the guard already on the page (window.__nsGuard).
 * createLoadWatch and showLoadFailure are plain parts, testable in Node.
 */

export const LOAD_STALL_MS = 20000;
/** After this long without news the bar's word says so ("Waiting"), long before the panel: a bar that stands still
 * with "Loading" or "Building" over it reads as stuck. */
export const LOAD_QUIET_MS = 5000;
export const LOAD_WORDS = Object.freeze({
  label: 'Loading',
  waiting: 'Waiting',
  // the bar's word while the failure panel is up: "Building 21 %" under "Loading did not finish." says two things
  stopped: 'Stopped',
  failed: 'Loading did not finish.',
  stalled: 'Loading has stopped.',
  hint: 'Check your connection, then try again.',
  again: 'Try again',
  // 25 November 2026 (section 212): the launcher refused the address (a value it does not know for `edition` or `case`)
  refused: 'This address is not one the game knows.',
  refusedHint: 'The game starts from its usual address.',
  start: 'Start the game'
});
/** The launcher's own refusal of an address (scene/example/eye-view-r558.mjs throws an Error with this message). The
 * guard then shows the 'address' panel: its button loads the page without the address's parameters, since loading the
 * same address again, as "Try again" does, can only be refused again. */
export const ADDRESS_REFUSED = 'Unsupported game edition or test case';

/**
 * 16 December 2026: whether an error is this browser failing to parse the game's program file (pure). The page's module
 * sets window.__nsModuleStarted as its first statement and puts the program file on the page as a script of its own,
 * marked data-ns-program (tools/browser-startup/boot.mjs); the program's own first statement sets
 * window.__nsProgramStarted (tools/browser-startup/build.mjs). A browser that knows the 2021 edition of JavaScript but
 * not the 2022 one (Safari 14, for example) runs the module, which uses neither top-level await nor class fields, but
 * cannot parse the program, which needs top-level await: it runs none of it and reports a SyntaxError on the window. Until now the
 * guard took that for a failed load ("Loading did not finish. Check your connection, then try again."), which a
 * reload cannot mend. So: a SyntaxError (by the error's name, or, where a browser gives no error object, by the
 * message), the module started, the program on the page and its flag missing. A SyntaxError before the program is on
 * the page (a JSON.parse that throws, a script the page did not write) or after it has started is not this.
 */
export function programParseFailed({ error = null, message = '', moduleStarted = false, programInserted = false, programStarted = false } = {}) {
  const syntax = error ? error.name === 'SyntaxError' : /\bSyntaxError\b/.test(String(message || ''));
  return syntax && moduleStarted === true && programInserted === true && programStarted !== true;
}

/**
 * The failure panel: plain words, the reason in small print, and a "Try again" button that loads the page again.
 * kind: 'failed' | 'stalled'. Returns { remove() }. A stalled panel is removed by the caller if loading moves again.
 */
export function showLoadFailure({ host, kind = 'failed', detail = '', win = globalThis.window, doc = globalThis.document, words = LOAD_WORDS, onAgain = null } = {}) {
  try {
    const panel = doc.createElement('div');
    panel.className = 'ns-load-fail';
    panel.dataset.kind = kind;
    panel.setAttribute('role', 'alert');
    const address = kind === 'address';
    const h = doc.createElement('p'); h.className = 'ns-load-fail-title'; h.textContent = address ? words.refused : kind === 'stalled' ? words.stalled : words.failed;
    const hint = doc.createElement('p'); hint.className = 'ns-load-fail-hint'; hint.textContent = address ? words.refusedHint : words.hint;
    const b = doc.createElement('button'); b.type = 'button'; b.className = 'ns-load-fail-again'; b.textContent = address ? words.start : words.again;
    b.addEventListener('click', () => {
      if (typeof onAgain === 'function') onAgain();
      // (the same page without its parameters; any other failure: the same address again)
      else if (address) { try { win.location.assign(win.location.pathname); } catch { /* the visitor can still edit the address */ } }
      else { try { win.location.reload(); } catch { /* the browser's own reload still works */ } }
    });
    panel.append(h, hint, b);
    if (detail) { const d = doc.createElement('p'); d.className = 'ns-load-fail-detail'; d.textContent = String(detail).slice(0, 240); panel.appendChild(d); }
    host.appendChild(panel);
    try { b.focus({ preventScroll: true }); } catch { /* focus is a convenience */ }
    return { remove() { try { panel.remove(); } catch { /* gone */ } } };
  } catch { return { remove() {} }; }
}

/**
 * The watchdog: calls onStall() when lastAdvance() has not moved for stallMs, and onResume() if it then moves again.
 * Returns { stop(), stalled(), news() }. It checks once a second; a check that comes late (the page's thread was busy) measures from the
 * last real news, which a busy step reports the moment it ends, so a long step is not taken for a stall.
 * onQuiet() is called once when lastAdvance() has not moved for quietMs (and again after news and another such wait).
 */
export function createLoadWatch({ lastAdvance, onStall, onResume = null, onQuiet = null, stallMs = LOAD_STALL_MS, quietMs = LOAD_QUIET_MS, win = globalThis.window, now = () => win.performance.now() } = {}) {
  let stalled = false, hushed = false, lastTick = now(), timer = 0;
  const tick = () => {
    const t = now();
    // a tick that comes more than 3 s late means the page itself was busy or asleep: that time does not count
    const late = t - lastTick > 3000;
    lastTick = t;
    const quiet = t - lastAdvance();
    if (!hushed && quiet > quietMs && !late) { hushed = true; if (typeof onQuiet === 'function') { try { onQuiet(Math.round(quiet)); } catch { /* advisory */ } } }
    else if (hushed && quiet < quietMs) hushed = false;
    if (!stalled && quiet > stallMs && !late) { stalled = true; try { onStall(Math.round(quiet)); } catch { /* advisory */ } }
    else if (stalled && quiet < stallMs) { stalled = false; if (typeof onResume === 'function') { try { onResume(); } catch { /* advisory */ } } }
  };
  timer = win.setInterval(tick, 1000);
  return { stop() { try { win.clearInterval(timer); } catch { /* gone */ } }, stalled: () => stalled,
    /** News has just come: lift a stall at once, without waiting for the next check. */
    news() { if (stalled && now() - lastAdvance() < stallMs) { stalled = false; if (typeof onResume === 'function') { try { onResume(); } catch { /* advisory */ } } } } };
}

const fileOf = url => { try { return String(url).split(/[?#]/)[0].split('/').pop() || String(url); } catch { return ''; } };

/**
 * Put the guard on the page (once). Returns { attach({ bar, lastAdvance }), takenOver(), advance(), fail(detail),
 * finish(), state() }; every method is safe to call at any time and never throws.
 *   attach      the loading bar ({ freeze(kind), thaw() }) and/or the function that gives the time of the bar's last
 *               real news; a later call replaces an earlier one
 *   takenOver   the launcher is running: from here it reports its own failures (fail) and a stray script error is no
 *               longer taken for a failed load
 *   advance     something real has happened just now
 *   fail        loading failed: the panel, with the reason in small print
 *   finish      the game is ready, or was stopped on purpose: no panel, no more watching
 */
export function installLoadGuard({ win = globalThis.window, doc = globalThis.document, stallMs = LOAD_STALL_MS, words = LOAD_WORDS } = {}) {
  if (win && win.__nsGuard) return win.__nsGuard;
  const now = () => { try { return win.performance.now(); } catch { return Date.now(); } };
  const st = { panel: null, taken: false, finished: false, stalls: 0, waits: 0, failed: null, tooOld: false };
  let last = now(), source = null, bar = null, panel = null, watch = null, observer = null;
  const barRoots = () => { try { return Array.from(doc.querySelectorAll('.ns-load')); } catch { return []; } };
  const barWords = () => { try { return Array.from(doc.querySelectorAll('.ns-load .ns-load-word')); } catch { return []; } };
  // While the panel is up the bar's word agrees with it. (A frozen bar does not write its own word.)
  const sayStopped = () => { for (const w of barWords()) { try { w.textContent = words.stopped; } catch { /* a word only */ } } };
  const freeze = kind => {
    try { if (bar && typeof bar.freeze === 'function') bar.freeze(kind); } catch { /* a bar only */ }
    for (const r of barRoots()) { try { r.classList.add('ns-load-stopped'); } catch { /* gone */ } }
    sayStopped();
  };
  const thaw = () => {
    for (const r of barRoots()) { try { r.classList.remove('ns-load-stopped'); } catch { /* gone */ } }
    // Loading moves again: the word of the page's first bar comes back here; a bar with a script behind it then
    // writes the word of its own step.
    for (const w of barWords()) { try { if (w.textContent === words.stopped) w.textContent = words.label; } catch { /* a word only */ } }
    try { if (bar && typeof bar.thaw === 'function') bar.thaw(); } catch { /* a bar only */ }
  };
  const show = (kind, detail) => {
    if (panel) { panel.remove(); panel = null; }
    panel = showLoadFailure({ host: doc.body || doc.documentElement, kind, detail, win, doc, words });
    st.panel = kind;
  };
  const hide = () => { if (panel) { panel.remove(); panel = null; } st.panel = null; };
  const quit = () => {
    if (watch) { watch.stop(); watch = null; }
    if (observer) { try { observer.disconnect(); } catch { /* gone */ } observer = null; }
    try { win.removeEventListener('error', onError, true); } catch { /* gone */ }
  };
  const guard = {
    attach({ bar: b = undefined, lastAdvance = undefined } = {}) {
      if (b !== undefined) bar = b;
      if (typeof lastAdvance === 'function') source = lastAdvance;
      if (watch) watch.news();
      if (st.panel && bar) { try { bar.freeze(st.panel); } catch { /* a bar only */ } sayStopped(); }
    },
    takenOver() { st.taken = true; last = now(); if (watch) watch.news(); },
    advance() { last = now(); if (watch) watch.news(); },
    fail(detail = '', kind = 'failed') {
      if (st.finished) return;
      st.failed = String(detail || 'failed'); st.finished = true;
      quit(); freeze('failed'); show(kind === 'address' ? 'address' : 'failed', detail);
    },
    finish() {
      if (st.finished && !st.failed) return;
      st.finished = true; st.failed = null;
      quit(); hide();
      for (const r of barRoots()) { try { r.classList.remove('ns-load-stopped'); } catch { /* gone */ } }
      for (const w of barWords()) { try { if (w.textContent === words.stopped) w.textContent = words.label; } catch { /* a word only */ } }
    },
    state: () => ({ ...st })
  };
  const lastAdvance = () => { let t = last; try { if (source) { const s = Number(source()); if (Number.isFinite(s) && s > t) t = s; } } catch { /* the guard's own clock */ } return t; };
  /** programParseFailed for an error event; if so, the sentence of the page (#ns-old-browser, shown the way the page's
   * classic script shows it: scene/example/old-browser.js) and nothing more from the guard. False where the page has
   * no such sentence: the failure panel then comes as before. */
  function tooOld(ev) {
    let note = null, failed = false;
    try {
      failed = programParseFailed({ error: ev.error || null, message: ev.message, moduleStarted: win.__nsModuleStarted === true,
        programInserted: Boolean(doc.querySelector && doc.querySelector('script[data-ns-program]')), programStarted: win.__nsProgramStarted === true });
      note = failed && doc.getElementById ? doc.getElementById('ns-old-browser') : null;
    } catch { return false; }
    if (!note || !doc.body) return false;
    st.finished = true; st.failed = 'too old'; st.tooOld = true;
    quit();
    try { note.hidden = false; note.removeAttribute('hidden'); doc.body.setAttribute('data-ns-old-browser', ''); } catch { /* the sentence only */ }
    return true;
  }
  function onError(ev) {
    if (st.finished) return;
    const t = ev && ev.target;
    // a <script> of the page that could not be loaded (the event does not bubble: this listener captures)
    if (t && t !== win && typeof t.tagName === 'string' && t.tagName.toUpperCase() === 'SCRIPT') {
      if (t.dataset && t.dataset.nsNeeded !== undefined) guard.fail(`A file of the game did not arrive (${fileOf(t.src)} or one of the files it needs).`);
      return;
    }
    // the game's program file that this browser cannot parse: the page's own sentence for a browser too old for the game
    if (t === win && !st.taken && tooOld(ev)) return;
    // a script that threw while the page's scripts were starting, before the launcher took over
    if (t === win && !st.taken && ev.error) {
      const said = String(ev.error && ev.error.message || ev.message || ev.error);
      guard.fail(said, said === ADDRESS_REFUSED ? 'address' : 'failed');
    }
  }
  try { win.addEventListener('error', onError, true); } catch { /* no events here */ }
  // every file the browser finishes is news (the game's scripts arriving one by one, before any of them runs)
  try {
    if (typeof win.PerformanceObserver === 'function') {
      observer = new win.PerformanceObserver(list => { if (list.getEntries().length) { last = now(); if (watch) watch.news(); } });
      observer.observe({ type: 'resource', buffered: false });
    }
  } catch { observer = null; }
  try {
    watch = createLoadWatch({ lastAdvance, stallMs, win, now,
      // five seconds without news: the bar's word says "Waiting" (the bar writes its own word again at the next news)
      onQuiet: () => { if (st.finished) return; st.waits++; try { for (const w of doc.querySelectorAll('.ns-load .ns-load-word')) w.textContent = words.waiting; } catch { /* a word only */ } },
      onStall: () => { if (st.finished) return; st.stalls++; freeze('stalled'); show('stalled', ''); },
      onResume: () => { if (st.finished) return; hide(); thaw(); } });
  } catch { watch = null; }
  try { win.__nsGuard = guard; } catch { /* a frozen window: the caller still has the guard */ }
  return guard;
}

// On the page itself (preview.html loads this file first): the ordinary start only. The launcher's two test cases
// (?case=...) keep their plain page.
try {
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && window.location) {
    const mode = new URLSearchParams(window.location.search).get('case') || 'boot';
    if (mode !== 'stop-during-body' && mode !== 'missing-face') installLoadGuard();
  }
} catch { /* no page here (a test, a worker) */ }

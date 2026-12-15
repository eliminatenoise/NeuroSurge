// The load guard has no imports. It offers "Try again" when a script
// of the game cannot be had, when a script throws before the launcher runs, when nothing has advanced for 20 s, or
// when the launcher reports a failure; a stall's panel goes away when loading moves again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { installLoadGuard, programParseFailed, LOAD_STALL_MS, LOAD_QUIET_MS, ADDRESS_REFUSED, LOAD_WORDS } from '../scene/src/ns-load-guard.mjs';

function fakePage() {
  let t = 0, tick = null; const listeners = {}; const nodes = [];
  const el = tag => ({ tagName: tag.toUpperCase(), className: '', dataset: {}, children: [], textContent: '', attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; }, append(...c) { this.children.push(...c); }, appendChild(c) { this.children.push(c); c.parent = this; if (this === body) nodes.push(c); return c; },
    addEventListener(type, f) { (this.on = this.on || {})[type] = f; }, focus() {}, remove() { const i = nodes.indexOf(this); if (i >= 0) nodes.splice(i, 1); },
    classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } } });
  const body = el('body'), barRoot = el('div');
  const word = el('span'); word.textContent = 'Loading';
  const doc = { body, documentElement: body, createElement: el, querySelectorAll: sel => (sel === '.ns-load' ? [barRoot] : sel === '.ns-load .ns-load-word' ? [word] : []) };
  const win = { performance: { now: () => t }, setInterval: f => { tick = f; return 1; }, clearInterval: () => { tick = null; }, reloaded: 0,
    addEventListener: (type, f) => { listeners[type] = f; }, removeEventListener: type => { delete listeners[type]; }, location: { reload() { win.reloaded++; } } };
  return { win, doc, barRoot, word, panels: () => nodes.filter(n => n.className === 'ns-load-fail'), at: ms => { t = ms; }, tick: () => tick && tick(), fire: (type, ev) => listeners[type] && listeners[type](ev), watching: () => tick !== null };
}
const words = p => p.children.map(c => c.textContent);

test('the guard can report missing game files without importing any other module', () => {
  const src = fs.readFileSync(new URL('../scene/src/ns-load-guard.mjs', import.meta.url), 'utf8');
  assert.equal(/^\s*import\s/m.test(src) || /\bimport\s*\(/.test(src), false);
});

test('nothing for 20 s: the panel with Try again; it goes when loading moves again', () => {
  const p = fakePage();
  const g = installLoadGuard({ win: p.win, doc: p.doc });
  assert.equal(installLoadGuard({ win: p.win, doc: p.doc }), g, 'installed once');
  for (let s = 1000; s <= LOAD_STALL_MS; s += 1000) { p.at(s); p.tick(); assert.equal(p.word.textContent, s > LOAD_QUIET_MS ? 'Waiting' : 'Loading', `the bar's word after ${s} ms without news`); }
  assert.equal(p.panels().length, 0);
  p.at(LOAD_STALL_MS + 1000); p.tick();
  assert.equal(p.panels().length, 1);
  assert.deepEqual(words(p.panels()[0]).slice(0, 3), ['Loading has stopped.', 'Check your connection, then try again.', 'Try again']);
  assert.ok(p.barRoot.classList.contains('ns-load-stopped'));
  p.panels()[0].children[2].on.click();
  assert.equal(p.win.reloaded, 1, 'Try again loads the page again');
  // news (a byte, a file, a step): the panel goes at once, without waiting for the next check
  p.at(LOAD_STALL_MS + 1500); g.advance();
  assert.equal(p.panels().length, 0);
  assert.equal(p.barRoot.classList.contains('ns-load-stopped'), false);
  assert.equal(g.state().stalls, 1);
});

test('the bar\'s own record of the last news counts, and the bar is frozen and thawed', () => {
  const p = fakePage(); const calls = []; let news = 0;
  const g = installLoadGuard({ win: p.win, doc: p.doc });
  g.attach({ bar: { freeze: k => calls.push('freeze ' + k), thaw: () => calls.push('thaw') }, lastAdvance: () => news });
  for (let s = 1000; s <= 30000; s += 1000) { p.at(s); news = s - 500; p.tick(); } // the bar reports news all along
  assert.equal(p.panels().length, 0);
  for (let s = 31000; s <= 51000; s += 1000) { p.at(s); p.tick(); }               // then nothing
  assert.equal(p.panels().length, 1);
  news = 51200; p.at(52000); p.tick();
  assert.equal(p.panels().length, 0);
  assert.deepEqual(calls, ['freeze stalled', 'thaw']);
});

test('a needed script that cannot be loaded: the panel at once; another script\'s failure is not taken for it', () => {
  const p = fakePage();
  const g = installLoadGuard({ win: p.win, doc: p.doc });
  p.fire('error', { target: { tagName: 'SCRIPT', dataset: {}, src: 'http://x/scene/example/early-load.mjs' } });
  assert.equal(p.panels().length, 0);
  p.fire('error', { target: { tagName: 'SCRIPT', dataset: { nsNeeded: '' }, src: 'http://x/scene/example/eye-view-r558.mjs?v=1' } });
  assert.equal(p.panels().length, 1);
  const w = words(p.panels()[0]);
  assert.equal(w[0], 'Loading did not finish.');
  assert.ok(w[3].includes('eye-view-r558.mjs'));
  assert.equal(p.watching(), false, 'a failed load is no longer watched');
  assert.ok(g.state().failed);
});

test('a script that throws before the launcher has taken over is a failed load; afterwards the launcher reports', () => {
  const a = fakePage(); installLoadGuard({ win: a.win, doc: a.doc });
  a.fire('error', { target: a.win, error: new Error('this address is not supported'), message: 'Uncaught Error' });
  assert.equal(a.panels().length, 1);
  assert.ok(words(a.panels()[0])[3].includes('this address is not supported'));
  const b = fakePage(); const g = installLoadGuard({ win: b.win, doc: b.doc });
  g.takenOver();
  b.fire('error', { target: b.win, error: new Error('a stray error in the running game'), message: 'x' });
  assert.equal(b.panels().length, 0);
  g.fail('HTTP 404 for a file');
  assert.equal(b.panels().length, 1);
  assert.ok(words(b.panels()[0])[3].includes('HTTP 404'));
});

test('an address the launcher refuses: its own panel, and the button loads the page without the parameters (section 212)', () => {
  const p = fakePage(); let went = null;
  p.win.location.pathname = '/scene/example/preview.html';
  p.win.location.assign = to => { went = to; };
  installLoadGuard({ win: p.win, doc: p.doc });
  p.fire('error', { target: p.win, error: new Error(ADDRESS_REFUSED), message: 'Uncaught Error' });
  assert.equal(p.panels().length, 1);
  const panel = p.panels()[0], w = words(panel);
  assert.equal(panel.dataset.kind, 'address');
  assert.deepEqual(w.slice(0, 3), [LOAD_WORDS.refused, LOAD_WORDS.refusedHint, LOAD_WORDS.start]);
  assert.doesNotMatch(w.slice(0, 3).join(' '), /connection|again/i, 'the same address again can only be refused again');
  panel.children[2].on.click();
  assert.equal(went, '/scene/example/preview.html');
  assert.equal(p.win.reloaded, 0);
  // the launcher throws exactly this, and no longer refuses a parameter it does not know
  const launcher = fs.readFileSync(new URL('../scene/example/eye-view-r558.mjs', import.meta.url), 'utf8');
  assert.match(launcher, /throw new Error\(ADDRESS_REFUSED\)/);
  // a parameter the game does not know (fbclid, utm_source) is left alone; the scene's test switches are still refused
  const rule = /const TEST_SWITCH = (\/.+\/i);/.exec(launcher);
  assert.ok(rule, 'the launcher names the parameters it still refuses');
  const refusedName = new RegExp(rule[1].slice(1, -2), 'i');
  for (const k of ['fbclid', 'utm_source', 'utm_medium', 'gclid', 'ref', 'igshid', 'mc_cid', 'x', 'quality', 'nsukey', 'qaz', 'ns']) assert.equal(refusedName.test(k), false, k);
  for (const k of ['qa', 'QA', 'nsQuality', 'nsBrainK', 'NSBRAINK']) assert.equal(refusedName.test(k), true, k);
  // (section 217) exactly the names the scene reads from the address
  const scene = fs.readFileSync(new URL('../scene/src/ns-scene-three.mjs', import.meta.url), 'utf8');
  const read = [...scene.matchAll(/urlParams\.get\('([A-Za-z]+)'\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(read)].sort(), ['nsBrainK', 'nsQuality', 'qa']);
  for (const k of read) assert.equal(refusedName.test(k), true, `the launcher refuses ${k}`);
  assert.doesNotMatch(launcher, /k !== 'case' && k !== 'edition'/);
});

test('the edition an address asks for: capitals and spaces do not matter, "full" and nothing are the Full game (sections 212, 217)', async () => {
  const { editionOf, isLiteEdition, editionPacks } = await import('../scene/example/edition.mjs');
  const of = q => editionOf(new URLSearchParams(q));
  for (const q of ['edition=lite', 'edition=Lite', 'edition=LITE', 'Edition=lite', 'EDITION=Lite', 'edition=lite%20', 'edition=%20lite', 'utm_source=x&edition=lite']) assert.equal(of(q), 'lite', q);
  for (const q of ['', 'edition=', 'edition=full', 'edition=Full', 'fbclid=abc', 'nsukey=1']) assert.equal(of(q), 'full', q || '(none)');
  for (const q of ['edition=mini', 'edition=lite2', 'edition=1']) assert.equal(of(q), 'unknown', q);
  assert.equal(isLiteEdition(new URLSearchParams('Edition=LITE')), true);
  assert.deepEqual(editionPacks(new URLSearchParams('edition=full')), {});
  assert.ok(editionPacks(new URLSearchParams('edition=Lite')).indexUrl.endsWith('PACK-INDEX.json'));
});

test('when the game is ready the guard is gone: no panel, no watching, nothing later', () => {
  const p = fakePage();
  const g = installLoadGuard({ win: p.win, doc: p.doc });
  for (let s = 1000; s <= LOAD_STALL_MS + 2000; s += 1000) { p.at(s); p.tick(); }
  assert.equal(p.panels().length, 1);
  g.finish();
  assert.equal(p.panels().length, 0);
  assert.equal(p.watching(), false);
  p.fire('error', { target: { tagName: 'SCRIPT', dataset: { nsNeeded: '' }, src: 'x.mjs' } });
  g.fail('late');
  assert.equal(p.panels().length, 0);
});

// While the failure panel is up, the bar under it must not go on saying "Building 21 %".
test('the bar\'s word says Stopped while the panel is up, and its own word again when loading moves on', () => {
  const p = fakePage();
  const g = installLoadGuard({ win: p.win, doc: p.doc });
  p.word.textContent = 'Building';
  for (let s = 1000; s <= LOAD_STALL_MS + 1000; s += 1000) { p.at(s); p.tick(); }
  assert.equal(p.panels().length, 1);
  assert.equal(p.word.textContent, LOAD_WORDS.stopped);
  assert.equal(LOAD_WORDS.stopped, 'Stopped');
  p.at(LOAD_STALL_MS + 1500); g.advance();
  assert.equal(p.panels().length, 0);
  assert.equal(p.word.textContent, LOAD_WORDS.label, 'the page\'s first bar gets its word back');
  // a bar with a script behind it: frozen with the panel, and its own thaw writes the word of its step
  const q = fakePage(); const calls = [];
  const h = installLoadGuard({ win: q.win, doc: q.doc });
  h.attach({ bar: { freeze: k => calls.push('freeze ' + k), thaw: () => { calls.push('thaw'); q.word.textContent = 'Building'; } } });
  for (let s = 1000; s <= LOAD_STALL_MS + 1000; s += 1000) { q.at(s); q.tick(); }
  assert.equal(q.word.textContent, 'Stopped');
  q.at(LOAD_STALL_MS + 1500); h.advance();
  assert.equal(q.word.textContent, 'Building');
  assert.deepEqual(calls, ['freeze stalled', 'thaw']);
  // a failed load: the word stays Stopped, also for a bar that arrives after the panel
  const r = fakePage();
  const k = installLoadGuard({ win: r.win, doc: r.doc });
  r.word.textContent = 'Building';
  k.takenOver(); k.fail('HTTP 404 for a file');
  assert.equal(r.word.textContent, 'Stopped');
  r.word.textContent = 'Building';
  k.attach({ bar: { freeze() {}, thaw() {} } });
  assert.equal(r.word.textContent, 'Stopped');
});

test('the real bar keeps the word it is given while frozen and writes its own again after', async () => {
  const src = fs.readFileSync(new URL('../scene/src/ns-load-progress.mjs', import.meta.url), 'utf8');
  // (the guard relies on both: a frozen bar does not render, and thaw renders at once)
  assert.match(src, /function render\(\) \{\s*if \(!root \|\| st\.removed \|\| st\.failed\) return;/);
  assert.match(src, /thaw\(\) \{ st\.failed = null;[^\n]*touch\(\); \}/);
});

test('the small print of the failure panel names the first cause in plain words', async () => {
  const { loadFailureDetail, appErrorLine } = await import('../scene/src/ns-text.mjs');
  const pelvis = 'ns:app_args: configured viewGraph requires completed source-qualified pelvis anchor';
  const face = 'ns:app_args: configured viewGraph requires the complete validated54-record face packet';
  // a request of the launcher that failed comes first, word for word
  assert.equal(loadFailureDetail({ fetchError: 'HTTP 404 for http://x/inputs/FULLBODY-MESH-MANIFEST.json', packErrors: ['fullbody: HTTP 503'], error: pelvis }),
    'HTTP 404 for http://x/inputs/FULLBODY-MESH-MANIFEST.json');
  // an anatomy pack that did not arrive: the file, not the program's later symptom
  assert.equal(loadFailureDetail({ packErrors: ['worker: no word for 12 s; the packs are read on the page', 'fullbody: HTTP 503'], error: pelvis }),
    'A file of the game did not arrive (fullbody: HTTP 503).');
  // no file known: the plain sentence, without a second "reload" beside the panel's own hint and button
  assert.equal(loadFailureDetail({ error: pelvis }), 'The body anatomy could not finish loading.');
  assert.equal(loadFailureDetail({ packErrors: [], error: face }), 'The face anatomy could not finish loading.');
  for (const said of [pelvis, face]) {
    const line = loadFailureDetail({ packErrors: ['worker: a note'], error: said });
    assert.doesNotMatch(line, /ns:|viewGraph|pelvis anchor|packet|Reload/);
    assert.ok(appErrorLine(said).startsWith(line.slice(0, -1)));
  }
  // any other report is kept as it is (it is the reason, and a report can quote it); a pack's trouble is not blamed for it
  assert.equal(loadFailureDetail({ packErrors: ['head: HTTP 503'], error: 'WebGL is not available' }), 'WebGL is not available');
  assert.equal(loadFailureDetail({ packErrors: ['head: HTTP 503'] }), 'A file of the game did not arrive (head: HTTP 503).');
  assert.equal(loadFailureDetail({}), '');
  assert.equal(loadFailureDetail(), '');
  // the launcher asks here, and the panel does not print the reason in a code typeface
  const launcher = fs.readFileSync(new URL('../scene/example/eye-view-r558.mjs', import.meta.url), 'utf8');
  assert.match(launcher, /guard\.fail\(loadFailureDetail\(\{ fetchError: firstFetchError, packErrors, error \}\)\)/);
  const css = fs.readFileSync(new URL('../scene/example/assembly.css', import.meta.url), 'utf8');
  const rule = /\.ns-load-fail-detail \{([^}]*)\}/.exec(css)[1];
  assert.doesNotMatch(rule, /monospace|Menlo|Consolas/);
});

// 16 December 2026: a browser that runs the page's module but cannot parse the game's program file (it knows the 2021
// edition of JavaScript, not the 2022 one) is told the page's sentence for a browser too old for the game, not "Loading
// did not finish. Check your connection, then try again.", which a reload cannot mend.
const syntaxError = () => { const e = new Error('Unexpected identifier'); e.name = 'SyntaxError'; return e; };
test('a SyntaxError is the program failing to parse only with the module started, the program on the page and its flag missing', () => {
  const all = { error: syntaxError(), moduleStarted: true, programInserted: true, programStarted: false };
  assert.equal(programParseFailed(all), true);
  assert.equal(programParseFailed({ ...all, error: null, message: 'SyntaxError: Unexpected identifier' }), true, 'no error object: the message');
  assert.equal(programParseFailed({ ...all, error: new TypeError('x is not a function') }), false, 'another error');
  assert.equal(programParseFailed({ ...all, error: null, message: 'Script error.' }), false);
  assert.equal(programParseFailed({ ...all, programStarted: true }), false, 'the program has started: its own error');
  assert.equal(programParseFailed({ ...all, programInserted: false }), false, 'before the program is on the page (a JSON.parse that throws)');
  assert.equal(programParseFailed({ ...all, moduleStarted: false }), false, 'the module itself did not start: the classic script tells it');
  assert.equal(programParseFailed(), false);
});

test('the program cannot be parsed: the page\'s sentence, no panel, and the guard stops watching', () => {
  const p = fakePage();
  const note = { hidden: true, attrs: new Set(['hidden']), removeAttribute(k) { this.attrs.delete(k); } };
  p.doc.getElementById = id => (id === 'ns-old-browser' ? note : null);
  p.doc.querySelector = () => null; // (no program on the page yet)
  installLoadGuard({ win: p.win, doc: p.doc });
  p.win.__nsModuleStarted = true;
  // a SyntaxError before the program is on the page is a failed load, as before
  p.fire('error', { target: p.win, error: syntaxError(), message: 'SyntaxError: Unexpected token' });
  assert.equal(p.panels().length, 1);
  assert.equal(note.hidden, true);

  const q = fakePage();
  q.doc.getElementById = p.doc.getElementById;
  q.doc.querySelector = sel => (sel === 'script[data-ns-program]' ? {} : null);
  const h = installLoadGuard({ win: q.win, doc: q.doc });
  q.win.__nsModuleStarted = true;
  q.fire('error', { target: q.win, error: syntaxError(), message: 'SyntaxError: Unexpected identifier' });
  assert.equal(q.panels().length, 0, 'no failure panel');
  assert.equal(note.hidden, false);
  assert.equal(note.attrs.has('hidden'), false);
  assert.equal(q.doc.body.attrs['data-ns-old-browser'], '', 'the page shows the sentence and nothing else');
  assert.equal(h.state().tooOld, true);
  assert.equal(q.watching(), false, 'no stall panel later');
  for (let s = 1000; s <= LOAD_STALL_MS + 5000; s += 1000) { q.at(s); q.tick(); }
  h.fail('late');
  assert.equal(q.panels().length, 0);
});

test('the program on the page and started, or a page without the sentence: the failure panel as before', () => {
  for (const c of [{ started: true, sentence: true }, { started: false, sentence: false }]) {
    const p = fakePage();
    p.doc.getElementById = id => (id === 'ns-old-browser' && c.sentence ? { hidden: true, removeAttribute() {} } : null);
    p.doc.querySelector = sel => (sel === 'script[data-ns-program]' ? {} : null);
    const g = installLoadGuard({ win: p.win, doc: p.doc });
    p.win.__nsModuleStarted = true;
    p.win.__nsProgramStarted = c.started;
    p.fire('error', { target: p.win, error: syntaxError(), message: 'SyntaxError: Unexpected identifier' });
    assert.equal(p.panels().length, 1, JSON.stringify(c));
    assert.equal(g.state().tooOld, false);
  }
});

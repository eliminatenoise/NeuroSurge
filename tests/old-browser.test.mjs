// The page's classic script (scene/example/old-browser.js): a plain sentence for a browser too old to parse the game's
// modules, and never for one that is merely slow. Run here with a fake page and a clock under the test's control; the
// browser test tests/browser-old-browser.mjs runs it in Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../scene/example/old-browser.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../scene/example/preview.html', import.meta.url), 'utf8');
const OLD_BROWSER = 'This browser is too old for the game. Update it, or open the page in a current browser.';

function page() {
  let now = 1000;
  const timers = [];
  const listeners = { window: {}, document: {} };
  const on = where => (type, fn) => { (listeners[where][type] ||= []).push(fn); };
  const note = { hidden: true, attributes: new Set(['hidden']), removeAttribute(name) { this.attributes.delete(name); } };
  const body = { attributes: new Map(), setAttribute(name, value) { this.attributes.set(name, value); } };
  const window = { addEventListener: on('window'), setTimeout: (fn, ms) => timers.push({ at: now + ms, fn }) };
  const document = { body, addEventListener: on('document'), getElementById: id => (id === 'ns-old-browser' ? note : null) };
  class FakeDate { getTime() { return now; } }
  vm.runInNewContext(source, { window, document, Date: FakeDate });
  const advance = ms => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > end) break;
      const t = timers.shift();
      now = t.at;
      t.fn();
    }
    now = end;
  };
  const fire = (where, type, event = {}) => { for (const fn of listeners[where][type] || []) fn(event); };
  return { window, note, body, advance, fire, shown: () => note.hidden === false && body.attributes.has('data-ns-old-browser') };
}

test('a module that cannot be parsed: the sentence after a few seconds', () => {
  const p = page();
  p.fire('window', 'error', { target: p.window, message: 'SyntaxError: Unexpected reserved word' });
  p.fire('document', 'DOMContentLoaded');
  p.advance(2000);
  assert.equal(p.shown(), false, 'not at once');
  p.advance(1500);
  assert.equal(p.shown(), true);
  assert.equal(p.note.attributes.has('hidden'), false);
});

test('a browser that runs no modules at all: the page parsed, the flag never came', () => {
  const p = page();
  p.advance(100);
  p.fire('document', 'DOMContentLoaded');
  p.advance(3500);
  assert.equal(p.shown(), true);
});

test('a browser that is merely slow, or a module that takes long to arrive, never sees it', () => {
  const p = page();
  p.advance(60000); // no error and the page not yet parsed: the module may still come
  assert.equal(p.shown(), false);
  p.window.__nsModuleStarted = true;
  p.fire('document', 'DOMContentLoaded');
  p.advance(60000);
  assert.equal(p.shown(), false);
});

test('a module that started is never taken for a failure, whatever fails later', () => {
  const p = page();
  p.window.__nsModuleStarted = true;
  p.fire('window', 'error', { target: p.window, message: 'TypeError' });
  p.fire('document', 'DOMContentLoaded');
  p.advance(10000);
  assert.equal(p.shown(), false);
});

test('an error alone, while the page is still arriving, never brings it: the page must have been parsed', () => {
  // (a script the page did not write may raise one; the module that comes later then starts the game)
  const p = page();
  p.fire('window', 'error', { target: p.window, message: 'Error: from a script the page did not write' });
  p.fire('window', 'error', { target: { tagName: 'SCRIPT' } });
  p.fire('window', 'error', { target: { tagName: 'IMG' } });
  p.advance(30000);
  assert.equal(p.shown(), false);
  p.window.__nsModuleStarted = true;
  p.fire('document', 'DOMContentLoaded');
  p.advance(30000);
  assert.equal(p.shown(), false);
});

test('the script is written in the oldest JavaScript, comes first, and the page holds the sentence', () => {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const newer of [/=>/, /\b(?:let|const|class)\s/, /`/, /\?\.|\?\?/, /\.\.\./]) assert.doesNotMatch(code, newer);
  assert.doesNotThrow(() => new vm.Script(source));
  const classic = html.indexOf('<script data-ns-classic="./old-browser.js">'), module = html.indexOf('<script type="module"');
  assert.ok(classic > 0 && classic < module, 'the classic script comes before the module');
  assert.ok(html.indexOf('<meta http-equiv="Content-Security-Policy"') < classic, 'the page policy applies to it');
  assert.ok(html.includes('<p id="ns-old-browser" role="alert" hidden>' + OLD_BROWSER + '</p>'));
  assert.match(html, /body\[data-ns-old-browser\] > :not\(#ns-old-browser\)\{display:none!important\}/);
});

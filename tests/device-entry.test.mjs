import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const preview = new URL('../scene/example/preview.html', import.meta.url);
const html = readFileSync(preview, 'utf8');
const entryTags = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)];
const startupMarker = 'neurosurge.classic-start.v1';
const guard = '../src/ns-load-guard.mjs';
const earlyLoader = './early-load.mjs';
const launcher = './eye-view-r558.mjs';
let moduleNumber = 0;

class Element extends EventTarget {
  dataset = {};
  children = [];
  hidden = false;
  focused = false;

  append(child) { this.children.push(child); }
  focus() { this.focused = true; }
}

// Execute the shipped entry module with browser events under the test's control.
// Module requests are recorded at append time. DOM load/error events are delivered explicitly.
async function openPage(options, inspect) {
  const address = new URL('https://game.example/scene/example/preview.html' + (options.query || ''));
  const window = new EventTarget();
  const nodes = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match => [match[1], new Element()]));
  const styles = [...html.matchAll(/<link\b[^>]*\bdata-ns-style="([^"]+)"[^>]*>/gi)].map(match => {
    const link = new Element();
    link.dataset.nsStyle = match[1];
    return link;
  });
  const body = new Element();
  const storage = options.storage || new Map();
  const navigations = [];
  const location = {
    href: address.href,
    assign(url) { navigations.push(String(url)); }
  };
  const observers = [];
  class Observer {
    constructor(callback) { this.callback = callback; }
    observe() { observers.push(this.callback); }
  }
  const globals = {
    window, location,
    navigator: {userAgent: options.agent || 'Desktop', maxTouchPoints: options.touches || 0, deviceMemory: 8},
    matchMedia: () => ({matches: false}), innerWidth: 1024, innerHeight: 768, MutationObserver: Observer,
    history: {state: null, replaceState(state, title, url) { location.href = String(url); }},
    document: {
      body,
      documentElement: {dataset: options.liteDownload ? {neurosurgeDownload: 'lite'} : {}},
      getElementById: id => nodes.get(id) || null,
      createElement: () => new Element(),
      querySelectorAll: selector => selector === 'link[data-ns-style]' ? styles : []
    },
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key)
    }
  };
  const descriptors = new Map();
  try {
    for (const [key, value] of Object.entries(globals)) {
      descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
      Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
    }
    assert.equal(entryTags.length, 1, 'only the routing module can start directly from the page');
    assert.match(entryTags[0][0], /\btype="module"/);
    const entry = new URL(entryTags[0][1], preview);
    // Older supported Node versions treat .js without a package type as CommonJS.
    // Import the browser module as ESM and resolve its static imports from the same file URL.
    const source = readFileSync(entry, 'utf8').replace(/(\bfrom\s*)(['"])(\.\.?\/[^'"]+)\2/g,
      (match, from, quote, specifier) => from + JSON.stringify(new URL(specifier, entry).href));
    await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#' + (++moduleNumber));
    await inspect({window, nodes, body, storage, styles, location, navigations, observers});
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

function assertStarted(page, profile, backend) {
  assert.equal(page.window.__nsGraphicsProfile, profile);
  assert.equal(page.window.__nsDrawingBackend, backend);
  assert.deepEqual(page.body.children.map(script => script.src), [guard, earlyLoader]);
  assert.ok(page.body.children.every(script => script.type === 'module'));
  assert.ok(page.styles.every(link => link.rel === 'stylesheet' && link.href === link.dataset.nsStyle));
  assert.ok(page.storage.has(startupMarker));
  assert.deepEqual(page.navigations, []);
}

for (const event of ['load', 'error']) {
  test('shared startup requests the guard first and marks the launcher as required after early-loader ' + event, async () => {
    await openPage({}, page => {
      assertStarted(page, 'standard', 'auto');
      const early = page.body.children[1];
      early.dispatchEvent(new Event(event));
      assert.deepEqual(page.body.children.map(script => script.src), [guard, earlyLoader, launcher]);
      assert.equal(page.body.children[2].type, 'module');
      assert.equal(page.body.children[2].dataset.nsNeeded, '');
      early.dispatchEvent(new Event(event));
      assert.equal(page.body.children.length, 3);
    });
  });
}

test('a recent interrupted start waits for a choice before loading the game', async () => {
  const storage = new Map();
  await openPage({storage}, page => assertStarted(page, 'standard', 'auto'));
  await openPage({storage}, page => {
    assert.equal(page.body.dataset.nsRecovery, 'true');
    assert.equal(page.nodes.get('ns-start-options').hidden, false);
    assert.match(page.nodes.get('ns-start-message').textContent, /previous game start did not finish/i);
    assert.equal(page.nodes.get('ns-start-compact').focused, true);
    assert.deepEqual(page.body.children, []);
    assert.ok(page.styles.length > 0, 'the recovery page defers game styles');
    assert.doesNotMatch(html, /<link\b[^>]*\brel="(?:stylesheet|modulepreload)"/i);
    assert.ok(page.styles.every(link => !link.href));
    page.nodes.get('ns-start-software').onclick();
    assertStarted(page, 'compact', 'canvas');
    assert.equal(page.nodes.get('ns-start-options').hidden, true);
    page.nodes.get('ns-app').dataset.nsPhase = 'playing';
    for (const observe of page.observers) observe();
    assert.ok(storage.has(startupMarker), 'the first playing phase alone does not confirm stability');
    page.window.dispatchEvent(new Event('neurosurge-stable-play'));
    assert.equal(storage.has(startupMarker), false);
  });
  await openPage({storage}, page => assertStarted(page, 'standard', 'auto'));
  storage.set(startupMarker, JSON.stringify({at: Date.now() - 86400001, profile: 'compact'}));
  await openPage({storage}, page => assertStarted(page, 'standard', 'auto'));
});

test('iPhone and desktop-mode iPad start the same game with compact assets and software drawing', async () => {
  for (const agent of ['Mozilla/5.0 (iPhone)', 'Mozilla/5.0 (Macintosh)']) {
    await openPage({agent, touches: 5, query:'?edition=full'}, page => {
      assertStarted(page, 'compact', 'canvas');
      assert.equal(new URL(page.nodes.get('ns-software-link').href).searchParams.get('graphics'), 'compact');
    });
  }
});

test('explicit graphics choices preserve the requested backend and edition in the shared game', async () => {
  for (const [graphics, profile, backend] of [
    ['detail', 'standard', 'auto'], ['compact', 'compact', 'auto'], ['software', 'compact', 'canvas']
  ]) {
    await openPage({agent:'iPhone', touches:5, query:'?edition=full&graphics='+graphics}, page => {
      assertStarted(page, profile, backend);
      const visible = new URL(page.location.href);
      assert.equal(visible.pathname, '/scene/example/preview.html');
      assert.equal(visible.searchParams.get('edition'), 'full');
      assert.equal(visible.searchParams.has('graphics'), false);
    });
  }
  const storage = new Map([[startupMarker, JSON.stringify({at: Date.now(), profile: 'software'})]]);
  await openPage({liteDownload:true, storage}, page => {
    page.nodes.get('ns-start-detailed').onclick();
    assert.deepEqual(page.body.children, []);
    assert.equal(page.storage.has(startupMarker), false);
    assert.deepEqual(page.navigations, ['https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=full&graphics=detail']);
  });
});

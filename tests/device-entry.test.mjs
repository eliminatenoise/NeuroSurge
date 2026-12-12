import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const preview = new URL('../scene/example/preview.html', import.meta.url);
const html = readFileSync(preview, 'utf8');
const entryTags = [...html.matchAll(/<script\b[^>]*\bdata-game-router="([^"]+)"[^>]*>/gi)];
const startupMarker = 'neurosurge.classic-start.v1';
const graphicsChoice = 'neurosurge.graphics.v1';
let moduleNumber = 0;

class Element extends EventTarget {
  dataset = {};
  children = [];
  hidden = false;
  focused = false;

  append(child) { this.children.push(child); }
  insertBefore(child, before) {
    const at = this.children.indexOf(child);
    if (at >= 0) this.children.splice(at, 1);
    const where = this.children.indexOf(before);
    this.children.splice(where < 0 ? this.children.length : where, 0, child);
  }
  focus() { this.focused = true; }
}

// Execute the shipped entry module with browser events under the test's control.
// The separate startup tests and browser checks execute the packaged downloader and real game.
async function openPage(options, inspect) {
  const address = new URL('https://game.example/scene/example/preview.html' + (options.query || ''));
  const window = new EventTarget();
  const nodes = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match => [match[1], new Element()]));
  // The start page's buttons, in the page's order, are the children of its box.
  for (const match of html.match(/<section id="ns-start-options"[\s\S]*?<\/section>/)[0].matchAll(/<button type="button" id="([^"]+)"/g)) {
    nodes.get('ns-start-options').children.push(nodes.get(match[1]));
  }
  const styles = [...html.matchAll(/<link\b[^>]*\bdata-ns-style="([^"]+)"[^>]*>/gi)].map(match => {
    const link = new Element();
    link.dataset.nsStyle = match[1];
    return link;
  });
  const body = new Element();
  const starts = [];
  const storage = options.storage || new Map();
  const navigations = [];
  const location = {
    href: address.href,
    assign(url) { navigations.push(String(url)); }
  };
  // A reload by the page itself, and its requests past the cache, are recorded and handed to the test with the page.
  location.reload = () => { navigations.push('reload'); };
  const fetches = [];
  const inspectPage = inspect;
  inspect = page => inspectPage({...page, fetches});
  const observers = [];
  class Observer {
    constructor(callback) { this.callback = callback; }
    observe() { observers.push(this.callback); }
  }
  const globals = {
    window, location,
    fetch: async (url, init) => { fetches.push([String(url), init?.cache]); return {ok: true}; },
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
  // A browser that refuses every access to the session storage.
  if (options.noStorage) {
    globals.sessionStorage = {
      getItem() { throw new Error('SecurityError'); },
      setItem() { throw new Error('SecurityError'); },
      removeItem() { throw new Error('SecurityError'); }
    };
  }
  // A clock under the test's control, when the test brings one.
  if (options.clock) Object.assign(globals, {setTimeout: options.clock.setTimeout, clearTimeout: options.clock.clearTimeout});
  // How the browser says the page was reached: 'navigate' (a link or a typed address), 'reload' or 'back_forward'.
  if (options.navigation) globals.performance = {getEntriesByType: kind => kind === 'navigation' ? [{type: options.navigation}] : []};
  // Where the keyboard focus is, when a test asks for it: the element focused last, else the page's body.
  if (options.trackFocus) {
    let active = body;
    for (const node of [...nodes.values(), body]) {
      const focus = node.focus.bind(node);
      node.focus = () => { focus(); active = node; };
      node.blur = () => { node.focused = false; if (active === node) active = body; };
    }
    Object.defineProperty(globals.document, 'activeElement', {get: () => active, configurable: true});
  }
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
    const {installGraphicsRoute} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#' + (++moduleNumber));
    installGraphicsRoute(async () => {
      starts.push(window.__nsGraphicsProfile);
      if (starts.length === 1 && options.firstFailure) throw options.firstFailure;
    });
    await Promise.resolve();
    await inspect({window, nodes, body, storage, styles, location, navigations, observers, starts});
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
  assert.deepEqual(page.starts, [profile]);
  assert.ok(page.styles.every(link => link.rel === 'stylesheet' && link.href === link.dataset.nsStyle));
  assert.ok(page.storage.has(startupMarker));
  assert.deepEqual(page.navigations, []);
}

test('download failure offers a fresh attempt in place with the selected renderer', async () => {
  const firstFailure = Object.assign(new Error('HTTP 503'), {retryable:true});
  await openPage({firstFailure}, async page => {
    const retry = page.nodes.get('ns-retry-download');
    assert.equal(retry.hidden, false);
    assert.equal(retry.focused, true);
    assert.equal(page.nodes.get('ns-start-message').textContent, 'HTTP 503');
    await retry.onclick();
    assert.equal(page.nodes.get('ns-start-options').hidden, true);
    assert.deepEqual(page.starts, ['standard', 'standard']);
    assert.deepEqual(page.navigations, []);
  });
});

test('a recent interrupted start waits for a choice before loading the game', async () => {
  const storage = new Map();
  await openPage({storage}, page => assertStarted(page, 'standard', 'auto'));
  await openPage({storage}, page => {
    assert.equal(page.body.dataset.nsRecovery, 'true');
    assert.equal(page.nodes.get('ns-start-options').hidden, false);
    assert.match(page.nodes.get('ns-start-message').textContent, /previous game start did not finish/i);
    assert.equal(page.nodes.get('ns-start-compact').focused, true);
    assert.deepEqual(page.body.children, []);
    assert.deepEqual(page.starts, []);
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
    assert.deepEqual(page.starts, []);
    assert.equal(page.storage.has(startupMarker), false);
    assert.deepEqual(page.navigations, ['https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=full&graphics=detail']);
  });
});

// The graphics choice leaves the visible address when the game starts, so a reload has to find it elsewhere.
test('a reload keeps the graphics the player chose, and a fresh visit starts from the device again', async () => {
  for (const [graphics, profile, backend] of [['software', 'compact', 'canvas'], ['compact', 'compact', 'auto'], ['detail', 'standard', 'auto']]) {
    const storage = new Map();
    let cleaned;
    await openPage({storage, query: '?graphics=' + graphics, navigation: 'navigate'}, page => {
      assertStarted(page, profile, backend);
      cleaned = new URL(page.location.href).search;
      assert.equal(cleaned, '');
      page.window.dispatchEvent(new Event('neurosurge-stable-play'));
    });
    for (const navigation of ['reload', 'back_forward', 'reload']) {
      await openPage({storage, query: cleaned, navigation}, page => {
        assertStarted(page, profile, backend);
        assert.equal(new URL(page.location.href).search, '', 'the address stays clean');
        page.window.dispatchEvent(new Event('neurosurge-stable-play'));
      });
    }
    // A "Play" link from the game menu in the same tab is a new visit: the device's own default, and the older
    // choice is forgotten so that a later reload does not bring it back.
    await openPage({storage, query: cleaned, navigation: 'navigate'}, page => {
      assertStarted(page, 'standard', 'auto');
      assert.equal(storage.has(graphicsChoice), false);
      page.window.dispatchEvent(new Event('neurosurge-stable-play'));
    });
    await openPage({storage, query: cleaned, navigation: 'reload'}, page => assertStarted(page, 'standard', 'auto'));
  }
});

test('a choice made with a button on the start page is kept over a reload, and graphics= in the address wins over it', async () => {
  const storage = new Map([[startupMarker, JSON.stringify({at: Date.now(), profile: 'standard'})]]);
  await openPage({storage, navigation: 'navigate'}, page => {
    page.nodes.get('ns-start-software').onclick();
    assertStarted(page, 'compact', 'canvas');
    page.window.dispatchEvent(new Event('neurosurge-stable-play'));
  });
  await openPage({storage, query: '?edition=full', navigation: 'reload'}, page => {
    assertStarted(page, 'compact', 'canvas');
    page.window.dispatchEvent(new Event('neurosurge-stable-play'));
  });
  await openPage({storage, query: '?edition=full&graphics=detail', navigation: 'reload'}, page => {
    assertStarted(page, 'standard', 'auto');
    assert.equal(storage.get(graphicsChoice), 'standard');
  });
  // A stored value this page does not know, or detailed graphics in the Lite download, is not used.
  for (const [options, stored] of [[{}, 'ultra'], [{liteDownload: true}, 'standard']]) {
    await openPage({...options, storage: new Map([[graphicsChoice, stored]]), navigation: 'reload'},
      page => assertStarted(page, options.liteDownload ? 'compact' : 'standard', 'auto'));
  }
});

// "Try again" and "Start the game" on the loading page, and the browser's reload, all leave the page in the ordinary way.
test('leaving the page on purpose is not a failed start: the next load starts the game with the same graphics', async () => {
  const storage = new Map();
  await openPage({storage, query: '?graphics=software', navigation: 'navigate'}, page => {
    assertStarted(page, 'compact', 'canvas');
    page.window.dispatchEvent(new Event('pagehide'));
    assert.equal(storage.has(startupMarker), false, 'the start mark goes when the page is left');
  });
  await openPage({storage, navigation: 'reload'}, page => {
    assertStarted(page, 'compact', 'canvas');
    assert.equal(page.nodes.get('ns-start-options').hidden, true);
    assert.equal(page.body.dataset.nsRecovery, undefined);
  });
});

test('after a start that really failed, the choice page names the setting it used and keeps the focus off heavier ones', async () => {
  for (const [profile, words, focused] of [
    ['software', 'It used software drawing.', 'ns-start-software'],
    ['compact', 'It used lightweight WebGL.', 'ns-start-compact'],
    ['standard', 'It used detailed graphics.', 'ns-start-compact']
  ]) {
    // No "pagehide" was seen (a crash, or the system closed the tab): the mark of the unfinished start is still there.
    const storage = new Map([[startupMarker, JSON.stringify({at: Date.now(), profile})], [graphicsChoice, profile]]);
    await openPage({storage, navigation: 'reload'}, page => {
      assert.deepEqual(page.starts, []);
      assert.equal(page.nodes.get('ns-start-message').textContent,
        'The previous game start did not finish. ' + words + ' Choose a setting to try again.');
      for (const id of ['ns-start-software', 'ns-start-compact', 'ns-start-detailed']) {
        assert.equal(page.nodes.get(id).focused, id === focused, id);
      }
      assert.equal(page.nodes.get('ns-start-detail').hidden, true);
    });
  }
});

test('a failed download shows plain words and the technical reason in small print', async () => {
  const firstFailure = Object.assign(new Error('Loading did not finish. Check your connection, then try again.'), {retryable: true, detail: 'HTTP 503'});
  await openPage({firstFailure, query: '?graphics=software'}, async page => {
    assert.equal(page.nodes.get('ns-start-message').textContent, 'Loading did not finish. Check your connection, then try again.');
    assert.doesNotMatch(page.nodes.get('ns-start-message').textContent, /HTTP|\d{3}/);
    const small = page.nodes.get('ns-start-detail');
    assert.equal(small.textContent, 'HTTP 503');
    assert.equal(small.hidden, false);
    assert.equal(page.nodes.get('ns-retry-download').focused, true);
    assert.equal(page.nodes.get('ns-start-software').focused, true, 'behind "Try again" the focus waited on the graphics in use');
    assert.equal(page.nodes.get('ns-start-compact').focused, false);
    await page.nodes.get('ns-retry-download').onclick();
    assert.deepEqual(page.starts, ['compact', 'compact']);
    assert.equal(page.window.__nsDrawingBackend, 'canvas');
  });
  await openPage({firstFailure: new Error('Loading did not finish.')}, page => {
    assert.equal(page.nodes.get('ns-start-detail').hidden, true);
    assert.equal(page.nodes.get('ns-start-detail').textContent, '');
  });
  assert.match(html, /<p id="ns-start-detail" hidden><\/p>/);
});

// The game's style sheets are not in yet when this page shows, so its buttons need colours of their own.
test('the start page styles its buttons itself: no browser-default grey on the dark box', () => {
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const rule = style.match(/#ns-start-options button\{([^}]*)\}/)[1];
  for (const property of ['color:', 'background:', 'border:', 'min-height:44px']) assert.ok(rule.includes(property), property);
  assert.match(style, /#ns-start-options button:focus-visible\{[^}]*outline:/);
  assert.match(style, /#ns-start-options #ns-retry-download\{[^}]*background:#fff/);
});

// A page kept by the browser from before a new version was published names a program file that is gone.
const outdatedNote = 'neurosurge.outdated-page.v1';
const missing = () => Object.assign(new Error('Loading did not finish. Reload the page to try again.'), {retryable: false, detail: 'HTTP 404', status: 404});
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const chooser = html.match(/<section id="ns-start-options"[\s\S]*?<\/section>/)[0];
const shownButtons = page => [...chooser.matchAll(/<button type="button" id="(ns-[^"]+)"/g)].map(m => m[1]).filter(id => page.nodes.get(id).hidden === false);

test('a program file that answers 404 reloads the page once from the network, and a second 404 says to reload it', async () => {
  const storage = new Map();
  await openPage({storage, firstFailure: missing(), query: '?graphics=software'}, async page => {
    await settle();
    assert.deepEqual(page.fetches, [[page.location.href, 'reload']], 'the page itself is asked for again past the cache');
    assert.deepEqual(page.navigations, ['reload']);
    assert.ok(storage.has(outdatedNote));
    assert.equal(storage.has(startupMarker), false, 'a reload of an outdated page is not a failed start');
    assert.equal(page.nodes.get('ns-start-options').hidden, true);
  });
  await openPage({storage, firstFailure: missing(), navigation: 'reload'}, async page => {
    await settle();
    assert.deepEqual(page.navigations, [], 'no second reload by itself');
    assert.deepEqual(page.fetches, []);
    assert.equal(page.nodes.get('ns-start-options').hidden, false);
    assert.equal(page.body.dataset.nsRecovery, 'true');
    assert.equal(page.nodes.get('ns-start-message').textContent, 'This page is out of date. Reload it.');
    assert.equal(page.nodes.get('ns-start-detail').textContent, 'HTTP 404');
    assert.deepEqual(shownButtons(page), ['ns-reload-page']);
    assert.equal(page.nodes.get('ns-reload-page').focused, true);
    page.nodes.get('ns-reload-page').onclick();
    await settle();
    assert.deepEqual(page.navigations, ['reload']);
    assert.equal(page.fetches.length, 1);
    // The chooser shown later for another reason offers its usual buttons again.
    page.nodes.get('ns-compact-recovery').dispatchEvent(Object.assign(new Event('click'), {preventDefault() {}}));
  });
  // The page that then arrives starts normally and forgets the note.
  await openPage({storage, navigation: 'reload'}, async page => {
    await settle();
    assert.equal(storage.has(outdatedNote), false);
    assert.deepEqual(page.navigations, []);
  });
});

test('without sessionStorage a 404 never reloads by itself: it says to reload at once', async () => {
  await openPage({noStorage: true, firstFailure: missing()}, async page => {
    await settle();
    assert.deepEqual(page.navigations, []);
    assert.deepEqual(page.fetches, []);
    assert.equal(page.nodes.get('ns-start-message').textContent, 'This page is out of date. Reload it.');
    assert.deepEqual(shownButtons(page), ['ns-reload-page']);
  });
});

test('a reload never reloads again by itself, even when the storage was emptied in between', async () => {
  // (a browser that keeps no session storage from one load to the next would otherwise reload for ever)
  await openPage({storage: new Map(), firstFailure: missing(), navigation: 'reload'}, async page => {
    await settle();
    assert.deepEqual(page.navigations, [], 'no reload by itself');
    assert.deepEqual(page.fetches, []);
    assert.equal(page.nodes.get('ns-start-message').textContent, 'This page is out of date. Reload it.');
    assert.deepEqual(shownButtons(page), ['ns-reload-page']);
  });
});

test('other failures keep their buttons, and the reload button stays hidden', async () => {
  const firstFailure = Object.assign(new Error('Loading did not finish. Check your connection, then try again.'), {retryable: true, detail: 'HTTP 503', status: 503});
  await openPage({firstFailure}, async page => {
    await settle();
    assert.deepEqual(page.navigations, []);
    assert.deepEqual(shownButtons(page), ['ns-retry-download', 'ns-start-compact', 'ns-start-software', 'ns-start-detailed']);
  });
  assert.match(html, /<button type="button" id="ns-reload-page" hidden>Reload<\/button>/);
  assert.match(html, /#ns-start-options #ns-reload-page\{[^}]*background:#fff/);
});

// A phone or tablet whose last start did not finish: the system most likely closed the page to free memory.
const PHONE_INTERRUPTED = 'The last start did not finish, perhaps because this device ran short of memory. Software drawing uses less memory than WebGL.';
test('on a handheld an interrupted start offers software drawing first and says that it uses less memory', async () => {
  for (const [agent, touches, profile] of [['Mozilla/5.0 (iPhone)', 5, 'software'], ['Mozilla/5.0 (Linux; Android 13) Mobile', 5, 'compact'], ['Mozilla/5.0 (Macintosh)', 5, 'standard']]) {
    const storage = new Map([[startupMarker, JSON.stringify({at: Date.now(), profile})]]);
    await openPage({agent, touches, storage, navigation: 'reload'}, page => {
      assert.deepEqual(page.starts, []);
      assert.equal(page.body.dataset.nsRecovery, 'true');
      assert.equal(page.nodes.get('ns-start-message').textContent, PHONE_INTERRUPTED);
      const order = page.nodes.get('ns-start-options').children.map(b => [...page.nodes].find(([, n]) => n === b)[0]).filter(id => id.startsWith('ns-start-'));
      assert.deepEqual(order, ['ns-start-software', 'ns-start-compact', 'ns-start-detailed'], agent);
      for (const id of order) assert.equal(page.nodes.get(id).focused, id === 'ns-start-software', id);
      // Every choice a phone had is still there and does what it did.
      page.nodes.get('ns-start-software').onclick();
      assertStarted(page, 'compact', 'canvas');
    });
  }
  // The detailed graphics stay a choice on a phone.
  const storage = new Map([[startupMarker, JSON.stringify({at: Date.now(), profile: 'compact'})]]);
  await openPage({agent: 'Mozilla/5.0 (iPhone)', touches: 5, storage}, page => {
    page.nodes.get('ns-start-detailed').onclick();
    assertStarted(page, 'standard', 'auto');
  });
});

// A phone or tablet whose WebGL context is lost during play.
function fakeClock() {
  let now = 0, next = 1;
  const timers = new Map();
  return {
    setTimeout: (fn, ms) => { timers.set(next, {at: now + ms, fn}); return next++; },
    clearTimeout: id => { timers.delete(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    }
  };
}
const LOST_WORDS = 'WebGL stopped working on this device.';
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; Pixel 6a) Mobile';
test('on a handheld a WebGL context lost for a few seconds is told in one sentence with a one-tap software start', async () => {
  const clock = fakeClock();
  await openPage({agent: ANDROID, touches: 5, clock}, page => {
    assertStarted(page, 'compact', 'auto');
    const canvas = page.nodes.get('ns-canvas'), recovery = page.nodes.get('ns-compact-recovery');
    recovery.hidden = true; // as the page has it (the attribute is not read by this fake page)
    canvas.dispatchEvent(new Event('webglcontextlost'));
    assert.equal(recovery.hidden, false, 'the small link comes at once, as on every device');
    clock.advance(3900);
    assert.equal(page.nodes.get('ns-start-options').hidden, true, 'no box yet');
    clock.advance(200);
    assert.equal(page.nodes.get('ns-start-options').hidden, false);
    assert.equal(page.body.dataset.nsRecovery, undefined, 'the game stays on screen behind the box');
    assert.equal(page.nodes.get('ns-start-message').textContent, LOST_WORDS);
    assert.deepEqual(shownButtons(page).filter(id => id !== 'ns-retry-download'), ['ns-start-software', 'ns-keep-playing']);
    assert.equal(recovery.hidden, false, 'the link to the graphics choice stays');
    // One tap starts again with software drawing.
    page.nodes.get('ns-start-software').onclick();
    assert.equal(page.navigations.length, 1);
    assert.equal(new URL(page.navigations[0]).searchParams.get('graphics'), 'software');
    assert.equal(page.storage.has(startupMarker), false);
  });
  await openPage({agent: ANDROID, touches: 5, clock}, page => {
    const canvas = page.nodes.get('ns-canvas');
    canvas.dispatchEvent(new Event('webglcontextlost'));
    clock.advance(5000);
    page.nodes.get('ns-keep-playing').onclick();
    assert.equal(page.nodes.get('ns-start-options').hidden, true, 'Keep playing closes the box');
    assert.equal(page.nodes.get('ns-keep-playing').hidden, true);
    // The link still opens the whole choice, with every button.
    page.nodes.get('ns-compact-recovery').dispatchEvent(Object.assign(new Event('click'), {preventDefault() {}}));
    assert.equal(page.nodes.get('ns-start-message').textContent, 'Choose the graphics for your next game start.');
    assert.deepEqual(shownButtons(page).filter(id => id !== 'ns-retry-download'), ['ns-start-compact', 'ns-start-software', 'ns-start-detailed']);
  });
});

test('on a handheld a context back within the few seconds shows no box; a context back later takes the box away', async () => {
  const clock = fakeClock();
  await openPage({agent: ANDROID, touches: 5, clock}, page => {
    const canvas = page.nodes.get('ns-canvas'), recovery = page.nodes.get('ns-compact-recovery');
    recovery.hidden = true;
    canvas.dispatchEvent(new Event('webglcontextlost'));
    clock.advance(2000);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    clock.advance(10000);
    assert.equal(page.nodes.get('ns-start-options').hidden, true);
    assert.equal(recovery.hidden, false, 'the small link, as on every device');
    canvas.dispatchEvent(new Event('webglcontextlost'));
    clock.advance(4100);
    assert.equal(page.nodes.get('ns-start-message').textContent, LOST_WORDS);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    assert.equal(page.nodes.get('ns-start-options').hidden, true, 'WebGL is back: the sentence would no longer be true');
  });
});

test('on a handheld the lost-context box leaves the keyboard focus where it was, so a game key cannot start anew', async () => {
  const clock = fakeClock();
  // The game had the focus: it keeps it.
  await openPage({agent: ANDROID, touches: 5, clock, trackFocus: true}, page => {
    const canvas = page.nodes.get('ns-canvas');
    canvas.focus();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    clock.advance(4100);
    assert.equal(page.nodes.get('ns-start-message').textContent, LOST_WORDS);
    assert.equal(page.nodes.get('ns-start-options').hidden, false);
    assert.equal(document.activeElement, canvas);
  });
  // Nothing had the focus: no button of the box takes it.
  await openPage({agent: ANDROID, touches: 5, clock, trackFocus: true}, page => {
    page.nodes.get('ns-canvas').dispatchEvent(new Event('webglcontextlost'));
    clock.advance(4100);
    assert.equal(page.nodes.get('ns-start-options').hidden, false);
    assert.equal(document.activeElement, page.body);
  });
});

test('on a desktop a lost context shows the small link at once, as before, and no box', async () => {
  const clock = fakeClock();
  await openPage({clock}, page => {
    const recovery = page.nodes.get('ns-compact-recovery');
    recovery.hidden = true;
    page.nodes.get('ns-canvas').dispatchEvent(new Event('webglcontextlost'));
    assert.equal(recovery.hidden, false);
    clock.advance(10000);
    assert.equal(page.nodes.get('ns-start-options').hidden, true);
  });
  assert.match(html, /<button type="button" id="ns-keep-playing" hidden>Keep playing<\/button>/);
});

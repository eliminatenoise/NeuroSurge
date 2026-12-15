import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {readProgram} from './read-program.mjs';

const code = "globalThis.loaded = true;\n";
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const program = {bytes: Buffer.byteLength(code), sha256: hash(code)};
function fixture(replies) {
  const requests = [], waits = [], progress = [];
  const read = () => readProgram('https://game.example/play.mjs', program, (n, total) => progress.push([n, total]), {
    async fetchFile(url, options) {
      requests.push(options.cache);
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      assert.ok(reply, 'No extra request');
      return reply;
    },
    wait: async ms => waits.push(ms),
    now: () => Date.UTC(2026, 0, 1)
  });
  return {read, requests, waits, progress};
}

test('a verified file is returned in one request', async () => {
  const f = fixture([new Response(code)]);
  assert.equal(await f.read(), code);
  assert.deepEqual(f.requests, ['default']);
  assert.deepEqual(f.progress.at(-1), [program.bytes, program.bytes]);
});

for (const first of [502, 503, 504, 'truncated', 'connection']) {
  test('one fresh request after ' + first, async () => {
    const error = typeof first === 'number' ? new Response(null, {status: first})
      : first === 'truncated' ? new Response(code.slice(0,-1)) : new TypeError('Connection lost');
    const f = fixture([error, new Response(code)]);
    assert.equal(await f.read(), code);
    assert.deepEqual(f.requests, ['default', 'reload']);
    assert.deepEqual(f.waits, [250]);
  });
}

test('after two service errors the page can offer another attempt', async () => {
  const unavailable = () => new Response(null, {status: 503, headers: {'Retry-After':'1'}});
  const f = fixture([unavailable(), unavailable()]);
  await assert.rejects(f.read, error => error.retryable === true);
  assert.equal(f.requests.length, 2);
  assert.deepEqual(f.waits, [1000]);
});

test('a refused download says what to do in plain words and keeps the status for the small print', async () => {
  const busy = () => new Response(null, {status: 503});
  await assert.rejects(fixture([busy(), busy()]).read, error => {
    assert.equal(error.message, 'Loading did not finish. Check your connection, then try again.');
    assert.equal(error.detail, 'HTTP 503');
    return true;
  });
  // No "try again" in the words when the page will not offer that button.
  await assert.rejects(fixture([new Response(null, {status: 404})]).read, error => {
    assert.equal(error.retryable, false);
    assert.equal(error.message, 'Loading did not finish. Reload the page to try again.');
    assert.equal(error.detail, 'HTTP 404');
    // the launcher reloads a page whose program file is gone (a page kept from before a new version) by this status
    assert.equal(error.status, 404);
    return true;
  });
});

for (const [status, wait] of [[404,null],[429,'1'],[503,'120'],[503,'invalid'],[503,'Thu, 01 Jan 2026 00:00:12 GMT']]) {
  test('no automatic request on HTTP ' + status + ' with Retry-After ' + wait, async () => {
    const f = fixture([new Response(null, {status, headers:wait ? {'Retry-After':wait} : undefined})]);
    await assert.rejects(f.read, error => error.retryable === false);
    assert.equal(f.requests.length, 1);
    assert.deepEqual(f.waits, []);
  });
}
for (const invalid of ['A'.repeat(program.bytes), code + 'x']) {
  test('inconsistent bytes stop the download, length ' + invalid.length, async () => {
    const f = fixture([new Response(invalid)]);
    await assert.rejects(f.read, error => error.retryable === false);
    assert.equal(f.requests.length, 1);
  });
}

test('the committed game agrees with its authored modules and both script hashes', () => {
  const root = new URL('../../', import.meta.url);
  const page = new URL('scene/example/', root);
  const manifest = JSON.parse(readFileSync(new URL('sources.json', import.meta.url)));
  const html = readFileSync(new URL('preview.html', page), 'utf8');
  const match = html.match(/<script type="module" data-game-router="([^"]+)">([\s\S]*?)<\/script>/);
  assert.equal(match[1], manifest.router);
  assert.equal(hash(match[2]), manifest.inlineSha256);
  for (const [name, expected] of Object.entries(manifest.sources)) {
    assert.equal(hash(readFileSync(new URL(name, root))), expected, name + ' needs a rebuild');
  }
  const core = readFileSync(new URL(manifest.core, page));
  assert.equal(core.length, manifest.bytes);
  assert.equal(hash(core), manifest.coreSha256);
  assert.equal(manifest.core, './play-' + hash(core) + '.mjs');
  assert.ok(core.toString('utf8').startsWith('window.__nsProgramStarted=true;'), 'the program\'s first statement sets the flag the load guard reads');
  const worker = readFileSync(new URL(manifest.meshReader, page));
  assert.equal(manifest.meshReader, './mesh-reader-' + hash(worker) + '.mjs');
  // The classic script that comes first (a sentence for a browser too old for the modules) is its source file, inlined.
  const classic = html.match(/<script data-ns-classic="([^"]+)">([\s\S]*?)<\/script>/);
  assert.equal(classic[2], readFileSync(new URL(classic[1], page), 'utf8'));
  assert.equal(manifest.sources['scene/example/' + classic[1].slice(2)], hash(classic[2]), 'its source file is pinned');
  assert.ok(html.indexOf(classic[0]) < html.indexOf(match[0]), 'the classic script comes before the module');
  assert.ok(match[2].startsWith('window.__nsModuleStarted=true;'), 'the module\'s first statement sets the flag the classic script reads');
  const expected = [match[2], core].map(s => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'");
  expected.push("'sha256-" + createHash('sha256').update(classic[2]).digest('base64') + "'"); // (the classic script's, third)
  const scriptPolicy = html.match(/\bscript-src ([^;"]+)/)[1];
  assert.deepEqual(scriptPolicy.trim().split(/\s+/), ["'self'", ...expected]);
});

test('a worker script that fails before its first message hands the verified anatomy packs to the page', async () => {
  const {startPackLoader} = await import('../../scene/src/ns-pack-loader.mjs');
  const root = new URL('../../', import.meta.url);
  let closed = 0, handled = false;
  class MissingWorker {
    postMessage() {
      queueMicrotask(() => this.onerror({message:'File unavailable',preventDefault() { handled = true; }}));
    }
    terminate() { closed++; }
  }
  const win = {
    location:{href:'http://localhost/scene/example/preview.html'}, Worker:MissingWorker,
    crypto:globalThis.crypto, DecompressionStream, Response, Blob, AbortController, setTimeout, clearTimeout,
    async fetch(url) {
      const path = new URL(url).pathname;
      assert.ok(path.startsWith('/packs/'));
      return new Response(readFileSync(new URL(path.slice(1), root)));
    }
  };
  const index = JSON.parse(readFileSync(new URL('packs/PACK-INDEX.json', root)));
  const key = index.packs.find(pack => pack.name === 'arm-brain').keys[0];
  const loader = startPackLoader({win, moduleUrl:'http://localhost/scene/src/ns-pack-loader.mjs'});
  try {
    assert.equal(loader.state().mode,'worker');
    const mesh = await loader.get(key, rec => ({fromConsumer:rec.key}));
    assert.equal(mesh.fromConsumer,key);
    assert.equal(loader.state().mode,'page');
    assert.equal(closed,1);
    assert.equal(handled,true);
  } finally {
    loader.stop();
  }
});

for (const earlyFails of [false, true]) {
  test('one launcher survives a retry when the early loading display ' + (earlyFails ? 'fails' : 'starts'), async () => {
    const state = {calls:[], installed:[], starts:null};
    const previous = new Map();
    const globals = {__startupTest:state, __NEUROSURGE_PROGRAM__:{file:'./game.mjs'},
      window:{}, document:{baseURI:'https://game.example/scene/example/preview.html',
        createElement:()=>({dataset:{}}),body:{append:script=>state.installed.push(script)}}};
    const data = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64') + '#' + earlyFails;
    try {
      for (const [key,value] of Object.entries(globals)) {
        previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
        Object.defineProperty(globalThis,key,{value,configurable:true});
      }
      const fixtures = {
        'neurosurge:graphics': 'export const installGraphicsRoute = fn => { __startupTest.starts = fn; };',
        'neurosurge:guard': "__startupTest.calls.push('guard');",
        'neurosurge:early': "__startupTest.calls.push('early');" + (earlyFails ? "throw Error('Early display unavailable');" : ''),
        './read-program.mjs': "let count=0; export async function readProgram(){ __startupTest.calls.push('download'); if(!count++)throw Error('Temporarily unavailable'); return 'void 0;'; }"
      };
      let boot = readFileSync(new URL('boot.mjs',import.meta.url),'utf8');
      for (const [name,body] of Object.entries(fixtures)) boot=boot.replaceAll("'"+name+"'", JSON.stringify(data(body)));
      await import(data(boot));
      await assert.rejects(state.starts, /Temporarily unavailable/);
      assert.deepEqual(state.calls,['guard','early','download']);
      assert.equal(state.installed.length,0);
      const retry=state.starts();assert.equal(state.starts(),retry);
      await retry;await state.starts();
      assert.deepEqual(state.calls,['guard','early','download','download']);
      assert.equal(state.installed.length,1);
      assert.equal(state.installed[0].type,'module');
      assert.equal(state.installed[0].dataset.nsNeeded,'');
      assert.equal(state.installed[0].dataset.nsProgram,'');
      assert.equal(state.installed[0].textContent,'void 0;');
    } finally {
      for(const [key,descriptor] of previous) {
        if(descriptor) Object.defineProperty(globalThis,key,descriptor);
        else delete globalThis[key];
      }
    }
  });
}

const TEMPORARY = new Set([502, 503, 504]);
const MAX_SERVER_WAIT = 2000;
const waitFor = ms => new Promise(resolve => setTimeout(resolve, ms));

function failure(message, retryable = false, delay = 0) {
  return Object.assign(new Error(message), { retryable, delay });
}

function interrupted() {
  return failure('Loading did not finish. Check your connection, then try again.', true, 250);
}

function retryDelay(response, now) {
  const raw = response.headers.get('Retry-After');
  if (raw === null) return 250;
  if (/^\s*\d+\s*$/.test(raw)) return Number(raw) * 1000;
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - now) : Infinity;
}

function mismatched() {
  return Object.assign(failure('Loading did not finish.'), {code: 'integrity'});
}

async function readBytes(response, expected, progress) {
  if (!response.body?.getReader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < expected) throw interrupted();
    if (bytes.length > expected) throw mismatched();
    progress(expected, expected);
    return bytes;
  }

  const output = new Uint8Array(expected);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    while (offset <= expected) {
      const {value, done} = await reader.read();
      if (done) break;
      if (value.length > expected - offset) {
        await reader.cancel();
        throw mismatched();
      }
      output.set(value, offset);
      offset += value.length;
      progress(offset, expected);
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== expected) throw interrupted();
  return output;
}

async function download(fetchFile, url, program, progress, now, attempt) {
  try {
    const response = await fetchFile(url, {
      credentials: 'same-origin',
      cache: attempt ? 'reload' : 'default'
    });
    if (!response.ok) {
      const delay = retryDelay(response, now());
      const retryable = TEMPORARY.has(response.status) && delay <= MAX_SERVER_WAIT;
      await response.body?.cancel();
      // Plain words for the player; the status code goes to the small print. A busy server (502, 503, 504) is worth
      // another attempt, which the page then offers; any other answer will not change by asking again at once.
      throw Object.assign(failure(retryable ? 'Loading did not finish. Check your connection, then try again.'
        : 'Loading did not finish. Reload the page to try again.', retryable, delay), {detail: 'HTTP ' + response.status, status: response.status});
    }
    return await readBytes(response, program.bytes, progress);
  } catch (reason) {
    if (reason instanceof TypeError) throw interrupted();
    throw reason;
  }
}

export async function readProgram(url, program, progress, {fetchFile = fetch, wait = waitFor, now = Date.now} = {}) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw failure('Your browser blocked a safety check (crypto.subtle). Open the game over HTTPS or from localhost.');
  let bytes;
  try {
    bytes = await download(fetchFile, url, program, progress, now, 0);
  } catch (error) {
    if (!error.retryable) throw error;
    await wait(error.delay);
    bytes = await download(fetchFile, url, program, progress, now, 1);
  }
  const hash = new Uint8Array(await subtle.digest('SHA-256', bytes));
  const hex = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
  if (hex !== program.sha256) throw mismatched();
  return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
}

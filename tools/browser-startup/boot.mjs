// Build entry for the game page. The graphics picker calls start() only after selecting a renderer.
import { installGraphicsRoute } from 'neurosurge:graphics';
import { readProgram } from './read-program.mjs';

let preparation;
let request;
let executed = false;
async function begin() {
  if (executed) return;
  preparation ??= (async () => {
    // The main launcher owns a working fallback for each optional loading display.
    try { await import('neurosurge:guard'); } catch { /* Continue to the normal launcher. */ }
    try { await import('neurosurge:early'); } catch { /* The launcher starts its own anatomy loader. */ }
  })();
  await preparation;
  const program = __NEUROSURGE_PROGRAM__;
  const src = await readProgram(new URL(program.file, document.baseURI), program, (received, total) => {
    window.__nsEarly?.bar?.set('page', received / total);
    window.__nsGuard?.advance();
  });
  const script = document.createElement('script');
  script.type = 'module';
  script.dataset.nsNeeded = '';
  // (the load guard knows the program's own script by this: ns-load-guard programParseFailed)
  script.dataset.nsProgram = '';
  // The page policy pins these exact bytes. A failed download is never inserted.
  script.textContent = src;
  executed = true;
  document.body.append(script);
}
installGraphicsRoute(() => {
  request ??= begin().finally(() => { request = undefined; });
  return request;
});

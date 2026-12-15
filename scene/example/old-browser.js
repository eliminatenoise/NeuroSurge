/* NeuroSurge: a plain sentence for a browser too old for the game. The game itself is a module that needs a current
 * browser (top-level await, private class fields): an older browser cannot parse it and used to show nothing at all.
 * This small classic script is written in the oldest JavaScript, so that every browser runs it; the build places it
 * in the page before anything else (tools/browser-startup/build.mjs) and pins its bytes in the page's script policy.
 *
 * The game's module sets window.__nsModuleStarted as its first statement (the build puts it there). The sentence shows
 * when, a few seconds after the page began, the page has finished parsing and run its deferred scripts (the
 * DOMContentLoaded event, which the module holds back until it has run, or failed to parse) and the flag is still
 * missing. The time alone never shows it, so a browser that is merely slow, or a module that takes long to arrive,
 * never sees the sentence. Nor does an error alone: a script the page did not write (an extension, an app's own
 * browser) can raise one while the page is still arriving, and the sentence would then hide a game that starts.
 *
 * What it does not cover: the page's own module uses neither top-level await nor class fields today, so a browser
 * that knows the 2021 edition of JavaScript but not the 2022 one runs it, sets the flag, and only then fails to parse
 * the program file that the module starts. Such a browser is told the same sentence by the load guard
 * (scene/src/ns-load-guard.mjs programParseFailed, since 16 December 2026), not here. */
(function () {
  var SHOW_AFTER_MS = 3000;
  var began = new Date().getTime();
  var parsed = false;
  function started() { return window.__nsModuleStarted === true; }
  function show() {
    var note = document.getElementById('ns-old-browser');
    if (!note || !document.body) return false;
    note.hidden = false;
    note.removeAttribute('hidden');
    document.body.setAttribute('data-ns-old-browser', '');
    return true;
  }
  function check() {
    if (started()) return;
    if (parsed && new Date().getTime() - began >= SHOW_AFTER_MS && show()) return;
    window.setTimeout(check, 500);
  }
  if (!window.addEventListener || !document.getElementById) return;
  document.addEventListener('DOMContentLoaded', function () { parsed = true; });
  window.setTimeout(check, 500);
})();

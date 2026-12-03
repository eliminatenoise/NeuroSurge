import {editionOf} from './edition.mjs';

export function installGraphicsRoute(startModules) {
  const address = new URL(location.href);
  const requested = address.searchParams.get('graphics');
  const edition = editionOf(address.searchParams);
  const liteDownload = document.documentElement.dataset.neurosurgeDownload === 'lite';
  const appleHandheld = /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent));
  const handheld = appleHandheld || /Android|Mobile/i.test(navigator.userAgent)
    || (matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) <= 900);
  window.__nsHandheldDisplay = handheld;
  const lowMemory = navigator.deviceMemory > 0 && navigator.deviceMemory <= 4;
  const prefersCompact = requested === 'software' || requested === 'compact' || edition === 'lite' || handheld || lowMemory;
  const compactByDefault = liteDownload || (requested !== 'detail' && prefersCompact);
  const softwareByDefault = requested === 'software' || (requested === null && (appleHandheld || lowMemory));
  const marker = 'neurosurge.classic-start.v1';
  // The graphics the player chose for this tab. The choice is taken out of the visible address once the game starts,
  // so without this note a reload would fall back to the device's own default and silently change the drawing.
  const choice = 'neurosurge.graphics.v1';
  const profiles = ['standard', 'compact', 'software'];
  const names = {standard:'detailed graphics', compact:'lightweight WebGL', software:'software drawing'};
  const options = document.getElementById('ns-start-options');
  const switcher = document.getElementById('ns-compact-link');
  const recovery = document.getElementById('ns-compact-recovery');
  const detailedButton = document.getElementById('ns-start-detailed');
  const onlineFull = 'https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=full&graphics=detail';
  let started = false;
  let used = 'compact';

  function interruptedStart() {
    try {
      const record = JSON.parse(sessionStorage.getItem(marker));
      return record && Date.now() >= record.at && Date.now() - record.at < 86400000 ? record : null;
    } catch { return null; }
  }

  // True when this page load is a reload (the browser's own, or "Try again" on the loading page) or a step back or
  // forward to the game. Only then is the earlier choice used again: a fresh visit through a "Play" link starts
  // with what that link and the device ask for.
  function cameBack() {
    try {
      const entry = performance.getEntriesByType('navigation')[0];
      if (entry) return entry.type === 'reload' || entry.type === 'back_forward';
      return performance.navigation.type === 1 || performance.navigation.type === 2;
    } catch { return false; }
  }

  function chosenBefore() {
    try {
      const profile = sessionStorage.getItem(choice);
      return profiles.includes(profile) && !(liteDownload && profile === 'standard') ? profile : null;
    } catch { return null; }
  }
  const kept = requested === null && cameBack() ? chosenBefore() : null;

  function clearMarker() {
    try { sessionStorage.removeItem(marker); } catch { /* Private browsing may disable storage. */ }
  }

  function urlFor(profile) {
    if (liteDownload && profile === 'standard') return new URL(onlineFull);
    const url = new URL(location.href);
    for (const key of [...url.searchParams.keys()]) {
      if (key.toLowerCase() === 'edition') url.searchParams.delete(key);
    }
    url.searchParams.set('edition', profile === 'standard' ? 'full' : edition === 'lite' ? 'lite' : 'full');
    url.searchParams.set('graphics', profile === 'standard' ? 'detail' : profile);
    return url;
  }

  // "detail" is the technical reason (for example "HTTP 503"), shown in small print under the plain sentence.
  // "focus" is the setting whose button takes the keyboard focus.
  function showOptions(message, detail = '', focus = 'compact') {
    options.hidden = false;
    document.getElementById('ns-start-message').textContent = message;
    const small = document.getElementById('ns-start-detail');
    if (small) {
      small.textContent = detail;
      small.hidden = !detail;
    }
    if (!started) document.body.dataset.nsRecovery = 'true';
    document.getElementById(focus === 'software' ? 'ns-start-software' : 'ns-start-compact').focus();
  }

  const retryButton = document.getElementById('ns-retry-download');
  async function loadForPlay() {
    retryButton.hidden = true;
    options.hidden = true;
    delete document.body.dataset.nsRecovery;
    try {
      await startModules();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Loading did not finish.';
      // After a failed download the keyboard focus stays with the graphics this start used when they are the
      // lightest ones, so that Enter does not move a player from software drawing to WebGL.
      showOptions(message, typeof error?.detail === 'string' ? error.detail : '', used);
      retryButton.hidden = !error?.retryable;
      document.body.dataset.nsRecovery = 'true';
      if (error?.retryable) retryButton.focus();
    }
  }
  retryButton.onclick = loadForPlay;

  function start(profile, explicit = false) {
    if (started || (liteDownload && profile === 'standard')) {
      clearMarker();
      location.assign(urlFor(profile));
      return;
    }
    started = true;
    used = profile;
    options.hidden = true;
    delete document.body.dataset.nsRecovery;
    window.__nsGraphicsProfile = profile === 'standard' ? 'standard' : 'compact';
    window.__nsDrawingBackend = profile === 'software' ? 'canvas' : 'auto';
    if (explicit || requested !== null) {
      const visible = explicit ? urlFor(profile) : address;
      visible.searchParams.delete('graphics');
      history.replaceState(history.state, '', visible.href);
    }
    // Keep the note only for a choice somebody made: a button here, graphics= in the address, or the same choice
    // carried over a reload. A start on the device's own default forgets an older choice.
    try {
      if (explicit || profile === kept || ['software', 'compact', 'detail'].includes(requested)) sessionStorage.setItem(choice, profile);
      else sessionStorage.removeItem(choice);
    } catch { /* Private browsing may disable storage. */ }
    try { sessionStorage.setItem(marker, JSON.stringify({at:Date.now(), profile})); } catch {}
    window.addEventListener('neurosurge-stable-play', clearMarker, {once:true});
    // Leaving the page in the ordinary way (a reload, "Try again" or "Start the game" on the loading page, a link,
    // a closed tab) is the player's own doing and not a start that failed, so it takes the mark away. A crash, or
    // a tab the system closes to free memory, fires no "pagehide": those still bring the choice of graphics.
    window.addEventListener('pagehide', clearMarker);
    for (const link of document.querySelectorAll('link[data-ns-style]')) {
      link.rel = 'stylesheet';
      link.href = link.dataset.nsStyle;
    }
    const app = document.getElementById('ns-app');
    const observer = new MutationObserver(() => {
      if (app.dataset.nsPhase === 'playing') recovery.hidden = true;
      if (app.dataset.nsPhase === 'error') recovery.hidden = false;
    });
    observer.observe(app, {attributes:true, attributeFilter:['data-ns-phase']});
    const other = profile === 'standard' ? 'compact' : 'standard';
    switcher.href = urlFor(other).href;
    switcher.textContent = other === 'compact' ? 'Lightweight graphics'
      : liteDownload ? 'Play Full online with detailed graphics' : 'Detailed graphics';
    const drawingLink = document.getElementById('ns-software-link');
    const software = profile === 'software';
    drawingLink.href = urlFor(software ? 'compact' : 'software').href;
    drawingLink.textContent = software ? 'Lightweight WebGL' : 'Software drawing';
    drawingLink.addEventListener('click', clearMarker);
    recovery.href = urlFor('compact').href;
    recovery.addEventListener('click', event => {
      event.preventDefault();
      showOptions('Choose the graphics for your next game start.');
    });
    switcher.addEventListener('click', clearMarker);
    document.getElementById('ns-canvas')?.addEventListener('webglcontextlost', () => { recovery.hidden = false; });
    void loadForPlay();
  }

  if (liteDownload) detailedButton.textContent = 'Play Full online with detailed graphics';
  document.getElementById('ns-start-compact').onclick = () => start('compact', true);
  detailedButton.onclick = () => start('standard', true);
  document.getElementById('ns-start-software').onclick = () => start('software', true);
  const interrupted = interruptedStart();
  if (interrupted) {
    // Say which setting the failed start used, and never put the focus on a heavier one than it.
    const name = profiles.includes(interrupted.profile) ? names[interrupted.profile] : '';
    showOptions('The previous game start did not finish.' + (name ? ' It used ' + name + '.' : '') + ' Choose a setting to try again.',
      '', interrupted.profile);
  } else start(kept || (softwareByDefault ? 'software' : compactByDefault ? 'compact' : 'standard'));
}

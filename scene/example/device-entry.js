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

  // The program file's name carries its hash, and publishing a new version removes the old file. A page the browser
  // kept from before then names a file that is gone (HTTP 404). Such a page loads itself once more from the network.
  // A note in sessionStorage makes a second 404 say what to do instead of reloading again, and a page that cannot keep
  // the note does not reload by itself at all. A page that is itself a reload never reloads by itself either: a browser
  // that empties the storage between loads would otherwise reload it again and again.
  const outdatedNote = 'neurosurge.outdated-page.v1';
  const reloadButton = document.getElementById('ns-reload-page');
  const choiceButtons = ['ns-start-compact', 'ns-start-software', 'ns-start-detailed'].map(id => document.getElementById(id));
  // "Keep playing" closes the box that tells a phone's lost WebGL context (watchLostGraphics, below).
  const keepButton = document.getElementById('ns-keep-playing');
  let lostShown = false;
  function reloadFromNetwork() {
    clearMarker();
    // Asking for the page with cache 'reload' replaces the copy the browser keeps, so the reload gets the new page. The
    // reload waits for that answer at most a few seconds.
    let asked = null;
    try { asked = fetch(location.href, {cache:'reload', credentials:'same-origin'}); } catch { asked = null; }
    const late = new Promise(resolve => setTimeout(resolve, 5000));
    Promise.race([Promise.resolve(asked).catch(() => null), late]).then(() => location.reload());
  }
  function reloadOnce() {
    if (cameBack()) return false;
    try {
      if (sessionStorage.getItem(outdatedNote) !== null) return false;
      sessionStorage.setItem(outdatedNote, String(Date.now()));
      if (sessionStorage.getItem(outdatedNote) === null) return false;
    } catch { return false; }
    reloadFromNetwork();
    return true;
  }
  function forgetOutdated() {
    try { sessionStorage.removeItem(outdatedNote); } catch { /* Private browsing may disable storage. */ }
  }
  if (reloadButton) reloadButton.onclick = reloadFromNetwork;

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
    if (reloadButton) reloadButton.hidden = true;
    if (keepButton) keepButton.hidden = true;
    lostShown = false;
    for (const button of choiceButtons) if (button) button.hidden = false;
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

  // The second 404 in a row: only a reload can help. The buttons that start with other graphics would ask for the
  // same missing file again, so they are not offered.
  function showOutdated(detail) {
    showOptions('This page is out of date. Reload it.', detail);
    for (const button of choiceButtons) if (button) button.hidden = true;
    document.body.dataset.nsRecovery = 'true';
    if (reloadButton) {
      reloadButton.hidden = false;
      reloadButton.focus();
    }
  }

  // A phone or tablet whose WebGL context is lost during play (the system takes the graphics back, often to free
  // memory): the game goes on drawing in software for the time being, and often the browser brings WebGL back within a
  // moment, for example when the player returns to the tab. Only when it stays lost for a few seconds does the page say
  // so, in one sentence, and offer a new start with software drawing (one tap), which needs no WebGL and uses less
  // memory; "Keep playing" closes the box. A context back within the time shows no box. The small link to the graphics
  // choice still comes at once, as on every device.
  const LOST_WAIT_MS = 4000;
  function hideLost() {
    if (!lostShown) return;
    lostShown = false;
    options.hidden = true;
    if (keepButton) keepButton.hidden = true;
  }
  function showLost() {
    // The box comes during play without being asked for, so the keyboard focus stays where the player had it: on a
    // tablet with a keyboard, Space or Enter pressed for the game must not press a button of the box and start anew.
    const had = document.activeElement;
    showOptions('WebGL stopped working on this device.', '', 'software');
    // The two WebGL starts are left out of this box; the link to the graphics choice still offers them.
    document.getElementById('ns-start-compact').hidden = true;
    detailedButton.hidden = true;
    if (keepButton) keepButton.hidden = false;
    lostShown = true;
    const now = document.activeElement;
    if (now && now !== had) {
      if (had && had !== document.body && had.isConnected !== false && typeof had.focus === 'function') had.focus({preventScroll: true});
      if (document.activeElement === now && typeof now.blur === 'function') now.blur();
    }
  }
  if (keepButton) keepButton.onclick = hideLost;
  function watchLostGraphics(canvas) {
    if (!canvas) return;
    let lost = false, timer = 0;
    const tell = () => {
      timer = 0;
      if (!lost || lostShown) return;
      // A tab in the background gets its graphics back when it is seen again: wait until then, and the time again.
      if (document.hidden) {
        document.addEventListener('visibilitychange', () => { if (lost && !timer) timer = setTimeout(tell, LOST_WAIT_MS); }, {once:true});
        return;
      }
      recovery.hidden = false;
      showLost();
    };
    canvas.addEventListener('webglcontextlost', () => {
      lost = true;
      if (!timer && !lostShown) timer = setTimeout(tell, LOST_WAIT_MS);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      if (timer) clearTimeout(timer);
      timer = 0;
      hideLost();
    });
  }

  const retryButton = document.getElementById('ns-retry-download');
  async function loadForPlay() {
    retryButton.hidden = true;
    options.hidden = true;
    delete document.body.dataset.nsRecovery;
    try {
      await startModules();
      forgetOutdated();
    } catch (error) {
      if (error?.status === 404) {
        if (!reloadOnce()) showOutdated(typeof error.detail === 'string' ? error.detail : '');
        return;
      }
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
    // On a phone or tablet a context that stays lost is also told in words (watchLostGraphics).
    if (handheld) watchLostGraphics(document.getElementById('ns-canvas'));
    void loadForPlay();
  }

  if (liteDownload) detailedButton.textContent = 'Play Full online with detailed graphics';
  document.getElementById('ns-start-compact').onclick = () => start('compact', true);
  detailedButton.onclick = () => start('standard', true);
  document.getElementById('ns-start-software').onclick = () => start('software', true);
  const interrupted = interruptedStart();
  if (interrupted && handheld) {
    // On a phone or tablet a start that did not finish was most likely closed by the system to free memory, and every
    // setting but detailed graphics loads the same data there. What differs is the drawing, so the lightest start,
    // software drawing, comes first and takes the focus, and the words say which one uses less memory.
    const softwareButton = document.getElementById('ns-start-software');
    options.insertBefore(softwareButton, document.getElementById('ns-start-compact'));
    showOptions('The last start did not finish, perhaps because this device ran short of memory. '
      + 'Software drawing uses less memory than WebGL.', '', 'software');
  } else if (interrupted) {
    // Say which setting the failed start used, and never put the focus on a heavier one than it.
    const name = profiles.includes(interrupted.profile) ? names[interrupted.profile] : '';
    showOptions('The previous game start did not finish.' + (name ? ' It used ' + name + '.' : '') + ' Choose a setting to try again.',
      '', interrupted.profile);
  } else start(kept || (softwareByDefault ? 'software' : compactByDefault ? 'compact' : 'standard'));
}

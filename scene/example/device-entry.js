import {editionOf} from './edition.mjs';

const address = new URL(location.href);
const requested = address.searchParams.get('graphics');
const edition = editionOf(address.searchParams);
const liteDownload = document.documentElement.dataset.neurosurgeDownload === 'lite';
const appleHandheld = /iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent));
const handheld = appleHandheld || /Android|Mobile/i.test(navigator.userAgent)
  || (matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) <= 900);
const lowMemory = navigator.deviceMemory > 0 && navigator.deviceMemory <= 4;
const prefersCompact = requested === 'software' || requested === 'compact' || edition === 'lite' || handheld || lowMemory;
const compactByDefault = liteDownload || (requested !== 'detail' && prefersCompact);
const softwareByDefault = requested === 'software' || (requested === null && (appleHandheld || lowMemory));
const marker = 'neurosurge.classic-start.v1';
const options = document.getElementById('ns-start-options');
const switcher = document.getElementById('ns-compact-link');
const recovery = document.getElementById('ns-compact-recovery');
const detailedButton = document.getElementById('ns-start-detailed');
const onlineFull = 'https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=full&graphics=detail';
let started = false;

function interruptedStart() {
  try {
    const record = JSON.parse(sessionStorage.getItem(marker));
    return record && Date.now() >= record.at && Date.now() - record.at < 86400000;
  } catch { return false; }
}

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

function showOptions(message) {
  options.hidden = false;
  document.getElementById('ns-start-message').textContent = message;
  if (!started) document.body.dataset.nsRecovery = 'true';
  document.getElementById('ns-start-compact').focus();
}

function addModule(src, needed = false) {
  const script = document.createElement('script');
  script.type = 'module';
  script.src = src;
  if (needed) script.dataset.nsNeeded = '';
  script.addEventListener('error', () => showOptions('A game file did not load. Check the connection and choose a graphics setting.'));
  document.body.append(script);
  return script;
}

function start(profile, explicit = false) {
  if (started || (liteDownload && profile === 'standard')) {
    clearMarker();
    location.assign(urlFor(profile));
    return;
  }
  started = true;
  options.hidden = true;
  delete document.body.dataset.nsRecovery;
  window.__nsGraphicsProfile = profile === 'standard' ? 'standard' : 'compact';
  window.__nsDrawingBackend = profile === 'software' ? 'canvas' : 'auto';
  if (explicit || requested !== null) {
    const visible = explicit ? urlFor(profile) : address;
    visible.searchParams.delete('graphics');
    history.replaceState(history.state, '', visible.href);
  }
  try { sessionStorage.setItem(marker, JSON.stringify({at:Date.now(), profile})); } catch {}
  window.addEventListener('neurosurge-stable-play', clearMarker, {once:true});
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
  addModule('../src/ns-load-guard.mjs');
  const early = addModule('./early-load.mjs');
  const launch = () => addModule('./eye-view-r558.mjs', true);
  early.addEventListener('load', launch, {once:true});
  early.addEventListener('error', launch, {once:true});
}

if (liteDownload) detailedButton.textContent = 'Play Full online with detailed graphics';
document.getElementById('ns-start-compact').onclick = () => start('compact', true);
detailedButton.onclick = () => start('standard', true);
document.getElementById('ns-start-software').onclick = () => start('software', true);
if (interruptedStart()) showOptions('The previous game start did not finish. Choose a setting to try again.');
else start(softwareByDefault ? 'software' : compactByDefault ? 'compact' : 'standard');

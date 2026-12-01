(() => {
  const here = new URL(location.href);
  const requested = here.searchParams.get('graphics');
  const handheld = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent))
    || (matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) <= 900);
  const constrained = navigator.deviceMemory > 0 && navigator.deviceMemory <= 4;
  // The deployed project's mobile renderer is shared with the Movement Mirror edition.
  // Downloaded packages continue to load the files they contain, including without internet.
  if (here.origin === 'https://eliminatenoise.github.io' && here.pathname.startsWith('/NeuroSurge/')
      && !here.searchParams.has('case') && requested !== 'detail'
      && (requested === 'compact' || handheld || constrained)) {
    const mobile = new URL('/NeuroTranslation/previews/neurosurge/mobile/index.html', here);
    if (here.searchParams.get('edition') === 'lite') mobile.searchParams.set('edition', 'lite');
    location.replace(mobile.href);
    return;
  }
  const modules = document.getElementById('ns-detailed-modules');
  for (const entry of modules.content.querySelectorAll('script')) {
    const script = document.createElement('script');
    script.async = entry.hasAttribute('async');
    for (const attribute of entry.attributes) script.setAttribute(attribute.name, attribute.value);
    document.body.append(script);
  }
})();

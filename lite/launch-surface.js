// An inspection light for the launcher chrome. It never changes values inside a plot.
(() => {
  if (document.querySelector('[data-launch-light]')) return;
  const heading = document.querySelector('h1');
  if (!heading) return;
  // The repository ZIP includes Classic. Put its local Play links first when opened by its launcher.
  const included = document.getElementById('included-editions');
  const hosted = document.getElementById('online-editions');
  if (included && hosted && ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)) {
    hosted.before(included);
    for (const link of included.querySelectorAll('a')) link.classList.add('play');
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const light = document.createElement('span');
  light.dataset.launchLight = '';
  light.setAttribute('aria-hidden','true');
  Object.assign(light.style,{position:'fixed',inset:'0 0 auto',height:'3px',zIndex:'100',pointerEvents:'none',overflow:'hidden'});
  const glint = document.createElement('i');
  Object.assign(glint.style,{display:'block',width:'40%',height:'100%',
    background:'linear-gradient(90deg,transparent,var(--launch-glow,#9b8058),transparent)',opacity:'.78'});
  light.append(glint);document.body.append(light);
  const animation=glint.animate?.([{transform:'translateX(-110%)'},{transform:'translateX(280%)'}],
    {duration:10400,iterations:Infinity,easing:'ease-in-out',direction:'alternate'});
  // Let the launch illustration catch the light without moving an image or its caption.
  const portrait=document.querySelector('img[src*="game-view"]');
  const portraitLight=portrait?.animate?.([{filter:'brightness(.94)'},{filter:'brightness(1.055)'}],
    {duration:7300,iterations:Infinity,direction:'alternate',easing:'ease-in-out'});
  const button=document.createElement('button');
  button.type='button';button.dataset.launchMotion='';
  Object.assign(button.style,{font:'inherit',fontSize:'.83rem',padding:'.4rem .65rem',margin:'.45rem 0',
    color:'inherit',background:'transparent',border:'1px solid currentColor',borderRadius:'.35rem',cursor:'pointer',minHeight:'44px'});
  const location=document.querySelector('footer') || heading.parentElement;
  location.append(button);
  let paused=false;
  try{paused=sessionStorage.getItem('hub-motion-paused')==='yes';}catch{}
  function update(){
    button.hidden=reduced.matches;
    button.textContent=paused?'Resume ambient motion':'Pause ambient motion';
    button.setAttribute('aria-pressed',String(paused));
    if(reduced.matches||paused||document.hidden){animation?.pause();portraitLight?.pause();light.hidden=true;}
    else{light.hidden=false;animation?.play();portraitLight?.play();}
  }
  button.addEventListener('click',()=>{paused=!paused;try{sessionStorage.setItem('hub-motion-paused',paused?'yes':'no');}catch{}update();});
  reduced.addEventListener?.('change',update);document.addEventListener('visibilitychange',update);update();
  const ink=document.createElement('span');
  ink.setAttribute('aria-hidden','true');ink.dataset.launchInk='';ink.hidden=true;
  Object.assign(ink.style,{position:'fixed',zIndex:'100',pointerEvents:'none',boxSizing:'border-box',
    borderBottom:'2px solid var(--launch-glow,#b58b57)',borderRadius:'1px',background:'rgba(206,167,101,.14)'});
  document.body.append(ink);
  function clear(){ink.hidden=true;}
  let fade,frame=0,last=null;
  function draw(e) {
    if(!e||e.target?.closest?.('input,textarea,[contenteditable=true]')||!window.getSelection()?.isCollapsed){clear();return;}
    const x=e.clientX,y=e.clientY,h=document.caretPositionFromPoint?.(x,y);
    const legacy=h?null:document.caretRangeFromPoint?.(x,y),n=h?.offsetNode??legacy?.startContainer;
    if(n?.nodeType!==3||!e.target?.contains(n)){clear();return;}
    const offset=h?.offset??legacy.startOffset;
    for(const i of [offset,offset-1]){
      if(i<0||i>=n.length||!n.data[i].trim())continue;
      const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);
      const box=r.getBoundingClientRect();
      if(x<box.left||x>=box.right||y<box.top||y>=box.bottom)continue;
      Object.assign(ink.style,{left:box.x+'px',top:box.y+'px',width:box.width+'px',height:box.height+'px'});
      ink.hidden=false;return;
    }
    clear();
  }
  document.addEventListener('pointermove',e=>{
    if(e.buttons||e.pointerType==='touch')return;last=e;
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw(last);});
  },{passive:true});
  document.addEventListener('pointerdown',e=>{
    if(frame)cancelAnimationFrame(frame);frame=0;clearTimeout(fade);draw(e);
    ink.style.background='rgba(216,175,104,.37)';
  },{passive:true});
  document.addEventListener('pointerup',e=>{
    ink.style.background='rgba(206,167,101,.14)';if(e.pointerType==='touch')fade=setTimeout(clear,260);
  },{passive:true});
  document.addEventListener('pointercancel',clear,{passive:true});
  document.addEventListener('scroll',clear,{capture:true,passive:true});window.addEventListener('resize',clear,{passive:true});
  document.addEventListener('selectionchange',()=>{if(!window.getSelection()?.isCollapsed)clear();});window.addEventListener('blur',clear);
})();

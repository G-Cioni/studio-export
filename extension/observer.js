/* Installed in the isolated web-page world, only on explicit start. */
function observeStudio(token,expiresAt) {
  if(location.origin!=='https://studio.youtube.com')throw Error('Scheda non supportata.');
  const previous=globalThis.__studioExportObserver;
  if(previous?.token===token)return true;
  previous?.dispose();

  let timer, tick, dirtyAt=Date.now(), href=location.href, pending=true, disposed=false, sent=0,retries=0;
  const send=async (op)=>chrome.runtime.sendMessage({op,token});
  const observer=new MutationObserver(records=>{
    if(!pending || document.hidden || records.every(r=>badge.contains(r.target)))return;
    schedule();
  });
  const badge=document.createElement('div'), root=badge.attachShadow({mode:'closed'}), button=document.createElement('button');
  badge.dataset.studioExportIndicator='';
  Object.assign(badge.style,{position:'fixed',bottom:'16px',right:'16px',zIndex:'2147483647',maxWidth:'calc(100vw - 32px)'});
  button.type='button';button.textContent='● Studio Export · Ferma registrazione';
  Object.assign(button.style,{font:'600 13px system-ui',background:'#872132',color:'#fff',border:'2px solid #fff',borderRadius:'12px',padding:'8px 11px',cursor:'pointer',boxShadow:'0 4px 16px #0006'});
  button.onclick=async event=>{
    if(!event.isTrusted)return;
    button.disabled=true;button.textContent='Arresto…';
    try{await send('rec-stop');dispose();}catch{button.disabled=false;button.textContent='Fermare da Studio Export';}
  };
  root.append(button);
  document.documentElement.append(badge);

  function mark(){dirtyAt=Date.now();pending=true;retries=0;schedule();}
  function route(){if(href===location.href)return;href=location.href;mark();}
  function visible(){if(!document.hidden)mark();else clearTimeout(timer);}
  function input(event){if(event.isTrusted && event.target!==badge && !badge.contains(event.target))mark();}
  function receive(message){if(message?.op==='rec-dispose' && message.token===token)dispose();}
  function dispose(){
    if(disposed)return;
    disposed=true; clearTimeout(timer); clearInterval(tick); observer.disconnect();
    document.removeEventListener('click',input,true);document.removeEventListener('change',input,true);
    document.removeEventListener('visibilitychange',visible);chrome.runtime.onMessage.removeListener(receive);badge.remove();
    if(globalThis.__studioExportObserver?.token===token)delete globalThis.__studioExportObserver;
  }
  function schedule(){
    clearTimeout(timer);
    if(disposed||document.hidden||!pending)return;
    const wait=Math.max(0,Math.min(900,dirtyAt+3500-Date.now()),sent+2000-Date.now());
    timer=setTimeout(async()=>{
      if(disposed||document.hidden)return;
      if(Date.now()>=expiresAt){await send('rec-expire').catch(()=>{});dispose();return;}
      if(href!==location.href){route();return;}
      pending=false;sent=Date.now();
      try{const result=await send('rec-ready');if(!result?.active)dispose();else if(result.retry && retries++<2){pending=true;schedule();}}
      catch{dispose();}
    },wait);
  }

  globalThis.__studioExportObserver={token,dispose};
  document.addEventListener('click',input,true);
  document.addEventListener('change',input,true);
  document.addEventListener('visibilitychange',visible);
  chrome.runtime.onMessage.addListener(receive);
  observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true});
  tick=setInterval(()=>{if(Date.now()>=expiresAt){void send('rec-expire').catch(()=>{});dispose();}else route();},400);
  schedule();
  return true;
}

/* The optional Studio permission is only prompted from the explicit button. */
(() => {
  'use strict';
  const mount=document.getElementById('batch-actions');
  if(!mount)return;
  const params=new URLSearchParams(location.search), video=params.get('video'),rawTab=params.get('tab'),tabId=Number(rawTab);
  const kind=location.pathname==='/batch.html'?'channel':'video';
  if(!rawTab||!Number.isInteger(tabId)||tabId<=0||kind==='video'&&!/^[\w-]{11}$/.test(video||''))return;
  const {key,permission}=globalThis.StudioBatch, data=globalThis.StudioExport, i18n=globalThis.StudioI18n;
  let language='en',job=null,owned,opening=false,error=null;
  const strings={
    en:{channel:'Channel analytics',video:'Collect this video’s analytics',start:'Collect visible analytics',run:'Collecting in a background tab…',stop:'Stop',done:'Collection finished.',stopped:'Collection stopped.',download:'Download collected JSON',
      channelHelp:'Overview, Content and Audience. This is not a download of every video or the underlying charts.',
      videoHelp:'Overview, Reach, Engagement and Audience. Your current Studio tab stays open; charts that Studio doesn’t expose as data aren’t included.',
      permission:'Chrome may ask for access to YouTube Studio. Collection only happens when you start it.',
      denied:'Studio access was not granted. You can still import CSV or ZIP reports manually.',
      limited:'Studio redirected this tab. Check that the right video or channel is open, then start again.',
      error:'Could not start. Open the video or channel in Studio and relaunch Studio Export.',
      other:'Another collection is running.',
      overview:'Overview',reach:'Reach',engagement:'Engagement',content:'Content',audience:'Audience',
      waiting:'Waiting',loading:'Opening…',saved:'Saved',truncated:'Saved (partial)',redirected:'Redirected',unavailable:'Unavailable',cancelled:'Stopped',limit:'Storage full',not_run:'Not checked'},
    it:{channel:'Analytics del canale',video:'Raccogli gli Analytics di questo video',start:'Raccogli i dati visibili',run:'Raccolta in una scheda in secondo piano…',stop:'Ferma',done:'Raccolta terminata.',stopped:'Raccolta interrotta.',download:'Scarica la raccolta JSON',
      channelHelp:'Panoramica, Contenuti e Pubblico. Non è un export di tutti i video né dei dati sottostanti ai grafici.',
      videoHelp:'Panoramica, Copertura, Coinvolgimento e Pubblico. La tua scheda resta aperta; i dati non esposti da Studio non entrano nella raccolta.',
      permission:'Chrome può chiederti accesso a YouTube Studio. La raccolta parte solo quando la avvii.',
      denied:'Accesso a Studio non concesso. Puoi ancora importare manualmente un CSV o ZIP.',
      limited:'Studio ha reindirizzato la scheda. Verifica di avere aperto il video o il canale giusto e riprova.',
      error:'Non sono riuscita ad avviare la raccolta. Apri il video o il canale in Studio e riapri Studio Export.',
      other:'C’è già un’altra raccolta in corso.',
      overview:'Panoramica',reach:'Copertura',engagement:'Coinvolgimento',content:'Contenuti',audience:'Pubblico',
      waiting:'In attesa',loading:'Apertura…',saved:'Salvato',truncated:'Salvato (parziale)',redirected:'Reindirizzato',unavailable:'Non disponibile',cancelled:'Interrotto',limit:'Spazio esaurito',not_run:'Non verificato'}
  };
  mount.classList.add('batch-card');
  const el=(tag,id,parent=mount)=>{const e=document.createElement(tag);if(id)e.id=id;parent.append(e);return e;};
  const title=kind==='video'?el('h2','batch-heading'):document.getElementById('batch-title');
  const help=el('p','batch-help'), note=el('p','batch-permission'), actions=el('div');actions.className='batch-buttons';
  const start=el('button','batch-start',actions),stop=el('button','batch-stop',actions),save=el('button','batch-save',actions);
  for(const button of [start,stop,save])button.type='button';
  start.setAttribute('aria-describedby','batch-help batch-permission');
  const status=el('p','batch-status');status.className='batch-status';status.setAttribute('role','status');
  const steps=el('ul','batch-steps');steps.className='batch-steps';
  function render(){
    mount.hidden=kind==='video'&&document.body.hasAttribute('data-video-id')&&document.body.dataset.videoId!==video;
    const t=strings[language], mine=job?.id===owned||(kind==='video'&&job?.kind===kind&&job?.id&&job.video===video);
    const active=job?.status==='running',shown=mine?job:null;
    title.textContent=t[kind];help.textContent=t[kind+'Help'];note.textContent=t.permission;
    start.textContent=t.start;start.disabled=active||opening;
    stop.textContent=t.stop;stop.hidden=!active||!mine;
    save.textContent=t.download;save.hidden=kind!=='channel'||!shown?.steps.some(s=>['saved','truncated'].includes(s.status));save.disabled=active;
    const line=error?t[error]:active?t[mine?'run':'other']:shown?.reason==='redirected'?t.limited:shown?t[shown.status==='cancelled'?'stopped':'done']:'';
    if(status.textContent!==line)status.textContent=line;
    steps.replaceChildren(...(shown?.steps||[]).map(s=>{
      const li=document.createElement('li');el('span',null,li).textContent=t[s.name];li.append(t[s.status]);return li;
    }));
  }
  function begin(prompt){
    if(mount.hidden||job?.status==='running'||opening)return;
    opening=true;error=null;render();
    void (async()=>{
      try{
        if(prompt&&!await chrome.permissions.request(permission)){error='denied';return;}
        const r=await chrome.runtime.sendMessage({op:'batch-start',tabId,kind,video});
        if(!r?.job){error=r?.error?.key==='batchBusy'?'other':'error';return;}
        owned=r.job.id;job=r.job;
        sessionStorage.setItem('studio-export-job',owned);
        const latest=(await chrome.storage.session.get(key))[key];
        if(latest?.id===owned)job=latest;
      }catch{error='error';}finally{opening=false;render();}
    })();
  }
  // Request access directly from an explicit click, never on page load.
  start.onclick=()=>begin(true);
  stop.onclick=()=>{if(job?.id)void chrome.runtime.sendMessage({op:'batch-stop',id:job.id});};
  save.onclick=async()=>{
    if(!owned)return;
    const entries=((await chrome.storage.session.get(data.key))[data.key]||[]).filter(x=>x.batch_id===owned);
    if(!entries.length)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data.pack(entries),null,2)+'\n'],{type:'application/json'}));
    a.download='studio-channel-views.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  try{owned=sessionStorage.getItem('studio-export-job');}catch{}
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='session'&&changes[key]){job=changes[key].newValue;render();}
    if(area==='local'&&changes[i18n.preferenceKey]){language=i18n.normalize(changes[i18n.preferenceKey].newValue);render();}
  });
  // After a browser/extension interruption the in-memory job no longer
  // exists. Do not leave the UI blocked by an old progress record.
  function settleStale(){
    if(job?.status==='running'&&Date.now()-job.started>32000){
      job={...job,status:'cancelled',steps:job.steps.map(s=>['waiting','loading'].includes(s.status)?{...s,status:'not_run'}:s)};
      render();
    }
  }
  setInterval(settleStale,2000);
  new MutationObserver(render).observe(document.body,{attributes:true,attributeFilter:['data-video-id']});
  void Promise.all([chrome.storage.local.get(i18n.preferenceKey),chrome.storage.session.get(key)]).then(([prefs,saved])=>{
    language=i18n.normalize(prefs[i18n.preferenceKey]);job=saved[key];settleStale();render();
    if(params.get('autostart')==='1'&&!owned&&!sessionStorage.getItem('studio-export-autostart')){
      sessionStorage.setItem('studio-export-autostart','1');
      void chrome.permissions.contains(permission).then(granted=>{if(granted)begin(false);});
    }
  });
})();

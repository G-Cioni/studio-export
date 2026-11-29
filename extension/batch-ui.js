/* The optional Studio permission is only prompted from the explicit button. */
(() => {
  'use strict';
  const mount=document.getElementById('batch-actions');
  if(!mount)return;
  const params=new URLSearchParams(location.search), video=params.get('video'),rawTab=params.get('tab'),tabId=Number(rawTab);
  const kind=location.pathname==='/batch.html'?'channel':'video';
  if(!rawTab||!Number.isInteger(tabId)||tabId<=0||kind==='video'&&!/^[\w-]{11}$/.test(video||''))return;
  const {key,permission,describeCoverage}=globalThis.StudioBatch, data=globalThis.StudioExport, i18n=globalThis.StudioI18n;
  let language='en',job=null,owned,opening=false,error=null,entries=[];
  const strings={
    en:{channel:'Channel analytics',video:'Collect this video’s analytics',start:'Collect visible analytics',run:'Collecting in a background tab…',stop:'Stop',done:'Collection finished.',stopped:'Collection stopped.',download:'Download collected JSON',
      channelHelp:'Collects readable content from Overview, Content and Audience with the dates and filters shown in the background tab. It does not export every video or the chart data.',
      coverageTitle:'What was collected',unknown:'Channel completeness is unknown. Saved views only describe what Studio displayed; content it did not expose cannot be counted.',
      gaps:'Collection finished with gaps.',noSaved:'No views were saved. You can download the report of what was checked.',
      plannedCount:'Planned',visitedCount:'Loaded',savedCount:'Saved',truncatedCount:'Truncated',skippedCount:'Skipped',
      attemptsLabel:'Collection started',endedLabel:'Collection ended',openedLabel:'Open requested',visitedLabel:'Loaded',savedLabel:'Saved',
      noTable:'No structured table',unretained:'Saved during collection, but no longer in the current collection.',
      lineOne:'{0} text line',lineMany:'{0} text lines',tableOne:'{0} structured table',tableMany:'{0} structured tables',
      visualOne:'{0} accessible visual label',visualMany:'{0} accessible visual labels',exportCoverage:'Download coverage JSON',
      excludedTitle:'Not included',allVideos:'A full video inventory or each video’s analytics',charts:'Underlying chart data',
      missingRows:'Rows not loaded, unavailable or on other pages',otherFilters:'Other date ranges, filters or dimensions',
      settings:'Comments, account data or settings',privateApi:'Internal data not exposed in Studio',
      gapNav:'Opening the intended route could not be confirmed.',gapRead:'The route loaded, but no readable content was captured in time.',gapUnstable:'The page was still changing; the readable part may be incomplete.',
      gapTruncation:'The snapshot hit an extension limit.',gapStorage:'The collection hit a storage limit.',
      gapRedirect:'Studio landed on a different route; this route was not captured.',gapDeadline:'The collection deadline elapsed.',
      gapTab:'The background tab closed or changed.',gapInterrupted:'The background collection was interrupted.',

      videoHelp:'Overview, Reach, Engagement and Audience. Your current Studio tab stays open; charts that Studio doesn’t expose as data aren’t included.',
      permission:'Chrome may ask for access to YouTube Studio. Collection only happens when you start it.',
      denied:'Studio access was not granted. You can still import CSV or ZIP reports manually.',
      limited:'Studio redirected this tab. Check that the right video or channel is open, then start again.',
      error:'Could not start. Open the video or channel in Studio and relaunch Studio Export.',
      other:'Another collection is running.',
      overview:'Overview',reach:'Reach',engagement:'Engagement',content:'Content',audience:'Audience',
      waiting:'Waiting',loading:'Opening…',saved:'Saved',truncated:'Saved (partial)',redirected:'Redirected',unavailable:'Unavailable',cancelled:'Stopped',limit:'Storage full',not_run:'Not checked'},
    it:{channel:'Analytics del canale',video:'Raccogli gli Analytics di questo video',start:'Raccogli i dati visibili',run:'Raccolta in una scheda in secondo piano…',stop:'Ferma',done:'Raccolta terminata.',stopped:'Raccolta interrotta.',download:'Scarica la raccolta JSON',
      channelHelp:'Raccoglie i contenuti leggibili in Panoramica, Contenuti e Pubblico, con le date e i filtri mostrati nella scheda in secondo piano. Non esporta tutti i video o i dati dei grafici.',
      coverageTitle:'Cosa è stato raccolto',unknown:'La completezza del canale non è verificata. Le viste salvate riportano solo ciò che Studio ha mostrato: non sappiamo quanti dati non ha esposto.',
      gaps:'Raccolta terminata con dati parziali.',noSaved:'Nessuna vista salvata. Puoi scaricare il riepilogo dei controlli.',
      plannedCount:'Previste',visitedCount:'Caricate',savedCount:'Salvate',truncatedCount:'Troncate',skippedCount:'Saltate',
      attemptsLabel:'Inizio raccolta',endedLabel:'Fine raccolta',openedLabel:'Apertura richiesta',visitedLabel:'Caricata',savedLabel:'Salvata',
      noTable:'Nessuna tabella strutturata',unretained:'Salvata durante la raccolta, ma non più presente nel pacchetto.',
      lineOne:'{0} riga di testo',lineMany:'{0} righe di testo',tableOne:'{0} tabella strutturata',tableMany:'{0} tabelle strutturate',
      visualOne:'{0} etichetta visiva accessibile',visualMany:'{0} etichette visive accessibili',exportCoverage:'Scarica il riepilogo JSON',
      excludedTitle:'Cosa non è incluso',allVideos:'Elenco completo dei video o dati di ogni singolo video',charts:'Dati sottostanti ai grafici',
      missingRows:'Righe non caricate, non disponibili o su altre pagine',otherFilters:'Altri intervalli, filtri o dimensioni',
      settings:'Commenti, dati dell’account o impostazioni',privateApi:'Dati interni non esposti da Studio',
      gapUnstable:'La pagina era ancora in caricamento; il contenuto leggibile potrebbe essere incompleto.',gapNav:'Non è stato possibile confermare l’apertura della vista prevista.',gapRead:'La vista si è caricata, ma non è stato acquisito contenuto leggibile in tempo.',
      gapTruncation:'La cattura ha raggiunto un limite dell’estensione.',gapStorage:'Lo spazio disponibile per la raccolta è esaurito.',
      gapRedirect:'Studio ha aperto un’altra vista: questa non è stata acquisita.',gapDeadline:'È scaduto il tempo disponibile per la raccolta.',
      gapTab:'La scheda in secondo piano si è chiusa o è cambiata.',gapInterrupted:'La raccolta in secondo piano è stata interrotta.',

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
  const coverage=kind==='channel'?el('section','batch-coverage'):null;
  const gapLabels={unstable_visible_content:'gapUnstable',navigation_not_confirmed:'gapNav',no_readable_content_in_time:'gapRead',extension_snapshot_limit:'gapTruncation',
    collection_storage_limit:'gapStorage',unexpected_destination:'gapRedirect',deadline:'gapDeadline',tab_closed:'gapTab',
    user_took_over:'gapTab',background_tab_changed:'gapTab',interrupted:'gapInterrupted',redirected:'gapRedirect'};
  const countTranslations={planned:'plannedCount',visited:'visitedCount',saved:'savedCount',truncated:'truncatedCount',skipped:'skippedCount'};
  const excludedLabels=['allVideos','charts','missingRows','otherFilters','settings','privateApi'];
  function renderTime(tag,label,date,parent,formatter){
    if(!date)return;
    const line=el(tag,null,parent),time=el('time',null,line);
    time.dateTime=date;time.title=date;time.textContent=label+': '+formatter.format(new Date(date));
  }
  function drawChannel(report,t){
    const omissionsOpen=!!coverage.querySelector('.batch-omissions')?.open;
    coverage.replaceChildren();
    coverage.hidden=!report;
    if(!report)return;
    el('h2',null,coverage).textContent=t.coverageTitle;
    const tags=el('ul',null,coverage);tags.className='batch-coverage-counts';
    const n=new Intl.NumberFormat(language);
    for(const [key,label] of Object.entries(countTranslations)){
      const tag=el('li',null,tags);el('strong',null,tag).textContent=n.format(report.counts[key]);
      el('span',null,tag).textContent=t[label];
    }
    el('p','batch-unknown',coverage).textContent=t.unknown;
    const formatter=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'medium'});
    const times=el('div',null,coverage);times.className='batch-times';
    renderTime('span',t.attemptsLabel,report.started_at,times,formatter);
    renderTime('span',t.endedLabel,report.finished_at,times,formatter);
    const omissions=el('details',null,coverage);omissions.className='batch-omissions';omissions.open=omissionsOpen;
    el('summary',null,omissions).textContent=t.excludedTitle;
    const list=el('ul',null,omissions);
    for(const label of excludedLabels)el('li',null,list).textContent=t[label];
  }
  function drawStep(s,t){
    const li=document.createElement('li');
    el('span',null,li).textContent=t[s.route];
    const state=el('strong',null,li);state.dataset.field='status';state.textContent=t[s.status];state.className='batch-step-state';
    if(kind!=='channel')return li;
    const gap=t[gapLabels[s.reason]];
    if(gap){const line=el('small',null,li);line.className='batch-step-gap';line.textContent=gap;}
    if(s.included_in_export===false){
      const line=el('small',null,li);line.className='batch-step-gap';line.textContent=t.unretained;
    }
    if(s.readable){
      const n=new Intl.NumberFormat(language),qty=(label,v)=>t[label+(v===1?'One':'Many')].replace('{0}',n.format(v));
      const {visible_text_lines:lines,visible_structured_tables:tables,accessible_visual_labels:visuals}=s.readable;
      const row=el('small',null,li);row.className='batch-content-counts';
      row.textContent=[qty('line',lines),tables?qty('table',tables):t.noTable,...(visuals?[qty('visual',visuals)]:[])].join(' · ');
    }
    const formatter=new Intl.DateTimeFormat(language,{hour:'2-digit',minute:'2-digit',second:'2-digit'});
    const times=el('div',null,li);times.className='batch-times';
    renderTime('span',t.openedLabel,s.navigation_requested_at,times,formatter);
    renderTime('span',t.visitedLabel,s.visited_at,times,formatter);
    renderTime('span',t.savedLabel,s.saved_at,times,formatter);
    return li;
  }
  function render(){
    mount.hidden=kind==='video'&&document.body.hasAttribute('data-video-id')&&document.body.dataset.videoId!==video;
    const t=strings[language],mine=job?.id&&job.kind===kind&&(kind==='video'?job.video===video:job.id===owned);
    const active=job?.status==='running',shown=mine?job:null;
    title.textContent=t[kind];help.textContent=t[kind+'Help'];note.textContent=t.permission;
    start.textContent=t.start;start.disabled=active||opening;
    stop.textContent=t.stop;stop.hidden=!active||!mine;
    const report=kind==='channel'&&shown?describeCoverage(shown,entries):null;
    save.textContent=report?.counts.included?t.download:t.exportCoverage;
    save.hidden=kind!=='channel'||!report||active||report.outcome==='stopped'&&!report.counts.included;
    save.disabled=active;
    const line=error?t[error]:active?t[mine?'run':'other']:shown?.reason==='redirected'?t.limited:
      report?.outcome==='stopped'?t.stopped:report?.outcome==='no_views_saved'?t.noSaved:
      report?.outcome==='finished_with_gaps'?t.gaps:shown?t[shown.status==='cancelled'?'stopped':'done']:'';
    if(status.textContent!==line)status.textContent=line;
    steps.replaceChildren(...(report?.routes||(shown?.steps||[]).map(s=>({route:s.name,status:s.status}))).map(s=>drawStep(s,t)));
    if(coverage)drawChannel(report,t);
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
    if(!owned||job?.id!==owned||job.status==='running')return;
    const collectedJob=job;
    const selected=((await chrome.storage.session.get(data.key))[data.key]||[]).filter(x=>x.batch_id===owned);
    const collection=describeCoverage(collectedJob,selected);
    if(!selected.length&&collection.outcome==='stopped')return;
    const pack={...data.pack(selected),collection};
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(pack,null,2)+'\n'],{type:'application/json'}));
    a.download=data.downloadName('channel');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  try{owned=sessionStorage.getItem('studio-export-job');}catch{}
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='session'&&(changes[key]||changes[data.key])){
      if(changes[key])job=changes[key].newValue;
      if(changes[data.key])entries=changes[data.key].newValue||[];
      render();
    }
    if(area==='local'&&changes[i18n.preferenceKey]){language=i18n.normalize(changes[i18n.preferenceKey].newValue);render();}
  });
  // After a browser/extension interruption the in-memory job no longer
  // exists. Do not leave the UI blocked by an old progress record.
  function settleStale(){
    if(job?.status==='running'&&Date.now()-job.started>32000){
      job={...job,status:'cancelled',reason:'interrupted',steps:job.steps.map(s=>['waiting','loading'].includes(s.status)?
        {...s,status:s.navigation_requested_at?'unavailable':'not_run',reason:'interrupted'}:s)};
      render();
    }
  }
  setInterval(settleStale,2000);
  new MutationObserver(render).observe(document.body,{attributes:true,attributeFilter:['data-video-id']});
  void Promise.all([chrome.storage.local.get(i18n.preferenceKey),chrome.storage.session.get([key,data.key])]).then(([prefs,saved])=>{
    language=i18n.normalize(prefs[i18n.preferenceKey]);job=saved[key];entries=saved[data.key]||[];settleStale();render();
    if(params.get('autostart')==='1'&&!owned&&!sessionStorage.getItem('studio-export-autostart')){
      sessionStorage.setItem('studio-export-autostart','1');
      void chrome.permissions.contains(permission).then(granted=>{if(granted)begin(false);});
    }
  });
})();

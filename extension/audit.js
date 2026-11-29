'use strict';
const $=id=>document.getElementById(id), i18n=globalThis.StudioI18n, data=globalThis.StudioExport, audit=globalThis.StudioVideoAudit;
const incoming=new URLSearchParams(location.search).get('video')||'';
const launchVideo=/^[A-Za-z0-9_-]{11}$/.test(incoming)?incoming:null;
let language='en',videoId=launchVideo,scopeSource=launchVideo?'auditActiveVideo':null,
  assigned=new Set(),inventory=audit.inventory([]),current=null,feedback=[],loading=false;
const t=(key,...args)=>i18n.format(language,key,...args),number=n=>i18n.number(language,n);
const append=(parent,tag,text,className)=>{
  const el=document.createElement(tag);el.textContent=text;
  if(className)el.className=className;
  parent.append(el);return el;
};
function status(...items){feedback=items.filter(Boolean);renderStatus();}
function renderStatus(){
  $('status').textContent=feedback.map(item=>item.count?i18n.plural(language,item.key,item.count):i18n.textError(language,item)).join('\n');
}
function updateLanguage(){
  document.documentElement.lang=language;
  document.title='Studio Export · '+t('auditTitle');
  for(const node of document.querySelectorAll('[data-text]'))node.textContent=t(node.dataset.text);
  renderStatus();render();
}
const label=src=>[src.filename,src.path].filter(Boolean).join(' / ');
function setInventory(entries){
  inventory=audit.inventory(entries);
  if(!videoId&&!$('video').value.trim()&&inventory.candidates.size===1){
    selectVideo(inventory.candidates.keys().next().value,'auditOnlyVideo');
  }
  // Each assignment is local to the current page and never follows a removed file.
  const validKeys=new Set(inventory.tables.map(src=>src.key));
  assigned=new Set([...assigned].filter(key=>validKeys.has(key)));
  const list=$('videos');list.replaceChildren();
  for(const id of [...inventory.candidates.keys()].slice(0,150)){
    const option=document.createElement('option');option.value=id;list.append(option);
  }
  render();
}
function meaningDates(d){
  if(d.kind==='observed_dates')return d.first===d.last?t('auditOnDate',d.first):t('auditObserved',d.first,d.last);
  if(d.kind==='explicit_range')return t('auditExplicit',d.first,d.last);
  return t(d.kind==='mixed_ranges'?'auditMixedDates':'auditNoDates');
}
const temporal={distinct:'auditDateDistinct',unknown:'auditDateUnknown',single_source:'auditDateSingle',same_observed_coverage:'auditDateSame'};
const exclusion={unassigned:'auditExUnknown',otherVideo:'auditExOther',multiTitle:'auditExTitles',noMetrics:'auditExMetrics',noRows:'auditExEmpty'};
const sections={click:['auditClick','auditClickGuide'],retention:['auditRetention','auditRetentionGuide'],traffic:['auditTraffic','auditTrafficGuide']};

function selectVideo(id,source=null){
  if(videoId!==id)assigned.clear();
  $('video').value=videoId=id;
  scopeSource=source;
  $('scope').open=false;
  document.body.dataset.videoId=id;
  $('studio-link').href='https://studio.youtube.com/video/'+id+'/analytics/tab-overview';
}

function renderQuestion(parent,key,result,open){
  const [labelKey,stepKey]=sections[key],title=t(labelKey).split(' · ');
  const card=append(parent,'section','','panel');
  const heading=append(card,'h3',title[0],'question-title');heading.id='question-'+key;
  card.setAttribute('aria-labelledby',heading.id);
  append(card,'span',t(result.partial?'auditPartial':'auditReady'),'pill'+(result.partial?' partial':''));
  if(title[1])append(card,'p',title[1],'hint');
  const check=append(card,'ul',''),{checks}=result;
  for(const item of checks.metrics){
    const node=append(check,'li',t(item.metric));
    append(node,'span',item.source_ids.length?t('auditPresent',item.source_ids.join(', ')):t('auditMissing'),
      'source-detail'+(item.source_ids.length?'':' warning'));
  }
  append(check,'li',t(checks.required_metrics_co_present?'auditPaired':'auditUnpaired'),checks.required_metrics_co_present?'':'warning');
  if(checks.retention_curves){
    if(!checks.retention_has_two_positions)append(check,'li',t('auditRetentionInsufficient'),'warning');
    for(const curve of checks.retention_curves){
      const format=v=>curve.best.unit==='video_fraction'?number(Math.round(v*10000)/100)+'%':number(v)+' s';
      append(check,'li',t('auditRetentionInterval',curve.id,number(curve.best.distinct_positions),format(curve.best.from),format(curve.best.to)),'source-detail');
      if(curve.duplicate_positions)append(check,'li',t('auditRetentionDuplicates',curve.id,number(curve.duplicate_positions)),'warning');
    }
  }
  append(check,'li',t(temporal[checks.date_coverage]),['distinct','unknown'].includes(checks.date_coverage)?'warning':'');
  if(checks.duplicate_sources.length)append(check,'li',t('auditProblemDuplicates',number(checks.duplicate_sources.length)),'warning');
  if(checks.duplicate_rows.length)append(check,'li',t('auditProblemRows',checks.duplicate_rows.map(x=>x.id).join(', ')),'warning');
  if(checks.missing_required_value_rows.length)append(check,'li',t('auditMissingRows',checks.missing_required_value_rows.map(x=>x.id+' ('+number(x.count)+')').join(', ')),'warning');
  if(checks.ambiguous_metric_headers.length)append(check,'li',t('auditProblemColumns',[...new Set(checks.ambiguous_metric_headers.map(x=>x.id))].join(', ')),'warning');
  if(result.partial){
    const steps=append(card,'details','','question-step');steps.dataset.question=key;steps.open=open.has(key);
    append(steps,'summary',t('auditManualSteps'));append(steps,'p',t(stepKey),'hint');
    const report=globalThis.StudioBatch.plan({kind:'video',id:videoId}).find(step=>step.name===(key==='retention'?'engagement':'reach'));
    if(report){
      const link=append(steps,'a',t('auditOpenStudio'));
      link.href=report.url;link.target='_blank';link.rel='noopener noreferrer';
    }
  }
}
function render(){
  $('video-count').textContent=inventory.candidates.size?t('auditCandidates',number(inventory.candidates.size)):'';
  $('empty').hidden=!!videoId;$('result').hidden=!videoId;
  if(!videoId)return;
  current=audit.combined(inventory,videoId,assigned);
  const {sources,choices,snapshots,partial,questions}=current;
  $('selected').textContent=t('auditVideoId',videoId);
  $('scope-note').hidden=!scopeSource;
  $('scope-note').textContent=scopeSource?t(scopeSource):'';
  $('quality').textContent=t(partial?'auditPartial':'auditReady');
  $('quality').classList.toggle('partial',partial);
  $('completion').textContent=t('auditCompleteCount',number(Object.values(questions).filter(q=>!q.partial).length));
  const cards=$('question-panels'),open=new Set([...cards.querySelectorAll('details[open]')].map(el=>el.dataset.question));
  cards.replaceChildren();
  for(const [key,result] of Object.entries(questions))renderQuestion(cards,key,result,open);

  const items=$('sources');items.replaceChildren();
  if(!sources.length)append(items,'li',t('auditNoSource'));
  for(const src of sources){
    const node=append(items,'li',src.id+' · '+t(src.rows.length===1?'auditSourceOne':'auditSourceLabel',label(src),number(src.rows.length)));
    append(node,'span',t(src.attribution==='video_id_column'?'auditIdAssign':'auditUserAssign')+' · '+meaningDates(src.dates),'source-detail');
  }
  const automatic=snapshots.filter(s=>Object.hasOwn(s,'visible_tables')).length;
  if(automatic)append(items,'li',t('auditVisibleContext',number(automatic)),'source-detail');
  if(snapshots.length-automatic)append(items,'li',t('auditSnapshot',number(snapshots.length-automatic)),'source-detail');
  for(const [key,description] of Object.entries(exclusion))
    if(current.excluded_tables[key])append(items,'li',t(description,number(current.excluded_tables[key])),'source-detail');
  if(current.rows_excluded_by_video_id)append(items,'li',t('auditExRows',number(current.rows_excluded_by_video_id)),'source-detail');

  $('assignment').hidden=!choices.length;
  const list=$('unassigned');list.replaceChildren();
  for(const src of choices){
    const enabled=assigned.has(src.key),name=label(src);
    const item=append(list,'li','','choice');append(item,'span',t(src.table.rows.length===1?'auditSourceOne':'auditSourceLabel',name,number(src.table.rows.length)));
    const button=append(item,'button',t(enabled?'auditUnassignAction':'auditAssignAction'));
    button.type='button';button.setAttribute('aria-pressed',String(enabled));
    button.setAttribute('aria-label',t(enabled?'auditUnassignAction':'auditAssignAction')+' · '+name);
    button.addEventListener('click',()=>{
      if(enabled)assigned.delete(src.key);
      else if(confirm(t('auditConfirmAssign',name,videoId)))assigned.add(src.key);
      render();
      // Keep keyboard position after redrawing the choice.
      [...list.querySelectorAll('button')][choices.indexOf(src)]?.focus();
    });
  }
  $('save').disabled=!sources.length&&!snapshots.length;
}
$('scope-form').addEventListener('submit',event=>{
  event.preventDefault();
  const id=audit.parseVideo($('video').value);
  if(!id){status({key:'auditInvalidVideo'});$('video').focus();return;}
  selectVideo(id,id===launchVideo?'auditActiveVideo':null);
  status();render();
});
$('file').addEventListener('change',async()=>{
  if(loading)return;
  const files=[...$('file').files];$('file').value='';$('file').disabled=true;loading=true;
  let count=0;const errors=[];
  try{
    for(const file of files){
      const zipped=/\.zip$/i.test(file.name),name=data.safeName(file.name);
      try{
        if(!zipped&&!/\.csv$/i.test(file.name))throw i18n.fault('unsupportedFile');
        if(file.size>(zipped?StudioReports.LIMIT.zipBytes:data.FILE_LIMIT))throw i18n.fault(zipped?'zipSize':'csvSize');
        const bytes=new Uint8Array(await file.arrayBuffer());
        const item=zipped?await StudioReports.importArchive(bytes,name):{kind:'csv',filename:name,...StudioReports.decodeCsv(bytes),
          imported_at:new Date().toISOString(),source:'user_selected_file'};
        const result=await chrome.runtime.sendMessage({op:'append',item});
        if(!result||result.error)throw Object.assign(Error('Import failed'),{studioFault:result?.error});
        setInventory(result.state.entries);count++;
      }catch(e){
        const error=i18n.describe(e,'fileRead');
        errors.push({...error,file:error.file?name+' / '+error.file:name});
      }
    }
    status(count&&{key:'auditImported',count},...errors.slice(0,4),errors.length>4&&{key:'otherFiles'});
  }finally{$('file').disabled=false;loading=false;}
});
$('save').addEventListener('click',()=>{
  if(!current?.sources.length&&!current?.snapshots.length)return;
  const blob=new Blob([JSON.stringify(audit.packCombined(current,videoId),null,2)+'\n'],{type:'application/json'});
  const href=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=href;link.download='studio-video-'+videoId+'.json';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),20000);
  status({key:'auditSaved'});
});
async function load(){
  const [prefs,saved]=await Promise.all([chrome.storage.local.get(i18n.preferenceKey),chrome.storage.session.get(data.key)]);
  if(launchVideo)selectVideo(launchVideo,'auditActiveVideo');
  language=i18n.normalize(prefs[i18n.preferenceKey]);updateLanguage();setInventory(saved[data.key]||[]);
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&changes[i18n.preferenceKey]){
    language=i18n.normalize(changes[i18n.preferenceKey].newValue);updateLanguage();
  }else if(area==='session'&&changes[data.key])setInventory(changes[data.key].newValue||[]);
});
load().catch(()=>status({key:'operationError'}));

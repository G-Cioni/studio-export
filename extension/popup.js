'use strict';
const $=id=>document.getElementById(id), data=globalThis.StudioExport, i18n=globalThis.StudioI18n;
const ui={capture:$('capture'),comments:$('comments'),csv:$('csv'),save:$('save'),clear:$('clear'),
  status:$('status'),items:$('items'),count:$('count'),record:$('record'),recState:$('recording-state'),saveCsv:$('save-csv'),language:$('language')};
let entries=[],recording=null,busy=false,studio=false,activeId=null,scopeKind=null,language='en',status=[];
const t=(key,...args)=>i18n.format(language,key,...args);
const count=(key,n)=>i18n.plural(language,key,n);
const number=n=>i18n.number(language,n);
const stopLabel={manual:'stoppedManual',tab_closed:'stoppedTab',left_studio:'stoppedLeft',
  permission_lost:'stoppedPermission',time_limit:'stoppedTime',package_limit:'stoppedPackage',attempt_limit:'stoppedAttempts'};
const msg=(key,...args)=>({key,args});
const counted=(key,n)=>({plural:key,n});
function setHint(...items){status=items.filter(Boolean);renderHint();}
function renderHint(){
  const line=status.map(item=>item.plural?count(item.plural,item.n):i18n.textError(language,item)).join(' ');
  if(ui.status.textContent!==line)ui.status.textContent=line;
}
function localize(){
  document.documentElement.lang=language;ui.language.value=language;
  for(const node of document.querySelectorAll('[data-text]'))node.textContent=t(node.dataset.text);
  for(const node of document.querySelectorAll('[data-label]'))node.setAttribute('aria-label',t(node.dataset.label));
  renderHint();redraw();
}
async function send(op,params={}){
  const result=await chrome.runtime.sendMessage({op,...params});
  if(!result||result.error)throw Object.assign(Error('Action failed'),{studioFault:result?.error});
  apply(result.state);
}
function apply(state){
  if(!state)return;
  entries=state.entries;recording=state.recording;redraw();
}
const studioOrigin=url=>{try{return new URL(url).origin==='https://studio.youtube.com';}catch{return false;}};
function redraw() {
  const active=recording?.active;
  $('scope-hint').textContent=t(scopeKind==='video'?'videoQuickHint':scopeKind==='channel'?'channelQuickHint':studio?'openVideoHint':'openStudioHint');
  $('collection').hidden=!entries.length;
  $('export-actions').hidden=!entries.length;
  if(active&&$('tools').dataset.active!=='1')$('tools').open=true;
  $('tools').dataset.active=active?'1':'0';
  ui.capture.disabled=busy||!studio||!!active;
  ui.comments.disabled=busy||!studio||!!active;
  if(active)ui.comments.checked=recording.comments;
  ui.record.disabled=busy||(!studio&&!active);
  ui.record.textContent=t(active?'stop':'record');
  ui.record.classList.toggle('active',!!active);
  ui.recState.hidden=!recording;
  if(recording){
    const skipped=Object.values(recording.skipped).reduce((sum,n)=>sum+n,0);
    const details=[recording.skipped.unsupported&&t('skippedUnsupported',number(recording.skipped.unsupported)),
      recording.skipped.comments_excluded&&t('skippedComments',number(recording.skipped.comments_excluded)),
      recording.skipped.unavailable&&t('skippedUnreadable',number(recording.skipped.unavailable))].filter(Boolean);
    const state=t(active?'active':stopLabel[recording.stop_reason]||'stopped');
    const recText=`${state} · ${count('saved',recording.saved)}${recording.truncated?` (${count('partial',recording.truncated)})`:''}${skipped?` · ${count('skipped',skipped)}${details.length?' ('+details.join(', ')+')':''}`:''}`;
    if(ui.recState.textContent!==recText)ui.recState.textContent=recText;
  }
  ui.csv.disabled=busy;ui.save.disabled=ui.saveCsv.disabled=busy||!entries.length;
  ui.clear.disabled=busy||(!entries.length&&!recording);ui.count.textContent=number(entries.length);
  const open=new Set([...ui.items.querySelectorAll('details[open]')].map(el=>el.dataset.item));
  ui.items.replaceChildren(...entries.map((entry,i)=>{
    const li=document.createElement('li'),text=document.createElement('span'),remove=document.createElement('button');
    text.textContent=entry.kind==='analytics_report'?`${entry.filename} · ${count('table',entry.coverage.csv_count)} · ${count('row',entry.coverage.row_count)}`:entry.kind==='csv'?`${entry.filename} · ${count('row',entry.rows.length)}`:
      `${entry.headings[0]||entry.title||t('studioView')} · ${count('tableRow',entry.tables.reduce((n,table)=>n+table.rows.length,0))}`;
    remove.textContent=t('remove');remove.type='button';remove.className='remove';remove.disabled=busy;
    remove.setAttribute('aria-label',t('removeLabel',number(i+1),text.textContent));
    remove.onclick=()=>operation(async()=>{await send('remove',{id:entry.id,index:i});setHint(msg('removed'));});
    if(entry.kind==='analytics_report'){
      const info=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('ul');
      info.dataset.item=entry.id||String(i);info.open=open.has(info.dataset.item);summary.append(text);list.className='report-tables';
      const row=label=>{const item=document.createElement('li');item.textContent=label;list.append(item);};
      entry.tables.forEach(table=>row(`${table.path} · ${count('row',table.rows.length)}`));
      entry.coverage.skipped_non_csv.forEach(path=>row(`${path} · ${t('skippedFile')}`));
      info.append(summary,list);li.append(info,remove);
    } else li.append(text,remove);
    return li;
  }));
}
async function operation(fn){
  if(busy)return;
  busy=true;redraw();
  try{await fn();}catch(e){setHint(i18n.describe(e));}
  finally{busy=false;redraw();}
}
ui.capture.onclick=()=>operation(async()=>{
  await send('manual',{tabId:activeId,comments:ui.comments.checked});
  setHint(msg(entries.at(-1)?.coverage.truncated?'addedPartial':'added'));
});
ui.record.onclick=()=>operation(async()=>{
  if(recording?.active){await send('stop');setHint(msg('recordingStopped'));}
  else{await send('start',{tabId:activeId,comments:ui.comments.checked});setHint(msg('recordingStarted'));}
});
ui.csv.onchange=()=>operation(async()=>{
  const files=[...ui.csv.files];ui.csv.value='';
  let accepted=0,reports=0;const errors=[];
  for(const file of files){
    const name=data.safeName(file.name);
    try{
      if(entries.length>=80)throw i18n.fault('collectionFull');
      const zipped=/\.zip$/i.test(file.name);
      if(!zipped&&!/\.csv$/i.test(file.name))throw i18n.fault('unsupportedFile');
      if(file.size>(zipped?StudioReports.LIMIT.zipBytes:data.FILE_LIMIT))throw i18n.fault(zipped?'zipSize':'csvSize');
      const buffer=new Uint8Array(await file.arrayBuffer());
      const entry=zipped?await StudioReports.importArchive(buffer,name):
        {kind:'csv',filename:name,imported_at:new Date().toISOString(),source:'user_selected_file',...StudioReports.decodeCsv(buffer)};
      await send('append',{item:entry});
      if(zipped)reports++;else accepted++;
    }catch(e){
      const error=i18n.describe(e,'fileRead');
      errors.push({...error,file:error.file?`${name} / ${error.file}`:name});
    }
  }
  setHint(reports&&counted('reports',reports),accepted&&counted('csv',accepted),...errors.slice(0,4),errors.length>4&&msg('otherFiles'));
});
function download(format){
  const payload=format==='csv'?data.csv(entries,recording):JSON.stringify(data.pack(entries,recording),null,2)+'\n';
  const blob=new Blob([payload],{type:format==='csv'?'text/csv;charset=utf-8':'application/json'});
  const href=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=href;a.download='youtube-studio-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+format;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),20000);
  setHint(msg('ready',format.toUpperCase()));
}
ui.save.onclick=()=>download('json');
ui.saveCsv.onclick=()=>download('csv');
ui.clear.onclick=()=>operation(async()=>{
  if(confirm(t('confirmClear'))){await send('clear');setHint(msg('cleared'));}
});
async function loadState(){
  const saved=await chrome.storage.session.get([data.key,data.recKey]);
  apply({entries:saved[data.key]||[],recording:saved[data.recKey]||null});
}
ui.language.onchange=async()=>{
  const wanted=i18n.normalize(ui.language.value);
  ui.language.disabled=true;
  try{
    await chrome.storage.local.set({[i18n.preferenceKey]:wanted});
    language=wanted;localize();
  }catch{ui.language.value=language;setHint(msg('preferenceError'));}
  finally{ui.language.disabled=false;}
};
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='session'&&(changes[data.key]||changes[data.recKey]))void loadState().catch(()=>{});
  else if(area==='local'&&changes[i18n.preferenceKey]){
    language=i18n.normalize(changes[i18n.preferenceKey].newValue);localize();
  }
});
window.addEventListener('focus',()=>{void loadState().catch(()=>{});});
operation(async()=>{
  ui.language.disabled=true;
  try{
    language=i18n.normalize((await chrome.storage.local.get(i18n.preferenceKey))[i18n.preferenceKey]);
    localize();
  }finally{ui.language.disabled=false;}
  await loadState();
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  activeId=tab?.id;studio=studioOrigin(tab?.url);
  const channelBatch=$('channel-batch'),scope=StudioBatch.scope(tab?.url);
  scopeKind=scope?.kind||null;
  if(scopeKind==='channel'){channelBatch.href='batch.html?tab='+tab.id+'&autostart=1';channelBatch.hidden=false;}
  updateAuditLink(tab);
  redraw();
});

// The existing link preserves ordinary click/open-in-new-tab semantics; only
// pass the scoped ID and active tab ID, never the Studio URL or its parameters.
const auditLink=document.querySelector('.audit-link');
let auditTab=null;
function updateAuditLink(tab){
  if(!studioOrigin(tab?.url)||!Number.isInteger(tab?.id))return;
  const videoId=new URL(tab.url).pathname.match(/^\/video\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1];
  if(!videoId)return;
  auditTab={id:tab.id,videoId};
  auditLink.hidden=false;
  auditLink.href='audit.html?'+new URLSearchParams({video:videoId,tab:String(tab.id),autostart:'1'});
}
auditLink.addEventListener('click',()=>{
  if(auditTab)void chrome.runtime.sendMessage({op:'batch-current',tabId:auditTab.id,videoId:auditTab.videoId}).catch(()=>{});
});

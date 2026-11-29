'use strict';
importScripts('i18n.js','data.js','capture.js','observer.js','batch.js','batch-worker.js');

const data=globalThis.StudioExport,i18n=globalThis.StudioI18n;
const STUDIO='https://studio.youtube.com';
const MAX_COUNT=80,MAX_ATTEMPTS=200,MAX_MINUTES=60;
let queue=Promise.resolve();
const serial=fn=>{const result=queue.then(fn);queue=result.catch(()=>{});return result;};
const read=async()=>{
  const saved=await chrome.storage.session.get([data.key,data.recKey]);
  return {entries:saved[data.key]||[],recording:saved[data.recKey]||null};
};
async function write(state) {
  if(data.bytes(state.entries)>data.SESSION_LIMIT)throw i18n.fault('collectionLarge');
  await chrome.storage.session.set({[data.key]:state.entries,[data.recKey]:state.recording});
}
function isStudio(url){try{return new URL(url).origin===STUDIO;}catch{return false;}}
async function badge(tabId,active){
  try{
    await chrome.action.setBadgeText({tabId,text:active?'REC':''});
    if(active)await chrome.action.setBadgeBackgroundColor({tabId,color:'#a32238'});
  }catch{/* tab closed */}
}
async function deactivate(state,reason){
  const rec=state.recording;
  if(!rec?.active)return;
  rec.active=false;rec.ended_at=new Date().toISOString();rec.stop_reason=reason;
  await write(state);
  await badge(rec.tabId,false);
  void chrome.tabs.sendMessage(rec.tabId,{op:'rec-dispose',token:rec.token},{frameId:0}).catch(()=>{});
}
async function install(rec){
  const language=(await chrome.storage.local.get(i18n.preferenceKey))[i18n.preferenceKey];
  const [result]=await chrome.scripting.executeScript({target:{tabId:rec.tabId},func:observeStudio,args:[rec.token,rec.expires,i18n.indicator(language)],world:'ISOLATED'});
  if(result?.result!==true)throw i18n.fault('permissionLost');
}
async function capture(tabId,comments,guided=false,documentId){
  const target=documentId?{tabId,documentIds:[documentId]}:{tabId};
  const [injection]=await chrome.scripting.executeScript({target,func:captureStudio,args:[!!comments,guided],world:'ISOLATED'});
  if(!injection?.result)throw i18n.fault('unreadable');
  return injection.result;
}
function append(state,item){
  if(state.entries.length>=MAX_COUNT)throw i18n.fault('collectionFull');
  state.entries=[...state.entries,{...item,id:crypto.randomUUID()}];
}
function snapshotResult(result){
  if(result.fault)throw i18n.fault(result.fault);
  return result;
}
function recordSkip(rec,reason){
  rec.skipped[reason]=(rec.skipped[reason]||0)+1;
  rec.last=reason;
}
async function processRecorder(message,sender,state){
  const rec=state.recording;
  if(!rec?.active||message.token!==rec.token||sender.tab?.id!==rec.tabId||sender.frameId!==0||!isStudio(sender.url))return {active:false};
  if(message.op==='rec-stop'||message.op==='rec-expire'||Date.now()>=rec.expires){
    await deactivate(state,message.op==='rec-stop'?'manual':'time_limit');
    return {active:false};
  }
  if(message.op!=='rec-ready')return {active:true};
  if(rec.attempts>=MAX_ATTEMPTS){await deactivate(state,'attempt_limit');return {active:false};}
  rec.attempts++;
  let result;
  try{result=await capture(rec.tabId,rec.comments,true,sender.documentId);}catch{
    recordSkip(rec,'unavailable');await write(state);return {active:true,retry:true};
  }
  if(result.fault){recordSkip(rec,result.reason||'unavailable');await write(state);return {active:true,retry:result.reason==='unavailable'};}
  // Same route + same headings/filter context + same table structure is one view.
  // Transient counters and animations do not produce endless records.
  const signature=JSON.stringify([result.url,result.headings.slice(0,15),result.selected_labels.slice(0,20),result.tables.slice(0,8).map(t=>[t.label,t.rows.find(r=>r.kind==='header')?.values.slice(0,15)||[]])]);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature))),b=>b.toString(16).padStart(2,'0')).join('');
  if(rec.seen.includes(hash)){rec.duplicates++;await write(state);return {active:true};}
  if(state.entries.length>=MAX_COUNT){await deactivate(state,'package_limit');return {active:false};}
  const original=state.entries;
  append(state,{...result,source:'guided_navigation'});
  if(data.bytes(state.entries)>data.SESSION_LIMIT){
    state.entries=original;
    await deactivate(state,'package_limit');return {active:false};
  }
  rec.saved++;rec.seen.push(hash);rec.last=result.coverage.truncated?'truncated':'saved';
  if(result.coverage.truncated)rec.truncated++;
  try{await write(state);}
  catch(error){
    if(!/quota|bytes|memory/i.test(error.message))throw error;
    state.entries=original;
    rec.saved--;rec.seen.pop();
    if(result.coverage.truncated)rec.truncated--;
    await deactivate(state,'package_limit');
    return {active:false};
  }
  return {active:true};
}
async function dispatch(message,sender){
  const state=await read();
  const popup=sender.url===chrome.runtime.getURL('popup.html');
  const from= new URL(sender.url||'about:blank');
  const extPath=path=>sender.id===chrome.runtime.id&&from.protocol==='chrome-extension:'&&from.host===chrome.runtime.id&&from.pathname===path;
  const audit=extPath('/audit.html'), batchPage=extPath('/batch.html');
  if((audit||batchPage)&&message.op==='batch-start')return startBatch(message);
  if((audit||batchPage)&&message.op==='batch-stop'){
    if(runningBatch?.id===message.id)runningBatch.cancel=true;
    return {ok:true};
  }
  const auditImport=audit&&message.op==='append';
  if(!popup&&!auditImport)return processRecorder(message,sender,state);
  switch(message.op){
    case 'start':{
      if(state.recording?.active)throw i18n.fault('alreadyRecording');
      if(state.entries.length>=MAX_COUNT)throw i18n.fault('collectionFull');
      const tab=await chrome.tabs.get(message.tabId);
      if(!isStudio(tab.url))throw i18n.fault('notStudio');
      const rec={token:crypto.randomUUID(),tabId:tab.id,activity:'visited_studio_views',active:true,
        started_at:new Date().toISOString(),expires:Date.now()+MAX_MINUTES*60*1000,comments:!!message.comments,attempts:0,saved:0,truncated:0,duplicates:0,skipped:{},seen:[]};
      state.recording=rec;
      await write(state);
      try{await install(rec);await badge(rec.tabId,true);}
      catch{await deactivate(state,'permission_lost');throw i18n.fault('permissionLost');}
      break;
    }
    case 'stop':await deactivate(state,'manual');break;
    case 'batch-current':{
      const tab=await chrome.tabs.get(message.tabId).catch(()=>null);
      const scope=batch.scope(tab?.pendingUrl||tab?.url);
      if(!scope||scope.kind!=='video'||scope.id!==message.videoId)break;
      let result;
      try{result=await capture(tab.id,false,true);}catch{break;}
      if(result&&!result.fault&&result.video_id===scope.id&&!state.entries.some(e=>e.url===result.url&&e.source==='audit_current_view')){
        append(state,{...result,source:'audit_current_view'});await write(state);
      }
      break;
    }
    case 'manual':{
      const tab=await chrome.tabs.get(message.tabId);
      if(!isStudio(tab.url))throw i18n.fault('notStudio');
      const result=snapshotResult(await capture(tab.id,message.comments));
      append(state,result);await write(state);break;
    }
    case 'append':
      if(!['csv','analytics_report'].includes(message.item?.kind))throw i18n.fault('invalidType');
      append(state,message.item);await write(state);break;
    case 'remove':
      state.entries=state.entries.filter((x,i)=>message.id?x.id!==message.id:i!==message.index);
      await write(state);break;
    case 'clear':
      if(runningBatch)runningBatch.cancel=true;
      await deactivate(state,'cleared');
      state.entries=[];state.recording=null;await write(state);break;
    default:throw i18n.fault('operationError');
  }
  return {state};
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(!message?.op)return;
  serial(()=>dispatch(message,sender)).then(respond,e=>respond({error:i18n.describe(e)}));
  return true;
});
chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{
  if(!change.url && change.status!=='complete' && change.status!=='loading')return;
  void serial(async()=>{
    const state=await read(),rec=state.recording;
    if(!rec?.active||rec.tabId!==tabId)return;
    if(Date.now()>=rec.expires){await deactivate(state,'time_limit');return;}
    if((change.url||tab.pendingUrl||tab.url) && !isStudio(change.url||tab.pendingUrl||tab.url)){await deactivate(state,'left_studio');return;}
    if(change.status!=='complete')return;
    try{await install(rec);}catch{await deactivate(state,'permission_lost');}
  }).catch(()=>{});
});
chrome.tabs.onRemoved.addListener(tabId=>{
  void serial(async()=>{
    const state=await read();
    if(state.recording?.active && state.recording.tabId===tabId)await deactivate(state,'tab_closed');
  }).catch(()=>{});
});

chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local'||!changes[i18n.preferenceKey])return;
  void serial(async()=>{
    const {recording}=await read();
    if(!recording?.active)return;
    const copy=i18n.indicator(changes[i18n.preferenceKey].newValue);
    await chrome.tabs.sendMessage(recording.tabId,{op:'rec-language',token:recording.token,copy},{frameId:0}).catch(()=>{});
  }).catch(()=>{});
});

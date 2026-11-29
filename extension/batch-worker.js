'use strict';
/* This script is imported by worker.js. The job has a narrow, disposable
 * background tab and a hard deadline. User navigation is never overwritten. */
const batch=globalThis.StudioBatch;
let runningBatch=null;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function batchStatus(job){await chrome.storage.session.set({[batch.key]:job});}
async function startBatch(message){
  if(runningBatch)throw i18n.fault('batchBusy');
  if(!Number.isInteger(message.tabId)||message.tabId<0)throw i18n.fault('batchWrongTab');
  const source=await chrome.tabs.get(message.tabId).catch(()=>null);
  const scope=batch.scope(source?.pendingUrl||source?.url);
  if(!scope||scope.kind!==message.kind||(scope.kind==='video'&&scope.id!==message.video))throw i18n.fault('batchWrongTab');
  if(!await chrome.permissions.contains(batch.permission))throw i18n.fault('batchPermission');
  const started=Date.now();
  const steps=batch.plan(scope).map(step=>({...step,status:'waiting',planned_at:started}));
  const job={kind:scope.kind,entity:scope.id,video:scope.kind==='video'?scope.id:null,steps,id:crypto.randomUUID(),status:'running',started,cancel:false};
  runningBatch=job;
  try{await batchStatus(job);}catch(e){runningBatch=null;throw e;}
  void runBatch(job,source.windowId);
  return {job};
}
async function runBatch(job,windowId){
  let id,expected,leave=false;
  const deadline=job.started+25000;
  async function stillOwn(){
    if(!id)return;
    const tab=await chrome.tabs.get(id).catch(()=>null);
    if(!tab){leave=true;throw Error('tab_closed');}
    if(tab.active){leave=true;throw Error('user_took_over');}
    return tab;
  }
  async function collect(step,until,previous){
    let mismatch=null,missSince=0,best=null,lastShape='',settleStart=0;
    while(Date.now()<until&&!job.cancel){
      const tab=await stillOwn(), url=tab.pendingUrl||tab.url;
      if(!url||url==='about:blank'||(previous&&batch.same(url,previous)&&!batch.same(url,step.url))){
        await sleep(280);continue;
      }
      if(tab.status==='complete'&&!batch.same(url,step.url)){
        if(mismatch!==url){mismatch=url;missSince=Date.now();}
        if(Date.now()-missSince<550){await sleep(280);continue;}
        const actual=batch.scope(url);
        const safe=actual?.kind===job.kind&&actual.id===job.entity&&
          /^\/(?:channel|video)\/[^/]+\/analytics(?:\/|$)/.test(new URL(url).pathname);
        return {status:'redirected',reason:'unexpected_destination',safeRedirect:safe?url:null};
      }
      if(tab.status==='complete'&&batch.same(url,step.url)){
        if(step.visited_at==null){
          step.visited_at=Date.now();
          await batchStatus(job);
        }
        if(job.cancel)break;
        const result=await capture(id,false,true).catch(()=>null);
        if(result?.url&&batch.same(result.url,step.url)&&!result.fault&&
          (result.tables.length||result.accessible_visual_labels.length||result.visible_text.length>=3)){
          await stillOwn();
          if(job.cancel)break;
          const weight=r=>r.visible_text.length+r.headings.length*2+r.selected_labels.length*4+
            r.tables.reduce((n,t)=>n+t.rows.length*3,0)+r.accessible_visual_labels.length*2;
          // The browser's complete event precedes some Studio data. Stabilize
          // on the visible layout rather than live counter values.
          const shape=JSON.stringify([result.headings,result.selected_labels,result.tables.map(t=>t.rows.length),result.visible_text.length,result.accessible_visual_labels.length]);
          if(shape!==lastShape){lastShape=shape;settleStart=Date.now();}
          if(!best||weight(result)>=weight(best))best=result;
          if(Date.now()-settleStart>=1400&&weight(result)>=weight(best)){
            step.capture_completed_at=Date.now();
            return {status:result.coverage.truncated?'truncated':'saved',result};
          }
        }
      }
      await sleep(280);
    }
    if(best&&!job.cancel){
      await stillOwn();
      step.capture_completed_at=Date.now();
      best.coverage={...best.coverage,capture_readiness:'not_stable_before_timeout'};
      return {status:best.coverage.truncated?'truncated':'saved',reason:'unstable_visible_content',result:best};
    }
    return job.cancel?{status:'cancelled',reason:'user_cancelled'}:
      {status:'unavailable',reason:step.visited_at?'no_readable_content_in_time':'navigation_not_confirmed'};
  }
  try {
    for(const step of job.steps){
      if(job.cancel||Date.now()>=deadline)break;
      const previous=expected;
      if(id){
        const tab=await stillOwn();
        if(!batch.same(tab.pendingUrl||tab.url,expected)){leave=true;throw Error('background_tab_changed');}
      }else{
        id=(await chrome.tabs.create({url:'about:blank',active:false,windowId})).id;
        // Let Chrome register the disposable page before starting its navigation.
        await sleep(180);
        const init=await stillOwn(), location=init.pendingUrl||init.url;
        if(location&&location!=='about:blank'){leave=true;throw Error('background_tab_changed');}
        if(job.cancel)break;
      }
      step.status='loading';
      await batchStatus(job);
      if(job.cancel)break;
      step.navigation_requested_at=Date.now();
      await chrome.tabs.update(id,{url:step.url});expected=step.url;
      const {status,result,safeRedirect,reason}=await collect(step,Math.min(deadline,Date.now()+5300),previous);
      step.status=status;step.reason=reason||null;
      if(safeRedirect)step.redirect_path=new URL(safeRedirect).pathname;

      if(result){
        try{
          const savedId=await serial(async()=>{
            if(job.cancel)return null;
            const state=await read();
            append(state,{...result,source:'automated_visible_analytics',batch_id:job.id,batch_route:step.name});
            await write(state);return state.entries.at(-1).id;
          });
          if(savedId){
            step.snapshot_id=savedId;step.saved_at=Date.now();
            step.readable=batch.readableCounts(result);
            if(step.status==='truncated')step.reason='extension_snapshot_limit';
          }else{step.status='cancelled';step.reason='user_cancelled';}
        }catch{step.status='limit';step.reason='collection_storage_limit';job.reason='collection_storage_limit';job.cancel=true;}
      }
      step.finished_at=Date.now();
      await batchStatus(job);
      if(status==='redirected'){
        if(!safeRedirect){job.reason='redirected';break;}
        expected=safeRedirect;
      }
    }
  }catch(e){
    job.reason=['user_took_over','tab_closed','background_tab_changed'].includes(e.message)?e.message:'unavailable';
  }
  finally{
    if(id&&!leave){
      const tab=await chrome.tabs.get(id).catch(()=>null);
      if(tab&&!tab.active&&(!expected||batch.same(tab.pendingUrl||tab.url,expected)||job.reason==='redirected'))await chrome.tabs.remove(id).catch(()=>{});
    }
    job.status=job.cancel?'cancelled':'done';
    job.finished=Date.now();
    if(!job.reason && job.cancel)job.reason='user_cancelled';
    if(!job.reason && job.finished>=deadline && job.steps.some(s=>s.status==='waiting'||s.status==='loading'))job.reason='deadline';
    for(const s of job.steps){
      if(s.status==='waiting'){s.status='not_run';s.reason=job.reason||'not_attempted';}
      else if(s.status==='loading'){
        s.status=job.cancel?'cancelled':'unavailable';s.reason=job.reason||'navigation_not_confirmed';s.finished_at=job.finished;
      }
    }
    try{await batchStatus(job);}catch{/* Storage no longer available. */}finally{if(runningBatch===job)runningBatch=null;}
  }
}

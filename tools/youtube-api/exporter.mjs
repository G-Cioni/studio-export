import {SCOPES,REPORTS,CHANNEL_PARTS,UPLOAD_PARTS,VIDEO_PARTS,BULK_TYPES,DOC} from './catalog.mjs';

const DATA='https://www.googleapis.com/youtube/v3/';
const QUERY='https://youtubeanalytics.googleapis.com/v2/reports';
const REPORTING='https://youtubereporting.googleapis.com/v1/';
const DAY=86400000,PAGE=200,DATA_PAGE=50,MAX_PAGES=2000,JSON_LIMIT=16*1024*1024,MEDIA_LIMIT=32*1024*1024;
const CHANNEL=/^UC[A-Za-z0-9_-]{22}$/u;
const VIDEO=/^[A-Za-z0-9_-]{11}$/u;
const ID=/^[A-Za-z0-9_-]{1,256}$/u;

export class ExportError extends Error{
  constructor(code,http=null){super(code);this.code=code;this.http=http;}
}
const fail=(code,http)=>{throw new ExportError(code,http);};
const issue=e=>({reason:e instanceof ExportError?e.code:'operation_failed',...(e instanceof ExportError&&Number.isInteger(e.http)?{http:e.http}:{})});
const critical=e=>e instanceof ExportError&&['request_budget','authorization_expired','api_quota_exhausted','output_budget','read_only_scope_missing','network_or_timeout','temporary_api_error'].includes(e.code);
const exactDate=s=>{
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/u.test(s))return NaN;
  const t=Date.parse(s+'T00:00:00Z');
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:NaN;
};
const date=t=>new Date(t).toISOString().slice(0,10);
const inventoryPage=page=>String(page).padStart(6,'0');
const requestURL=(base,params={})=>{
  const u=new URL(base);
  for(const [k,v] of Object.entries(params))if(v!==undefined)u.searchParams.set(k,String(v));
  return u;
};
const retryable=new Set([429,500,502,503,504]);
const authToken=/^[A-Za-z0-9._~+/\-]{6,4096}={0,2}$/u;
const utf8=new TextDecoder('utf-8',{fatal:true});
const writeJSON=(sink,file,body)=>sink.put(file,Buffer.from(JSON.stringify(body,null,2)+'\n'));

function verifyEndpoint(u){
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)fail('unverified_google_endpoint');
  const {origin,pathname}=u;
  if(origin==='https://www.googleapis.com'&&/^\/youtube\/v3\/(?:channels|playlistItems|videos)$/u.test(pathname))return;
  if(origin==='https://youtubeanalytics.googleapis.com'&&pathname==='/v2/reports')return;
  if(origin==='https://youtubereporting.googleapis.com'&&(((pathname==='/v1/jobs'||pathname==='/v1/reportTypes')||/^\/v1\/jobs\/[A-Za-z0-9_-]+\/reports$/u.test(pathname))||
     /^\/v1\/media\/[A-Za-z0-9_\-/]+$/u.test(pathname)))return;
  fail('unverified_google_endpoint');
}
async function bounded(response,limit){
  const declared=Number(response.headers.get('content-length'));
  if(declared>limit)fail('response_size_limit');
  if(!response.body)return Buffer.alloc(0);
  const reader=response.body.getReader(),chunks=[];
  let length=0,done=false;
  try{
    for(;;){
      const chunk=await reader.read();
      if(chunk.done){done=true;break;}
      length+=chunk.value.byteLength;
      if(length>limit)fail('response_size_limit');
      chunks.push(Buffer.from(chunk.value));
    }
  }finally{if(!done)await reader.cancel().catch(()=>{});reader.releaseLock();}
  return Buffer.concat(chunks,length);
}
const readJSON=bytes=>{try{return JSON.parse(utf8.decode(bytes));}catch{fail('invalid_json');}};
export function client({token,fetchImpl=fetch,maxRequests=2000,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
  if(typeof token!=='string'||!authToken.test(token))fail('missing_or_invalid_bearer_token');
  if(!Number.isSafeInteger(maxRequests)||maxRequests<1||maxRequests>20000)fail('invalid_request_budget');
  let used=0;
  async function get(u,media=false){
    verifyEndpoint(u);
    for(let i=0;i<3;i++){
      if(used>=maxRequests)fail('request_budget');
      used++;
      let response;
      try{response=await fetchImpl(u,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+token,
        accept:media?'text/csv,application/octet-stream':'application/json'},signal:AbortSignal.timeout(20000)});}
      catch{if(i<2){await sleep(250*(i+1));continue;}fail('network_or_timeout');}
      if(response.ok){
        let bytes;
        try{bytes=await bounded(response,media?MEDIA_LIMIT:JSON_LIMIT);}
        catch(e){if(e instanceof ExportError)throw e;if(i<2){await sleep(250*(i+1));continue;}fail('network_or_timeout');}
        return media?bytes:{bytes,json:readJSON(bytes)};
      }
      const status=response.status;
      if(status===401){await response.body?.cancel().catch(()=>{});fail('authorization_expired',401);}
      let reasons=[];
      try{
        const parsed=readJSON(await bounded(response,32768));
        reasons=[...(parsed?.error?.errors||[]),...(parsed?.error?.details||[])].map(e=>e.reason);
      }catch{/* Response details are deliberately not retained. */}
      if(status===403 && reasons.some(r=>['dailyLimitExceeded','quotaExceeded'].includes(r)))fail('api_quota_exhausted',403);
      if(status===403 && reasons.some(r=>['ACCESS_TOKEN_SCOPE_INSUFFICIENT','insufficientPermissions'].includes(r)))fail('read_only_scope_missing',403);
      if((retryable.has(status)||status===403&&reasons.includes('rateLimitExceeded'))&&i<2){
        await sleep(Math.min(5000,Math.max(250*(i+1),1000*(Number(response.headers.get('retry-after'))||0))));continue;
      }
      fail(status===403?'scope_or_report_not_available':status===400?'query_not_supported_or_invalid':
        status===404?'resource_not_found':(retryable.has(status)?'temporary_api_error':'http_error'),status);
    }
  }
  return {get,count:()=>used,budget:maxRequests};
}
async function pages(api,endpoint,params,itemKey,apply){
  let token;const seen=new Set();
  for(let n=1;n<=MAX_PAGES;n++){
    const {bytes,json}=await api.get(requestURL(endpoint,{...params,pageToken:token}));
    const items=json?.[itemKey]??[];
    if(!Array.isArray(items))fail('unexpected_items_schema');
    await apply(items,bytes,n);
    token=json?.nextPageToken;
    if(!token)return;
    if(typeof token!=='string'||token.length>8192||seen.has(token))fail('invalid_page_cursor');
    seen.add(token);
  }
  fail('page_limit');
}
function windows(start,end,daily){
  if(!daily)return [{start,end}];
  const result=[];
  for(let t=exactDate(start),last=exactDate(end);t<=last;t+=365*DAY)result.push({start:date(t),end:date(Math.min(last,t+364*DAY))});
  return result;
}
async function runQuery(api,sink,channel,video,spec,window,desc){
  const base=video?'analytics/videos/'+video:'analytics/channel';
  const prefix=base+'/'+spec.id+'/'+window.start+'_'+window.end;
  const params={ids:'channel=='+channel,startDate:window.start,endDate:window.end,metrics:spec.metrics,
    ...(video?{filters:'video=='+video}:{}),...(spec.dimensions?{dimensions:spec.dimensions,sort:spec.dimensions,maxResults:PAGE}:{})};
  Object.assign(desc,{request:params,pages:[],rows:0,observed_day_range:null,status:'running'});
  const columnsExpected=[...spec.dimensions.split(',').filter(Boolean),...spec.metrics.split(',')];
  let layout=null,from=null,to=null;
  const pageFingerprints=new Set();
  for(let n=1;n<=MAX_PAGES;n++){
    const startIndex=spec.dimensions?1+(n-1)*PAGE:undefined;
    const {bytes,json}=await api.get(requestURL(QUERY,{...params,startIndex}));
    const header=json?.columnHeaders,rows=json?.rows??[];
    if(!Array.isArray(header)||!Array.isArray(rows)||rows.some(row=>!Array.isArray(row)||row.length!==header.length))fail('unexpected_analytics_table');
    const names=header.map(h=>h.name);
    if(new Set(names).size!==names.length||names.length!==columnsExpected.length||!columnsExpected.every(k=>names.includes(k)))fail('unexpected_analytics_columns');
    const nextLayout=JSON.stringify(header);
    if(layout&&layout!==nextLayout)fail('page_columns_changed');
    layout=nextLayout;
    if(rows.length>PAGE&&spec.dimensions||rows.length>1&&!spec.dimensions)fail('unexpected_page_size');
    if(rows.length){
      const sig=JSON.stringify(rows.at(0))+'|'+JSON.stringify(rows.at(-1))+'|'+rows.length;
      if(pageFingerprints.has(sig))fail('repeated_analytics_page');
      pageFingerprints.add(sig);
    }
    const observed=names.indexOf('day');
    if(observed!==-1)for(const row of rows){
      const day=row[observed];
      if(Number.isNaN(exactDate(day))||day<window.start||day>window.end)fail('analytics_day_outside_requested_window');
      if(!from||day<from)from=day;if(!to||day>to)to=day;
    }
    const file=prefix+'.page-'+inventoryPage(n)+'.json';
    if(rows.length||n===1){
      await sink.put(file,bytes);desc.pages.push({file,rows:rows.length,start_index:startIndex??null});
    }
    desc.rows+=rows.length;desc.observed_day_range=from?{start:from,end:to}:null;
    if(!spec.dimensions||rows.length<PAGE){desc.status=desc.rows?'retrieved':'empty_response';return;}
  }
  fail('page_limit');
}

// Verify channel_id for every CSV record without reserializing or type-converting
// the downloaded file. Handles quoted fields, embedded line breaks and BOM.
export function inspectBulkCSV(bytes,channel){
  let input;
  try{input=utf8.decode(bytes);}catch{fail('bulk_not_utf8_csv');}
  if(input.includes('\0'))fail('bulk_not_utf8_csv');
  let row=0,index=0,channelAt=-1,columns=0,value='',state=0,start=0;
  const header=[];
  const take=()=>row===0||index===channelAt;
  function field(){
    if(row===0)header.push(value);
    else if(index===channelAt&&value!==channel)fail('bulk_channel_mismatch');
    value='';index++;state=0;
  }
  function end(){
    field();
    if(!row){
      if(header.filter(x=>x==='channel_id').length!==1)fail('bulk_channel_column_missing');
      channelAt=header.indexOf('channel_id');columns=header.length;
    }else if(index!==columns)fail('bulk_csv_row_width');
    index=0;row++;
  }
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(state===2){
      if(c==='"'){
        if(input[i+1]==='"'){if(take())value+='"';i++;}
        else state=3;
      }else if(take())value+=c;
      continue;
    }
    if(c===','){field();continue;}
    if(c==='\r'||c==='\n'){
      end();
      if(c==='\r'&&input[i+1]==='\n')i++;
      start=i+1;continue;
    }
    if(c==='"'&&state===0){state=2;continue;}
    if(c==='"'||state===3)fail('bulk_invalid_csv_quote');
    if(take())value+=c;
    state=1;
  }
  if(state===2)fail('bulk_invalid_csv_quote');
  if(input.length>start)end();
  if(!row)fail('bulk_empty_file');
  return {columns:header,rows:row-1};
}
async function runBulk(api,sink,channel,ownedCount,from,to,manifest){
  const report=manifest.reporting;
  if(ownedCount!==1){report.status='not_run';report.reason='reporting_channel_not_unambiguous';return;}
  report.status='running';report.jobs=[];report.unconfigured_types=[];
  const jobs=[];
  const after=from+'T00:00:00Z',before=date(exactDate(to)+DAY)+'T00:00:00Z';
  report.requested_report_start_filter={start_inclusive:after,end_exclusive:before};
  try{
    const available=new Set();
    try{
      await pages(api,REPORTING+'reportTypes',{pageSize:50},'reportTypes',items=>{
        for(const item of items)if(BULK_TYPES.includes(item.id))available.add(item.id);
      });
      report.catalog={status:'verified',available_types:BULK_TYPES.filter(x=>available.has(x)),
        not_listed_types:BULK_TYPES.filter(x=>!available.has(x))};
    }catch(e){
      report.catalog={status:'unverified',...issue(e)};
      if(critical(e))throw e;
    }
    await pages(api,REPORTING+'jobs',{pageSize:50},'jobs',items=>jobs.push(...items));
    const relevant=jobs.filter(j=>BULK_TYPES.includes(j.reportTypeId)&&ID.test(j.id));
    report.unconfigured_types=BULK_TYPES.filter(type=>!relevant.some(job=>job.reportTypeId===type));
    if(report.catalog.status==='verified')
      report.available_but_not_scheduled=report.catalog.available_types.filter(x=>report.unconfigured_types.includes(x));
    if(!relevant.length){report.status='no_existing_supported_jobs';return;}
    for(const [i,job] of relevant.entries()){
      const result={id:job.id,report_type_id:job.reportTypeId,status:'running',files:[]};
      report.jobs.push(result);
      try{
        await pages(api,REPORTING+'jobs/'+job.id+'/reports',{pageSize:50,startTimeAtOrAfter:after,startTimeBefore:before},'reports',async items=>{
          for(const item of items){
            const desc={report_id:item.id||null,start_time:item.startTime||null,end_time:item.endTime||null,
              created_at:item.createTime||null,status:'running'};
            result.files.push(desc);
            try{
              if(!Number.isFinite(Date.parse(item.startTime))||Date.parse(item.startTime)<Date.parse(after)||Date.parse(item.startTime)>=Date.parse(before))fail('bulk_start_outside_requested_window');
              let u;try{u=new URL(item.downloadUrl);}catch{fail('unverified_bulk_download');}
              if(u.origin!=='https://youtubereporting.googleapis.com'||!u.pathname.startsWith('/v1/media/')||
                 [...u.searchParams.keys()].some(k=>k!=='alt')||u.searchParams.getAll('alt').some(v=>v!=='media'))
                fail('unverified_bulk_download');
              u.searchParams.set('alt','media');
              // No signed parameters, access tokens, or private media URLs are persisted.
              const payload=await api.get(u,true),meta=inspectBulkCSV(payload,channel);
              const file='reporting/'+job.reportTypeId+'/job-'+inventoryPage(i+1)+'.report-'+inventoryPage(result.files.length)+'.csv';
              await sink.put(file,payload);
              Object.assign(desc,{...meta,file,status:meta.rows?'retrieved':'empty_response'});
            }catch(e){Object.assign(desc,{status:'failed',...issue(e)});if(critical(e))throw e;}
          }
        });
        result.status=result.files.some(x=>x.status==='failed')?'partial':result.files.length?'retrieved':'no_files_in_window';
      }catch(e){Object.assign(result,{status:'partial',...issue(e)});if(critical(e))throw e;}
    }
    report.status=report.jobs.some(j=>j.status==='partial')||report.unconfigured_types.length?'partial':'retrieved';
  }catch(e){Object.assign(report,{status:'partial',...issue(e)});if(critical(e))throw e;}
}

export async function exportChannel({token,channel:target,from,to,maxRequests=2000,reporting=false,fetchImpl,sleep,sink}){
  if(target!==undefined&&!CHANNEL.test(target))fail('invalid_channel_id');
  if(Number.isNaN(exactDate(from))||Number.isNaN(exactDate(to))||from>to||from<'2005-01-01'||to>date(Date.now()))fail('invalid_date_window');
  const api=client({token,maxRequests,fetchImpl,sleep});
  const manifest={schema:'studio-export/youtube-official-api-v1',channel_id:target,requested_dates:{start:from,end:to},started_at:new Date().toISOString(),
    oauth_scopes:SCOPES,sources:DOC,completeness:'unknown_beyond_configured_api_reports',
    notes:[
      'The export preserves raw successful Analytics JSON pages and raw Reporting CSVs. It never imputes blanks, privacy-suppressed, delayed or unavailable rows.',
      'Periods are requested bounds, not proof that metrics were published through the last date. Non-daily report rows cannot establish the exact dates observed.',
      'Audience rows are aggregate, may be privacy thresholded, and do not identify viewers.',
      'Do not add totals across report types, dates, filters or overlapping Reporting revisions. Daily splits preserve independent responses.',
      'Uploads deleted or not exposed by the APIs, other Studio-only data, comments, caption content and revenue are not coverage claims.'
    ],
    inventory:{uploads_pages:[],video_metadata_batches:[],discovered_count:0,verified_owned_count:0,unverified:[]},
    analytics:[],reporting:{enabled:reporting,status:reporting?'waiting':'not_requested'}
  };
  const owned=new Map(),ids=new Set(),verified=new Map();
  let stopped=null;
  try{
    await pages(api,DATA+'channels',{mine:true,maxResults:DATA_PAGE,part:CHANNEL_PARTS},'items',items=>{
      for(const item of items)if(CHANNEL.test(item.id))owned.set(item.id,item);
    });
    if(target===undefined){
      if(!owned.size)fail('no_accessible_youtube_channel');
      if(owned.size!==1)fail('multiple_channels_choose_channel');
      target=owned.keys().next().value;manifest.channel_id=target;
    }
    const channel=owned.get(target);
    if(!channel)fail('channel_not_owned_by_oauth_identity');
    const playlist=channel.contentDetails?.relatedPlaylists?.uploads;
    if(!ID.test(playlist||''))fail('uploads_playlist_unavailable');
    // Write only the requested resource, never other channels from mine=true.
    await writeJSON(sink,'data/channel.json',channel);
    manifest.inventory.channel_file='data/channel.json';
    let unverifiedIds=0;
    try{
      await pages(api,DATA+'playlistItems',{playlistId:playlist,maxResults:DATA_PAGE,part:UPLOAD_PARTS},'items',async(items,_,n)=>{
        for(const item of items){
          const a=item.contentDetails?.videoId,b=item.snippet?.resourceId?.videoId;
          if(a&&b&&a!==b||!VIDEO.test(a||b||'')){unverifiedIds++;continue;}
          ids.add(a||b);
        }
        const file='data/uploads.page-'+inventoryPage(n)+'.json';
        await writeJSON(sink,file,{items});
        manifest.inventory.uploads_pages.push({file,items:items.length});
      });
      manifest.inventory.uploads_status='retrieved';
    }catch(e){manifest.inventory.uploads_status='partial';manifest.inventory.uploads_issue=issue(e);if(critical(e))throw e;}
    manifest.inventory.uploads_unresolved_items=unverifiedIds;
    manifest.inventory.discovered_count=ids.size;
    const list=[...ids];
    for(let off=0;off<list.length;off+=DATA_PAGE){
      const requested=list.slice(off,off+DATA_PAGE),desc={requested,status:'running'};
      manifest.inventory.video_metadata_batches.push(desc);
      try{
        const {json}=await api.get(requestURL(DATA+'videos',{id:requested.join(','),part:VIDEO_PARTS}));
        if(!Array.isArray(json?.items??[]))fail('unexpected_items_schema');
        const candidates=(json.items||[]).filter(x=>requested.includes(x.id)&&x.snippet?.channelId===target);
        const file='data/videos.page-'+inventoryPage(off/DATA_PAGE+1)+'.json';
        await writeJSON(sink,file,{items:candidates});
        candidates.forEach(x=>verified.set(x.id,x));
        Object.assign(desc,{status:'retrieved',file,items:candidates.length});
      }catch(e){Object.assign(desc,{status:'failed',...issue(e)});if(critical(e))throw e;}
    }
    for(const scope of [{kind:'channel',id:null},...[...verified.keys()].map(id=>({kind:'video',id}))]){
      for(const spec of REPORTS.filter(x=>x.scopes.includes(scope.kind))){
        for(const window of windows(from,to,spec.window==='split_daily')){
          const entry={scope:scope.kind,video_id:scope.id,report:spec.id,window};
          manifest.analytics.push(entry);
          try{await runQuery(api,sink,target,scope.id,spec,window,entry);}
          catch(e){Object.assign(entry,{status:entry.pages?.length?'partial':'failed',...issue(e)});if(critical(e))throw e;}
        }
      }
    }
    if(reporting)await runBulk(api,sink,target,owned.size,from,to,manifest);
  }catch(e){
    if(!manifest.inventory.channel_file)throw e;
    stopped=issue(e);
  }
  manifest.inventory.discovered_count=ids.size;
  manifest.inventory.verified_owned_count=verified.size;
  manifest.inventory.unverified=[...ids].filter(id=>!verified.has(id));
  manifest.expected_analytics_queries=REPORTS.filter(r=>r.scopes.includes('channel')).reduce((n,r)=>n+windows(from,to,r.window==='split_daily').length,0)+
    verified.size*REPORTS.filter(r=>r.scopes.includes('video')).reduce((n,r)=>n+windows(from,to,r.window==='split_daily').length,0);
  manifest.requests={used:api.count(),limit:api.budget};
  manifest.finished_at=new Date().toISOString();
  if(stopped)manifest.stop=stopped;
  if(manifest.reporting.status==='waiting')manifest.reporting.status='not_run';
  manifest.status=stopped||manifest.inventory.uploads_status!=='retrieved'||manifest.inventory.uploads_unresolved_items||manifest.inventory.unverified.length||
    manifest.analytics.length!==manifest.expected_analytics_queries||manifest.analytics.some(x=>['partial','failed'].includes(x.status))||
    reporting&&manifest.reporting.status!=='retrieved'?'partial':'configured_requests_retrieved';
  return manifest;
}

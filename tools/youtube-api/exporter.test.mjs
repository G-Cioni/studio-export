import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readdir,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeLocalExport} from './cli.mjs';
import {exportChannel,inspectBulkCSV,client} from './exporter.mjs';

const channel='UCaBcDeFgHiJkLmNoPqRsTuV',other='UC'+'Z'.repeat(22);
const token='synthetic-OAuth-token-not-valid-test-only';
const video='AbCdEf123_0',second='Z987yXW-vuT',stale='AAAAAbbbbbb';
const from='2025-01-01',to='2026-01-02', playlist='UUAaBbCcDdeefGgHhIiJjKk';
const bytes=s=>Buffer.from(s);
const object=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const media=report=>'https://youtubereporting.googleapis.com/v1/media/channel/job/'+report+'?alt=media';
const resource=(id=channel)=>({id,snippet:{title:id===channel?'Synthetic title':'Unrequested channel title'},
  contentDetails:{relatedPlaylists:{uploads:playlist}},statistics:{viewCount:'999999999999999999999'}});
const upload=id=>({id:'playlist-record-'+id,contentDetails:{videoId:id},snippet:{resourceId:{videoId:id}}});
function fixture({multiple=false,dataMissing=false,quota=false,authFail=false,bulk=false,temporary=false}={}){
  const requests=[],files=new Map();
  const sink={put:async(file,data)=>{assert.equal(files.has(file),false);files.set(file,Buffer.from(data));}};
  let attempts=0;
  const fetchImpl=async(u,options)=>{
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.authorization,'Bearer '+token);
    assert.equal(u.searchParams.has('access_token'),false);
    requests.push({host:u.hostname,path:u.pathname,query:Object.fromEntries(u.searchParams)});
    const p=u.searchParams;
    if(u.pathname.endsWith('/channels')){
      assert.equal(p.get('mine'),'true');
      return object({items:multiple?[resource(),resource(other)]:[resource()]});
    }
    if(u.pathname.endsWith('/playlistItems')){
      assert.equal(p.get('playlistId'),playlist);
      return !p.get('pageToken')?object({nextPageToken:'test-next',items:[upload(video),upload(second)]}):object({items:[upload(video),...(dataMissing?[upload(stale)]:[])]});
    }
    if(u.pathname.endsWith('/videos')){
      assert.equal(p.get('id'),dataMissing?[video,second,stale].join(','):[video,second].join(','));
      return object({items:[{id:video,snippet:{channelId:channel,title:'Video one'}},
        {id:second,snippet:{channelId:channel,title:'Video two'}},...(dataMissing?[{id:stale,snippet:{channelId:other,title:'Foreign data must not escape'}}]:[])]});
    }
    if(u.hostname==='youtubeanalytics.googleapis.com'){
      if(authFail)return new Response('must-not-log-'+token,{status:401});
      if(quota)return new Response(JSON.stringify({error:{errors:[{reason:'quotaExceeded',message:token}]}}),{status:403});
      if(temporary&&attempts++===0)return new Response('retryable',{status:503});
      assert.equal(p.get('ids'),'channel=='+channel);
      if(p.get('filters')) assert.ok(['video=='+video,'video=='+second].includes(p.get('filters')));
      const dims=(p.get('dimensions')||'').split(',').filter(Boolean),names=[...dims,...p.get('metrics').split(',')];
      const headers=names.map((name,i)=>({name,columnType:i<dims.length?'DIMENSION':'METRIC',dataType:'STRING'}));
      if(dims[0]==='ageGroup'&&p.get('filters')==='video=='+second)return object({kind:'youtubeAnalytics#resultTable',columnHeaders:headers});
      if(dims[0]==='day'){
        const from=Date.parse(p.get('startDate')+'T00:00:00Z'),end=Date.parse(p.get('endDate')+'T00:00:00Z'),offset=+p.get('startIndex')-1;
        assert.ok(end-from<=364*86400000);
        assert.equal(p.get('sort'),'day');
        const total=Math.round((end-from)/86400000)+1;
        const rows=Array.from({length:Math.min(200,total-offset)},(_,i)=>[
          new Date(from+86400000*(offset+i)).toISOString().slice(0,10),...names.slice(1).map(()=>7)
        ]);
        return object({kind:'youtubeAnalytics#resultTable',columnHeaders:headers,rows});
      }
      if(dims[0]==='elapsedVideoTimeRatio'){
        assert.ok(p.get('filters')&&!p.get('filters').includes(','));
        assert.ok(names.includes('audienceWatchRatio')&&names.includes('totalSegmentImpressions'));
        return object({columnHeaders:headers,rows:[[.12,.95,3,1,2,40],[.55,.75,4,1,1,38]]});
      }
      if(!dims.length){
        const literal='1234567890123456789';
        return new Response('{"columnHeaders":'+JSON.stringify(headers)+',"rows":[['+[literal,...names.slice(1).map(()=>7)].join(',')+']]}');
      }
      return object({columnHeaders:headers,rows:[[...dims.map(()=> 'fixture'),...p.get('metrics').split(',').map(()=>2)]]});
    }
    assert.equal(bulk,true,'Reporting API is opt-in');
    if(u.pathname==='/v1/reportTypes'){
      if(p.has('pageToken'))return object({reportTypes:[{id:'channel_reach_combined_a1'}]});
      return object({reportTypes:[{id:'channel_reach_basic_a1'}],nextPageToken:'catalog-next'});
    }
    if(u.pathname==='/v1/jobs'){
      return object({jobs:[{id:'job1',reportTypeId:'channel_reach_basic_a1'},{id:'ignored-monetary',reportTypeId:'channel_estimated_revenue'}]});
    }
    if(u.pathname==='/v1/jobs/job1/reports'){
      assert.equal(p.get('startTimeAtOrAfter'),from+'T00:00:00Z');
      assert.equal(p.get('startTimeBefore'),'2026-01-03T00:00:00Z');
      const at={startTime:'2025-12-25T08:00:00Z',endTime:'2025-12-26T08:00:00Z',createTime:'2025-12-27T00:00:00Z'};
      return object({reports:[
        {id:'legitimate',...at,downloadUrl:media('legitimate')},
        {id:'mixed',...at,downloadUrl:media('mixed')},
        {id:'wrong-host',...at,downloadUrl:'https://evil.test/v1/media/user'},
        {id:'secret-query',...at,downloadUrl:media('secret')+'&access_token=must-not-request'}
      ]});
    }
    const row='20251225,'+(u.pathname.endsWith('mixed')?other:channel)+','+video+',91,0.12';
    return new Response('date,channel_id,video_id,video_thumbnail_impressions,video_thumbnail_impressions_ctr\r\n'+row+'\r\n');
  };
  const go=(args={})=>exportChannel({token,channel,from,to,reporting:bulk,fetchImpl,sink,sleep:async()=>{},...args});
  return {go,files,requests,fetchImpl};
}
test('all documented channel/video requests are paginated and raw Analytics is byte-preserved',async()=>{
  const {go,files,requests}=fixture({temporary:true});
  const result=await go();
  assert.equal(result.status,'configured_requests_retrieved');
  assert.equal(result.inventory.discovered_count,2);
  assert.equal(result.inventory.verified_owned_count,2);
  assert.equal(result.expected_analytics_queries,26);
  assert.equal(result.analytics.length,26);
  const daily=result.analytics.filter(x=>x.scope==='channel'&&x.report==='daily');
  assert.deepEqual(daily.map(x=>x.pages.map(p=>p.rows)),[[200,165],[2]]);
  assert.deepEqual(daily[0].observed_day_range,{start:'2025-01-01',end:'2025-12-31'});
  assert.equal(result.analytics.find(x=>x.video_id===second&&x.report==='demographics').status,'empty_response');
  assert.ok(files.get(result.analytics[0].pages[0].file).includes('1234567890123456789'));
  assert.ok(!JSON.stringify(result).includes(token));
  assert.ok([...files.values()].every(x=>!x.includes(token)));
  assert.equal(requests.some(x=>x.host==='youtubereporting.googleapis.com'),false);
});
test('missing or foreign video metadata is reported, never used to query video analytics',async()=>{
  const {go,files,requests}=fixture({dataMissing:true});
  const result=await go();
  assert.equal(result.status,'partial');assert.equal(result.inventory.discovered_count,3);
  assert.deepEqual(result.inventory.unverified,[stale]);
  assert.ok(![...files.values()].some(x=>x.includes('Foreign data must not escape')));
  assert.ok(!requests.some(r=>r.query.filters?.includes(stale)));
});
test('bulk raw Reach CSV stored unchanged; missing jobs, foreign rows and unsafe media links surfaced',async()=>{
  const {go,files,requests}=fixture({bulk:true});
  const result=await go();
  assert.equal(result.status,'partial');
  assert.equal(result.reporting.status,'partial');
  assert.ok(result.reporting.unconfigured_types.includes('channel_reach_combined_a1'));
  assert.equal(result.reporting.catalog.status,'verified');
  assert.deepEqual(result.reporting.available_but_not_scheduled,['channel_reach_combined_a1']);
  assert.ok(result.reporting.catalog.available_types.includes('channel_reach_basic_a1'));
  const [valid,mixed,external,secret]=result.reporting.jobs[0].files;
  assert.equal(valid.status,'retrieved');
  assert.equal(valid.rows,1);
  assert.ok(files.get(valid.file).includes('video_thumbnail_impressions,video_thumbnail_impressions_ctr\r\n'));
  assert.equal(mixed.reason,'bulk_channel_mismatch');
  assert.equal(external.reason,'unverified_bulk_download');
  assert.equal(secret.reason,'unverified_bulk_download');
  assert.ok(!JSON.stringify(result).includes('downloadUrl'));
  assert.ok(!requests.some(r=>r.host==='evil.test'||r.path.includes('/ignored-monetary')||r.path.endsWith('/secret')));
});
test('foreign channel OAuth stops before writing or reading any other resource',async()=>{
  const {go,files,requests}=fixture();
  await assert.rejects(()=>go({channel:other}),{code:'channel_not_owned_by_oauth_identity'});
  assert.equal(files.size,0);assert.equal(requests.length,1);
});
test('bulk default channel is not assumed for a token listing multiple channels',async()=>{
  const {go,files,requests}=fixture({multiple:true,bulk:true});
  const result=await go();
  assert.equal(result.reporting.reason,'reporting_channel_not_unambiguous');
  assert.ok(!requests.some(r=>r.host==='youtubereporting.googleapis.com'));
  assert.ok(!files.get('data/channel.json').includes('Unrequested channel title'));
});
test('request budget, revoked tokens and API quota stop cleanly with traceable partial output',async()=>{
  const budget=fixture(),res=await budget.go({maxRequests:3});
  assert.deepEqual(res.requests,{used:3,limit:3});
  assert.equal(res.stop.reason,'request_budget');assert.equal(res.status,'partial');
  for(const [mode,reason] of [['authFail','authorization_expired'],['quota','api_quota_exhausted']]){
    const f=fixture({[mode]:true}),res=await f.go();
    assert.equal(res.stop.reason,reason);
    assert.equal(res.analytics.at(-1).reason,reason);
    assert.ok(!JSON.stringify(res).includes(token));
  }
});
test('bulk canonical CSV parser preserves nested quoting and excludes ambiguously scoped rows',()=>{
  assert.equal(inspectBulkCSV(bytes('\ufeffdate,channel_id,extra\r\n20250101,"'+channel+'","hi\r\nthere, \"\"ok\"\""\r\n'),channel).rows,1);
  assert.throws(()=>inspectBulkCSV(bytes('channel_id,data\n'+channel+'\n'),channel),{code:'bulk_csv_row_width'});
  assert.throws(()=>inspectBulkCSV(bytes('date,channel_id\n20250101,'+other),channel),{code:'bulk_channel_mismatch'});
  assert.throws(()=>inspectBulkCSV(bytes('date,victim\n20250101,'+channel),channel),{code:'bulk_channel_column_missing'});
});
test('official media hostname is checked before any credentials are sent',async()=>{
  let requested=0;
  const api=client({token,fetchImpl:async()=>{requested++;return object({});},sleep:async()=>{}});
  await assert.rejects(()=>api.get(new URL('https://youtubeanalytics.googleapis.com.evil.test/v2/reports')),{code:'unverified_google_endpoint'});
  await assert.rejects(()=>api.get(new URL('https://someone:y@youtubeanalytics.googleapis.com/v2/reports')),{code:'unverified_google_endpoint'});
  assert.equal(requested,0);
});
test('catalog is runnable offline without a token and exposes the official Reach sources',()=>{
  const json=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('./cli.mjs',import.meta.url)),'--catalog'],{
    encoding:'utf8',env:{...process.env,YOUTUBE_ACCESS_TOKEN:''}
  }));
  assert.ok(json.existing_bulk_types.includes('channel_reach_basic_a1'));
  assert.equal(json.scopes.length,2);
  assert.equal(json.analytics.find(x=>x.id==='retention').scopes[0],'video');
});

test('the real output writer publishes private files with manifest last and no credential copy',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'studio-export-api-test-'));
  try{
    const f=fixture();
    const {manifest,directory}=await writeLocalExport({out:dir,token,channel,from,to,fetchImpl:f.fetchImpl,sleep:async()=>{}});
    const output=await readdir(dir);
    assert.deepEqual(output,[path.basename(directory)]);
    assert.ok(manifest.output.data_bytes>0);
    if(process.platform!=='win32'){
      assert.equal((await stat(directory)).mode&0o777,0o700);
      assert.equal((await stat(path.join(directory,'manifest.json'))).mode&0o777,0o600);
    }
    const ledger=await readFile(path.join(directory,'manifest.json'),'utf8');
    assert.ok(!ledger.includes(token));
    assert.equal(JSON.parse(ledger).status,'configured_requests_retrieved');
    assert.equal(manifest.bundle.status,'written');
    const text=await readFile(path.join(directory,manifest.bundle.file),'utf8');
    assert.ok(text.includes('1234567890123456789'),'bundled raw numbers preserve precision');
    const bundle=JSON.parse(text);
    assert.equal(bundle.coverage.status,manifest.status);
    assert.equal(bundle.sources.length,manifest.analytics.flatMap(q=>q.pages||[]).length+
      manifest.inventory.uploads_pages.length+manifest.inventory.video_metadata_batches.length+1);
    assert.ok(!text.includes(token));
    assert.equal((await stat(path.join(directory,manifest.bundle.file))).mode&0o777,0o600);
    await assert.rejects(()=>writeLocalExport({out:dir,token,channel:other,from,to,fetchImpl:f.fetchImpl}),{code:'channel_not_owned_by_oauth_identity'});
    assert.deepEqual(await readdir(dir),output);
  }finally{await rm(dir,{recursive:true,force:true});}
});

'use strict';
const a=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {scope,plan,same,describeCoverage}=require('../extension/batch.js');
const origin='https://studio.youtube.com',video='AbcDef12345',channel='UCaBcDeFgHiJkLmNoPqRsTuV';
const videoUrl=origin+'/video/'+video+'/edit',channelUrl=origin+'/channel/'+channel;
a.deepEqual(plan(scope(videoUrl)).map(s=>s.name),['overview','reach','engagement','audience']);
a.deepEqual(plan(scope(channelUrl)).map(s=>s.name),['overview','content','audience']);
for(const u of ['https://www.youtube.com/watch?v='+video,origin+'@evil.test/video/'+video,origin+'/video/short/edit',origin+':8443/video/'+video])a.equal(scope(u),null);
a.equal(same(origin+'/video/'+video+'/analytics/hub_reach?noise=1',plan(scope(videoUrl))[1].url),true);
a.equal(same(origin+'/video/'+video+'/analytics/hub_audience',plan(scope(videoUrl))[1].url),false);
const started=Date.parse('2026-01-02T12:00:00Z');
const [overview,content,audience]=plan(scope(channelUrl));
const fixture={entity:channel,id:'run-test',started,finished:started+6000,status:'done',steps:[
 {...overview,status:'saved',navigation_requested_at:started+1,visited_at:started+5,capture_completed_at:started+6,saved_at:started+8,finished_at:started+9,snapshot_id:'snap1'},
 {...content,status:'unavailable',navigation_requested_at:started+10,visited_at:started+100,reason:'no_readable_content_in_time',finished_at:started+5500},
 {...audience,status:'truncated',navigation_requested_at:started+5501,visited_at:started+5504,snapshot_id:'snap2',reason:'extension_snapshot_limit'}
]};
const scopeReport=describeCoverage(fixture,[{id:'snap1',batch_id:'run-test',url:overview.url,tables:[],visible_text:['Overview','Summary','Stats']},
 {id:'snap2',batch_id:'other-run',url:audience.url,tables:[]}]);
a.equal(scopeReport.channel_data_completeness,'unknown');
a.equal(scopeReport.outcome,'finished_with_gaps');
a.deepEqual(scopeReport.counts,{planned:3,attempted:3,visited:3,saved:2,included:1,truncated:1,skipped:1});
a.equal(scopeReport.routes[0].readable.visible_text_lines,3);
a.equal(scopeReport.routes[0].readable.visible_structured_tables,0);
a.equal(scopeReport.routes[1].visited_at,'2026-01-02T12:00:00.100Z');
a.ok(scopeReport.known_gaps.some(x=>x.reason==='saved_snapshot_not_in_collection'));
a.ok(scopeReport.excluded_scopes.includes('underlying_chart_data'));
a.equal(describeCoverage({...fixture,steps:[fixture.steps[1]]},[]).outcome,'no_views_saved');
a.equal(describeCoverage({...fixture,status:'cancelled',reason:'user_cancelled',steps:[]},[]).outcome,'stopped');
a.equal(describeCoverage({...fixture,status:'cancelled',reason:'collection_storage_limit',steps:[fixture.steps[1]]},[]).outcome,'no_views_saved');
if(!process.argv.includes('--browser')){console.log('PASS fixed batch routes and scoped origin');return;}
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-batch-')),ext=path.join(tmp,'extension');
 const source=path.resolve(__dirname,'../extension');
 fs.cpSync(source,ext,{recursive:true});
 const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')));
 // The synthetic test grants the single optional origin upfront rather than
 // attempting to automate a browser permission prompt.
 fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({...manifest,optional_host_permissions:[],host_permissions:[origin+'/*']}));
 const pjs=path.join(ext,'popup.js');
 fs.writeFileSync(pjs,fs.readFileSync(pjs,'utf8').replace('{active:true,currentWindow:true}',"{url:'https://studio.youtube.com/*'}"));
 const browser=await chromium.launchPersistentContext(path.join(tmp,'profile'),{channel:'chromium',headless:true,acceptDownloads:true,
  args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
 try{
  const calls=[];
  let mode='complete';
  await browser.route(origin+'/**',r=>{
   const u=new URL(r.request().url());calls.push(u.pathname);
   const name=u.pathname.split('/').at(-1);
   const table='<table><tr><th>Metric</th><th>Value</th></tr><tr><td>Views</td><td>37</td></tr></table>';
   let html='<main><h1>'+name+'</h1>'+table+'<p>Studio fixture</p></main>';
   if(mode==='complete'&&name==='hub_overview')html='<main><h1>Studio preview</h1><p>Loading one</p><p>Loading two</p></main><script>setTimeout(()=>{document.querySelector("main").innerHTML='+JSON.stringify('<h1>Loaded overview</h1>'+table)+'},800)</script>';
   if(mode==='complete'&&name==='hub_audience')html='<main><h1>Audience</h1><p>Returning viewers</p><p>See details</p></main>';
   if(mode==='cancel'&&name==='hub_overview'||mode==='partial'&&name==='hub_content'||mode==='empty'&&name.startsWith('hub_'))
     html='<main aria-busy="true"></main>';
   if(mode==='partial'&&name==='hub_audience')html='<main><table><tr>'+'<td>x</td>'.repeat(2615)+'</tr></table></main>';
   return r.fulfill({body:html,contentType:'text/html'});
  });
  const p=browser.pages()[0], sourceTab=await browser.newPage();
  await sourceTab.goto(channelUrl);
  await p.goto('chrome://extensions');
  const id=await p.locator('extensions-item').filter({hasText:'Studio Export'}).getAttribute('id');
  const root='chrome-extension://'+id, w=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker');
  await p.goto(root+'/popup.html');
  const [batchPage]=await Promise.all([browser.waitForEvent('page'),p.locator('#channel-batch').click()]);
  batchPage.on('pageerror',e=>console.error(e));
  await batchPage.getByText('Collection finished.',{exact:true}).waitFor({timeout:30000}).catch(async e=>{console.error(await batchPage.locator('main').innerText(),await w.evaluate(()=>chrome.storage.session.get('studio-export-batch-v1')));throw e;});
  a.deepEqual(await batchPage.locator('#batch-steps [data-field=status]').allTextContents(),['Saved','Saved','Saved'],JSON.stringify({calls,state:await w.evaluate(()=>chrome.storage.session.get('studio-export-batch-v1'))}));
  a.equal(sourceTab.url(),channelUrl,'original channel unchanged');
  a.equal(browser.pages().filter(x=>x.url().startsWith(origin)).length,1,'temporary tab closed');
  async function download(){
    const [d]=await Promise.all([batchPage.waitForEvent('download'),batchPage.locator('#batch-save').click()]);
    a.match(d.suggestedFilename(),/^studio-export-channel-\d{4}-.*Z\.json$/);
    return JSON.parse(fs.readFileSync(await d.path(),'utf8'));
  }
  const collected=await download();
  a.ok(collected.entries[0].headings.includes('Loaded overview'),'waits for populated analytics, not the initial shell');
  a.equal(collected.collection.counts.planned,3);
  a.equal(collected.collection.counts.visited,3);
  a.equal(collected.collection.counts.saved,3);
  a.equal(collected.collection.counts.skipped,0);
  a.equal(collected.collection.channel_data_completeness,'unknown');
  a.equal(collected.collection.outcome,'visible_routes_saved');
  a.equal(collected.collection.routes[2].readable.visible_text_lines,3);
  a.equal(collected.collection.routes[2].readable.visible_structured_tables,0);
  a.deepEqual(collected.collection.routes.map(route=>route.snapshot_id),collected.entries.map(entry=>entry.id));
  for(const route of collected.collection.routes){
    for(const key of ['planned_at','navigation_requested_at','visited_at','capture_completed_at','saved_at','finished_at'])
      a.ok(Number.isFinite(Date.parse(route[key])),key);
    a.ok(route.planned_at<=route.navigation_requested_at&&route.navigation_requested_at<=route.visited_at&&route.visited_at<=route.saved_at&&route.saved_at<=route.finished_at);
  }
  await batchPage.getByText('3 text lines · No structured table',{exact:true}).waitFor();
  await batchPage.getByText(/Channel completeness is unknown/).waitFor();
  await batchPage.getByText('Not included',{exact:true}).click();
  await batchPage.getByText('Underlying chart data',{exact:true}).waitFor();

  a.equal(collected.entries.length,3);
  a.ok(collected.entries.every(e=>e.channel_id===channel&&e.source==='automated_visible_analytics'));
  a.deepEqual(calls.slice(1),plan(scope(channelUrl)).map(x=>new URL(x.url).pathname));
  mode='cancel';
  await batchPage.locator('#batch-start').click();
  await batchPage.locator('#batch-stop').waitFor();
  await batchPage.locator('#batch-stop').click();
  await batchPage.getByText('Collection stopped.',{exact:true}).waitFor();
  a.equal(await batchPage.locator('#batch-save').isVisible(),false);
  a.equal(sourceTab.url(),channelUrl);
  const snapshot=await w.evaluate(()=>chrome.storage.session.get('studio-export-v1'));
  a.equal(snapshot['studio-export-v1'].length,3);
  mode='partial';
  await batchPage.locator('#batch-start').click();
  await batchPage.getByText('Collection finished with gaps.',{exact:true}).waitFor({timeout:30000});
  const partly=await download();
  a.deepEqual(partly.collection.routes.map(r=>r.status),['saved','unavailable','truncated']);
  a.deepEqual(partly.collection.counts,{planned:3,attempted:3,visited:3,saved:2,included:2,truncated:1,skipped:1});
  a.equal(partly.collection.routes[1].reason,'no_readable_content_in_time');
  a.equal(partly.collection.routes[1].saved_at,null);
  a.equal(partly.collection.routes[2].reason,'extension_snapshot_limit');
  a.equal(partly.collection.known_gaps.length,2);
  a.equal(partly.collection.channel_data_completeness,'unknown');
  await batchPage.getByText('The route loaded, but no readable content was captured in time.',{exact:true}).waitFor();
  await p.getByLabel('Language').selectOption('it');
  await batchPage.getByText('Raccolta terminata con dati parziali.',{exact:true}).waitFor();
  await p.getByLabel('Lingua').selectOption('en');
  await sourceTab.goto(videoUrl);mode='video';
  const tab=await w.evaluate(async url=>(await chrome.tabs.query({url}))[0].id,videoUrl);
  await batchPage.goto(root+'/audit.html?video='+video+'&tab='+tab);
  await batchPage.locator('#batch-start').click();
  await batchPage.getByText('Collection finished.',{exact:true}).waitFor();
  a.equal(sourceTab.url(),videoUrl,'video editor remains untouched');
  const state=await w.evaluate(()=>chrome.storage.session.get('studio-export-v1'));
  const snapshots=state['studio-export-v1'].filter(e=>e.video_id===video);
  a.deepEqual(snapshots.map(e=>e.url),plan(scope(videoUrl)).map(e=>e.url));
  console.log('PASS Chromium: bounded collection, cancel, complete/partial coverage with timing and unknown completeness, bilingual UI, JSON linkage and source tab unchanged');
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

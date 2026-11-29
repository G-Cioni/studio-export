'use strict';
const a=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {scope,plan,same}=require('../extension/batch.js');
const origin='https://studio.youtube.com',video='AbcDef12345',channel='UCaBcDeFgHiJkLmNoPqRsTuV';
const videoUrl=origin+'/video/'+video+'/edit',channelUrl=origin+'/channel/'+channel;
a.deepEqual(plan(scope(videoUrl)).map(s=>s.name),['overview','reach','engagement','audience']);
a.deepEqual(plan(scope(channelUrl)).map(s=>s.name),['overview','content','audience']);
for(const u of ['https://www.youtube.com/watch?v='+video,origin+'@evil.test/video/'+video,origin+'/video/short/edit',origin+':8443/video/'+video])a.equal(scope(u),null);
a.equal(same(origin+'/video/'+video+'/analytics/hub_reach?noise=1',plan(scope(videoUrl))[1].url),true);
a.equal(same(origin+'/video/'+video+'/analytics/hub_audience',plan(scope(videoUrl))[1].url),false);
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
  let slow=false;
  await browser.route(origin+'/**',r=>{
   const u=new URL(r.request().url());calls.push(u.pathname);
   const name=u.pathname.split('/').at(-1);
   const html='<main><h1>'+name+'</h1><table><tr><th>Metric</th><th>Value</th></tr><tr><td>Views</td><td>37</td></tr></table><p>Studio fixture</p></main>';
   return slow&&name==='hub_overview'?r.fulfill({body:'<main aria-busy="true"></main>',contentType:'text/html'}):r.fulfill({body:html,contentType:'text/html'});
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
  a.deepEqual(await batchPage.locator('#batch-steps li').allTextContents(),['OverviewSaved','ContentSaved','AudienceSaved'],JSON.stringify({calls,state:await w.evaluate(()=>chrome.storage.session.get('studio-export-batch-v1'))}));
  a.equal(sourceTab.url(),channelUrl,'original channel unchanged');
  a.equal(browser.pages().filter(x=>x.url().startsWith(origin)).length,1,'temporary tab closed');
  const [d]=await Promise.all([batchPage.waitForEvent('download'),batchPage.locator('#batch-save').click()]);
  const collected=JSON.parse(fs.readFileSync(await d.path(),'utf8'));
  a.equal(collected.entries.length,3);
  a.ok(collected.entries.every(e=>e.channel_id===channel&&e.source==='automated_visible_analytics'));
  a.deepEqual(calls.slice(1),plan(scope(channelUrl)).map(x=>new URL(x.url).pathname));
  slow=true;
  await batchPage.locator('#batch-start').click();
  await batchPage.locator('#batch-stop').waitFor();
  await batchPage.locator('#batch-stop').click();
  await batchPage.getByText('Collection stopped.',{exact:true}).waitFor();
  a.equal(await batchPage.locator('#batch-save').isVisible(),false);
  a.equal(sourceTab.url(),channelUrl);
  const snapshot=await w.evaluate(()=>chrome.storage.session.get('studio-export-v1'));
  a.equal(snapshot['studio-export-v1'].length,3);
  await sourceTab.goto(videoUrl);slow=false;
  const tab=await w.evaluate(async url=>(await chrome.tabs.query({url}))[0].id,videoUrl);
  await batchPage.goto(root+'/audit.html?video='+video+'&tab='+tab);
  await batchPage.locator('#batch-start').click();
  await batchPage.getByText('Collection finished.',{exact:true}).waitFor();
  a.equal(sourceTab.url(),videoUrl,'video editor remains untouched');
  const state=await w.evaluate(()=>chrome.storage.session.get('studio-export-v1'));
  const snapshots=state['studio-export-v1'].filter(e=>e.video_id===video);
  a.deepEqual(snapshots.map(e=>e.url),plan(scope(videoUrl)).map(e=>e.url));
  console.log('PASS Chromium: bounded video/channel paths, explicit start/stop, no source-tab navigation, JSON, closed temporary tab and exact video scope');
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

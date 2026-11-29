/* Real Chromium extension lifecycle with mocked Studio pages. No real account. */
'use strict';
const assert=require('node:assert/strict'), path=require('node:path'), os=require('node:os'), fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=path.resolve(__dirname,'../extension');
const {csv,parseCsv}=require('../extension/data.js');
const raw=['=1+1',' +SUM(1,2)','-1','@foo','\ttext','\r\nhello'];
const cellRows=parseCsv(csv([{kind:'csv',filename:'=file.csv',header:['X'],rows:raw.map(x=>[x])}])).rows;
assert.deepEqual(cellRows.filter(r=>r[1]==='cell').map(r=>r[6]),raw.map(x=>"'"+x));
const studio='https://studio.youtube.com', cid='UCaBcDeFgHiJkLmNoPqRsTuV';
const channel=studio+'/channel/'+cid, html=(title,body)=>`<!doctype html><html lang="it"><title>${title}</title><main><h1>${title}</h1>${body}</main></html>`;
const file=fs.mkdtempSync(path.join(os.tmpdir(),'studio-recording-')),ext=path.join(file,'test-ext');
const form="=this must stay text";
const testManifest=JSON.parse(fs.readFileSync(path.join(base,'manifest.json')));
assert.deepEqual(testManifest.permissions,['activeTab','scripting','storage']);assert.ok(!testManifest.host_permissions);assert.deepEqual(testManifest.optional_host_permissions,[studio+'/*']);
fs.cpSync(base,ext,{recursive:true});
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({...testManifest,optional_host_permissions:[],host_permissions:[studio+'/*']}));
const popupJS=path.join(ext,'popup.js');
fs.writeFileSync(popupJS,fs.readFileSync(popupJS,'utf8').replaceAll('{active:true,currentWindow:true}',"{url:'https://studio.youtube.com/*'}"));
const delay=t=>new Promise(resolve=>setTimeout(resolve,t));
async function eventually(fn, timeout=15000){
  const start=Date.now();
  while(Date.now()-start<timeout){if(await fn())return;await delay(150);}
  assert.fail('Expected condition did not materialize.');
}
async function downloaded(p,id){
  const [d]=await Promise.all([p.waitForEvent('download'),p.click(id)]);
  return fs.readFileSync(await d.path(),'utf8');
}
async function run(){
  const ctx=await chromium.launchPersistentContext(path.join(file,'profile'),{channel:'chromium',headless:true,acceptDownloads:true,
    args:[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`]});
  try{
    const requestCount={};
    await ctx.route(studio+'/**',r=>{
      const name=new URL(r.request().url()).pathname.split('/').at(-1);
      requestCount[name]=(requestCount[name]||0)+1;
      const fixture=name==='analytics'
        ? html('Analytics','<button aria-pressed="true" onclick="this.textContent=\'Ultimi 90 giorni\'">Ultimi 28 giorni</button><table aria-label="Rendimento"><tr><th>Video</th><th>Valore</th></tr><tr><td>'+form+'</td><td></td></tr></table>')
        : name==='comments' ? html('Commenti','<p>comment-test-private</p>')
        : name==='settings' ? html('Impostazioni','<p>settings-test-private</p>')
        : name==='videos' ? html('Contenuti','<p>Video demo</p>')
        : name==='delayed' ? '<!doctype html><main></main><script>setTimeout(()=>{document.querySelector("main").innerHTML="<h1>Dati tardivi</h1><p>Metriche pronte</p>"},2000)</script>'
        : html('Dashboard','<p>Il tuo canale</p>');
      return r.fulfill({status:200,contentType:'text/html',body:fixture});
    });
    await ctx.route('https://example.test/**',r=>r.fulfill({status:200,contentType:'text/html',body:html('Pagina esterna','No recording here')}));
    const p=ctx.pages()[0];await p.goto('chrome://extensions');
    const id=await p.locator('extensions-item').filter({hasText:'Studio Export'}).getAttribute('id');
    const url='chrome-extension://'+id+'/popup.html';
    const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
    const read=()=>w.evaluate(async()=>chrome.storage.session.get());
    const rec=async()=>(await read())['studio-export-recording-v1'];
    const entries=async()=>(await read())['studio-export-v1']||[];
    const web=await ctx.newPage();await web.goto(channel+'/analytics?debug=do-not-export');
    assert.equal(await web.locator('[data-studio-export-indicator]').count(),0);
    await p.goto(url);await p.locator('#tools summary').click();await p.click('#record');
    await p.getByText(/Recording active|● Recording/).waitFor();
    const cdp=await ctx.newCDPSession(web);
    const badgeHas=async name=>(await cdp.send('Accessibility.getFullAXTree')).nodes.some(node=>node.name?.value===name);
    await eventually(()=>badgeHas('● Studio Export · Stop recording'));
    await p.getByLabel('Language').selectOption('it');
    await p.getByText(/Registrazione attiva/).waitFor();
    await eventually(()=>badgeHas('● Studio Export · Ferma registrazione'));
    await p.close();
    await web.bringToFront();
    await web.locator('[data-studio-export-indicator]').waitFor();
    const tabId=(await rec()).tabId;
    assert.equal(await w.evaluate(tabId=>chrome.action.getBadgeText({tabId}),tabId),'REC');
    await eventually(async()=>(await entries()).length===1);
    await web.getByText('Ultimi 28 giorni').click();
    await eventually(async()=>(await entries()).length===2);
    await web.evaluate(()=>{
      history.pushState({},'',location.pathname.replace('/analytics','/videos'));
      document.querySelector('main').innerHTML='<h1>Video caricati</h1><p>Con una navigazione SPA, senza refresh.</p>';
    });
    await eventually(async()=>(await entries()).length===3);
    assert.equal(requestCount.videos,undefined,'SPA did not request via script');

    await web.goto(channel+'/analytics/delayed');
    await eventually(async()=>(await entries()).length===4);
    assert.ok((await entries())[3].headings.includes('Dati tardivi'));
    await eventually(()=>badgeHas('● Studio Export · Ferma registrazione'));
    await web.goto(channel+'/comments');
    await eventually(async()=>(await rec()).skipped.comments_excluded===1);
    await web.goto(channel+'/settings');
    await eventually(async()=>(await rec()).skipped.unsupported===1);
    await web.goto('https://example.test/');
    await eventually(async()=>!(await rec()).active);
    assert.match((await rec()).stop_reason,/left_studio|permission_lost/);
    assert.equal(await w.evaluate(tabId=>chrome.action.getBadgeText({tabId}),tabId),'');
    assert.equal(await web.locator('[data-studio-export-indicator]').count(),0);

    const popup=await ctx.newPage();await popup.goto(url);
    const json=JSON.parse(await downloaded(popup,'#save'));
    assert.equal(json.entries.length,4);
    assert.ok(json.latest_recording.skipped_observations.comments_excluded);
    for(const hidden of ['do-not-export','settings-test-private','comment-test-private','expires','tabId','token'])
      assert.ok(!JSON.stringify(json).includes(hidden),hidden);
    assert.equal(json.entries[0].tables[0].rows[1].values[0],form);
    const csvOut=parseCsv(await downloaded(popup,'#save-csv'));
    assert.ok(csvOut.rows.some(r=>r[1]==='cell'&&r[6]==="'"+form));

    await web.goto(channel+'/comments');
    await delay(1000);
    assert.equal(await web.locator('[data-studio-export-indicator]').count(),0,'Returning to Studio does not restart recording.');
    await popup.reload();await popup.locator('#tools summary').click();await popup.locator('#comments').check();await popup.click('#record');
    await web.bringToFront();
    await eventually(async()=>(await entries()).length===5);
    assert.ok((await entries())[4].visible_text.includes('comment-test-private'));
    await web.locator('[data-studio-export-indicator]').click();
    await eventually(async()=>!(await rec()).active);
    assert.equal((await rec()).stop_reason,'manual');
    await web.locator('[data-studio-export-indicator]').waitFor({state:'detached'});
    await web.goto(channel+'/videos');await delay(1300);
    assert.equal((await entries()).length,5,'No capture after stopping.');

    await popup.reload();await popup.locator('#tools summary').click();await popup.click('#record');
    await web.close();
    await eventually(async()=>!(await rec()).active);
    assert.match((await rec()).stop_reason,/^(tab_closed|permission_lost)$/,'Chrome may revoke access before reporting tab close');
    console.log('PASS guided lifecycle: closed popup, same-route filter, history pushState, full navigation, retry, privacy skips, leaving/closing, explicit in-page stop, mixed CSV and raw JSON.');
  }finally{await ctx.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{fs.rmSync(file,{recursive:true,force:true});});

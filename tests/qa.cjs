const { chromium }=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { mkdtempSync, readFileSync,writeFileSync,cpSync,rmSync }=require('node:fs');
const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const real=path.resolve(__dirname,'../extension');
const {messages}=require('../extension/i18n.js');
assert.deepEqual(Object.keys(messages.en).sort(),Object.keys(messages.it).sort());
const {parseCsv}=require(path.join(real,'data.js'));
assert.deepEqual(parseCsv('\ufeffData;CTR;Nota\r\n2026-11-29;2,5%;"due\nrighe"\r\n2026-11-30;—;'),{delimiter:';',header:['Data','CTR','Nota'],rows:[['2026-11-29','2,5%','due\nrighe'],['2026-11-30','—','']]});
assert.deepEqual(parseCsv('A,B\n"100,tag","ha detto ""ciao"""').rows,[['100,tag','ha detto "ciao"']]);
assert.throws(()=>parseCsv('"unclosed'));
assert.throws(()=>parseCsv(''));
const manifest=JSON.parse(readFileSync(path.join(real,'manifest.json')));
assert.deepEqual(manifest.permissions,['activeTab','scripting','storage']);
assert.ok(!manifest.host_permissions && !manifest.content_scripts);
assert.deepEqual(manifest.optional_host_permissions,['https://studio.youtube.com/*']);
assert.equal(manifest.background.service_worker,'worker.js');
const root=mkdtempSync(path.join(os.tmpdir(),'studio-export-qa-'));
const testExt=path.join(root,'test-ext');
cpSync(real,testExt,{recursive:true});
writeFileSync(path.join(testExt,'manifest.json'),JSON.stringify({...manifest,optional_host_permissions:[],host_permissions:['https://studio.youtube.com/*']}));
const controller=path.join(testExt,'popup.js');
writeFileSync(controller,readFileSync(controller,'utf8').replaceAll('{active:true,currentWindow:true}',"{url:'https://studio.youtube.com/*'}"));
const studio='https://studio.youtube.com';
const cid='UCaBcDeFgHiJkLmNoPqRsTuV';
const fixture=`<!doctype html><html lang=it><title>Analytics del canale</title><body><nav>Account privato</nav><main><h1>Analytics</h1><button aria-pressed=true>Ultimi 28 giorni</button><table aria-label="Rendimento"><thead><tr><th>Video</th><th>Impressioni</th></tr></thead><tbody><tr><td>Come nasce un progetto</td><td>1.234</td></tr><tr><td>Appunti di montaggio</td><td></td></tr></tbody></table><div hidden>Should not leak</div><div id=account-menu>Another leak</div><p>demo@secret.test</p><input value="private-field"><div id=mock></div><script>document.querySelector('#mock').attachShadow({mode:'open'}).innerHTML='<p>Elemento nel DOM ombra</p>';</script></main></body></html>`;
async function opened(extension, profile){
 const c=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,acceptDownloads:true,locale:'it-IT',args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
 const p=c.pages()[0];
 await p.goto('chrome://extensions');
 const id=await p.locator('extensions-item').filter({hasText:'Studio Export'}).getAttribute('id');
 assert.ok(/^[a-p]{32}$/.test(id));
 return {c,p,id,url:`chrome-extension://${id}/popup.html`};
}
async function download(p){
 const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#save').click()]);
 assert.match(d.suggestedFilename(),/^studio-export-collection-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}Z\.json$/);
 return JSON.parse(readFileSync(await d.path(),'utf8'));
}
(async()=>{try{
 const prod=await opened(real,path.join(root,'prod'));
 try{
  await prod.p.goto(prod.url); await prod.p.getByText(/Open a video or a channel in YouTube Studio first/).waitFor();
  assert.equal(await prod.p.locator('#capture').isDisabled(),true);
  await prod.p.locator('#csv').setInputFiles({name:'analytics.csv',mimeType:'text/csv',buffer:Buffer.from('Metrica,Valore\nCTR,2.5%\nImpressioni,1234')});
  await prod.p.getByText('1 CSV added.').waitFor();
  await prod.p.reload();await prod.p.locator('#collection > summary').click();await prod.p.getByText(/analytics.csv · 2 rows/).waitFor();
  const json=await download(prod.p);
  assert.equal(json.schema,'studio-export/v1');assert.equal(json.entries[0].rows[1][1],'1234');
  assert.equal(await prod.p.locator('html').getAttribute('lang'),'en');
  await prod.p.getByLabel('Language').selectOption('it');
  await prod.p.getByRole('button',{name:'Scarica CSV'}).waitFor();
  await prod.p.reload();
  await prod.p.getByLabel('Lingua').waitFor();
  assert.equal(await prod.p.locator('html').getAttribute('lang'),'it');
  assert.equal(await prod.p.locator('#language').inputValue(),'it');
  assert.deepEqual(await prod.p.evaluate(()=>chrome.storage.local.get()),{'studio-export-language':'it'});
  await prod.p.getByLabel('Lingua').selectOption('en');
  await prod.p.getByRole('button',{name:'Download CSV'}).waitFor();
 }finally{await prod.c.close();}
 const test=await opened(testExt,path.join(root,'test'));
 try{
  await test.c.route(studio+'/**',r=>r.fulfill({status:200,contentType:'text/html',body:fixture}));
  const web=await test.c.newPage();await web.goto(studio+'/channel/'+cid+'/analytics?token=do-not-keep');
  await test.p.goto(test.url);
  await test.p.locator('#tools summary').click();
  await test.p.locator('#capture').click();
  await test.p.getByText('View added. You can switch to another report.').waitFor();
  if (process.env.EXTENSION_SCREENSHOT) {
    await test.p.locator('#csv').setInputFiles({name:'analytics-demo-28-giorni.csv',mimeType:'text/csv',buffer:Buffer.from('Metrica,Valore\nCTR,2.5%\nImpressioni,1234')});
    await test.p.getByText('1 CSV added.').waitFor();
    await test.p.setViewportSize({width:370,height:490});
    await test.p.screenshot({path:process.env.EXTENSION_SCREENSHOT,fullPage:true});
  }
  let json=await download(test.p);
  const entry=json.entries[0], encoded=JSON.stringify(entry);
  assert.equal(entry.url,studio+'/channel/'+cid+'/analytics');
  assert.equal(entry.channel_id,cid);
  assert.equal(entry.language,'it','Capture keeps the source language regardless of popup locale.');
  assert.deepEqual(entry.tables[0].rows,[{kind:'header',values:['Video','Impressioni']},{kind:'data',values:['Come nasce un progetto','1.234']},{kind:'data',values:['Appunti di montaggio','']}]);
  for(const secret of ['do-not-keep','Should not leak','Another leak','Account privato','private-field','demo@secret.test']) assert.ok(!encoded.includes(secret),secret);
  assert.ok(entry.visible_text.includes('Elemento nel DOM ombra'));
  assert.ok(entry.selected_labels.includes('Ultimi 28 giorni'));
  await web.goto(studio+'/channel/'+cid+'/comments');
  await test.p.locator('#capture').click();await test.p.getByText(/This view contains comments/).waitFor();
  await test.p.locator('#comments').check();await test.p.locator('#capture').click();await test.p.getByText(/View added/).waitFor();
  await web.goto(studio+'/channel/'+cid+'/settings');
  await test.p.locator('#capture').click();await test.p.getByText(/Open Dashboard/).waitFor();
  json=await download(test.p);assert.equal(json.entries.length,process.env.EXTENSION_SCREENSHOT ? 3 : 2);assert.equal(json.entries.at(-1).coverage.comments_enabled,true);
 }finally{await test.c.close();}
 console.log('PASS: CSV comma/semicolon, escaping and empty values, exact extension load and JSON download, real Chromium inject/extract on fixture, visible Shadow DOM, comments opt-in, account settings blocked.');
} finally {rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1)});

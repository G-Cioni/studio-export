/* All reports and video IDs in this test are synthetic. No live Studio use. */
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {inventory,product,pack,combined,packCombined,parseVideo,date}=require('../extension/video-audit.js');
const selected='AbCdEf123_0', other='Z987yXW-vuT';
const csv=(filename,header,rows)=>({id:filename,kind:'csv',filename,header,rows});
const url=id=>'https://studio.youtube.com/video/'+id+'/analytics/tab-overview';
const snap=id=>({kind:'snapshot',video_id:id,url:url(id),headings:['Titolo identico'],title:'Titolo identico',selected_labels:['Last 28 days']});
const mixed=csv('two-videos.csv',['Content','Video title','Date','Impressions','Impressions click-through rate'],[
  [selected,'Titolo identico','2026-02-01','1,200','4.5%'],[other,'Titolo identico','2026-02-01','999999','80%'],['','Total','2026-02-01','9999999','55%']
]);
assert.equal(parseVideo(selected),selected);
assert.equal(parseVideo('https://www.youtube.com/watch?v='+selected+'&foo=not-exported'),selected);
assert.equal(parseVideo('https://youtu.be/'+other),other);
for(const input of ['My video','https://evil.test/watch?v='+selected,'https://youtube.com.evil.test/watch?v='+selected,'https://evil@youtube.com/watch?v='+selected])
  assert.equal(parseVideo(input),null);
assert.equal(date('Feb 28, 2026'),'2026-02-28');
assert.equal(date('2026-02-29'),null);
assert.equal(date('02/03/2026'),null);

const retention=csv('retention.csv',['Video ID','Elapsed video time ratio','Audience retention','Start date','End date'],[
  [selected,'0.1','0.75','2026-01-01','2026-02-01'],[selected,'0.2','0.66','2026-01-01','2026-02-01']
]);
const traffic=csv('traffic.csv',['ID video','Origine del traffico','Visualizzazioni','Data'],[[selected,'Ricerca YouTube','44','2026-02-01']]);
const unlabelled=csv('without-id.csv',['Impressions','Impressions click-through rate'],[['88','5.4%']]);
const duplicate={...mixed,id:'copy',filename:'copy.csv'};
const unrelated=csv('unrecognized.csv',['Video ID','Average monthly impressions?','CTR (sponsored)'],[[selected,'60','4%']]);
const zip={id:'zip-1',kind:'analytics_report',filename:'bundle.zip',tables:[{path:'nested/Table data.csv',header:traffic.header,rows:traffic.rows}]};
const fakeSnapshot={...snap(other),url:url(selected)};
const populated=inventory([mixed,duplicate,snap(selected),snap(other),fakeSnapshot,unlabelled,retention,traffic,zip,unrelated]);
assert.deepEqual([...populated.candidates.get(selected)].sort(),['csv_video_column','studio_video_url']);
const click=product(populated,selected,'click');
assert.equal(click.sources.length,1);
assert.deepEqual(click.sources[0].rows,[mixed.rows[0]],'matching ID only; same-title other video and totals excluded');
assert.equal(click.snapshots.length,1,'route and video_id must agree');
assert.equal(click.checks.rows_excluded_by_video_id,4,'excluded two for original table, two for identical duplicate');
assert.equal(click.checks.duplicate_sources[0].duplicate_of,'S01');
assert.equal(click.checks.excluded_tables.unassigned,1);
assert.equal(click.partial,false);
assert.equal(click.choices.length,1);
assert.equal(click.sources[0].dates.kind,'observed_dates');
const assigned=new Set([click.choices[0].key]);
const explicitlyAssigned=product(populated,selected,'click',assigned);
assert.ok(explicitlyAssigned.partial);
assert.equal(explicitlyAssigned.sources[1].attribution,'user_confirmed_single_video');
assert.equal(explicitlyAssigned.checks.date_coverage,'unknown');
const bundle=pack(explicitlyAssigned,selected,'click');
assert.deepEqual(bundle.analytics_csv_tables[0].rows,[mixed.rows[0]]);
assert.ok(!JSON.stringify(bundle).includes(other));
assert.equal(bundle.video_id,selected);
assert.equal(bundle.evidence_status,'partial');
assert.equal(bundle.studio_video_context[0].visible_filter_labels[0],'Last 28 days');
assert.ok(bundle.instructions.some(n=>n.includes('Do not infer a date range')));
assert.ok(product(populated,selected,'retention').checks.required_metrics_co_present);
assert.ok(product(populated,selected,'traffic').checks.required_metrics_co_present);
assert.equal(product(populated,selected,'traffic').checks.duplicate_sources[0].path,'nested/Table data.csv');

const alone=csv('relative.csv',['Video ID','Impressions','Impressions click-through rate'],[[selected,'54','1.2%']]);
const noDates=product(inventory([snap(selected),alone]),selected,'click');
assert.equal(noDates.checks.date_coverage,'unknown','relative visible filter cannot supply report dates');
assert.equal(noDates.sources[0].dates.reason,'no_absolute_date_column');
const unpaired=csv('separate.csv',['Video ID','Date','Impressions','Impressions click-through rate'],[
  [selected,'2026-02-01','54','—'],[selected,'2026-02-02','N/A','1.4%']
]);
const separate=product(inventory([unpaired]),selected,'click');
assert.deepEqual(separate.checks.metrics.map(m=>m.source_ids.length),[1,1]);
assert.equal(separate.checks.required_metrics_co_present,false);
assert.equal(separate.partial,true);
assert.deepEqual(separate.checks.missing_required_value_rows,[{id:'S01',count:2}]);
const crossFile=product(inventory([csv('a.csv',['Video ID','Date','Impressions'],[[selected,'2026-02-01','100']]),
  csv('b.csv',['Video ID','Date','Impressions click-through rate'],[[selected,'2026-02-01','5%']])]),selected,'click');
assert.equal(crossFile.checks.required_metrics_co_present,false,'aligning dates does not synthesize rows across sources');
const wrongDates=product(inventory([mixed,csv('range.csv',alone.header.concat('Start date','End date'),[[selected,'44','3.2%','2025-01-01','2025-02-01']])]),selected,'click');
assert.equal(wrongDates.checks.date_coverage,'distinct');
assert.equal(wrongDates.partial,true);
const dupRows=product(inventory([csv('duplicate-rows.csv',mixed.header,[mixed.rows[0],mixed.rows[0]])]),selected,'click');
assert.equal(dupRows.checks.duplicate_rows[0].count,1);
assert.equal(dupRows.partial,true);
const titleOnly=product(inventory([csv('multi.csv',['Video title','Views','Traffic source'],[['a','4','Direct'],['b','6','Search']])]),selected,'traffic',new Set(['["multi.csv",0]']));
assert.equal(titleOnly.sources.length,0);
assert.equal(titleOnly.choices.length,0,'multiple video titles cannot be overridden');
const average=product(inventory([csv('averages.csv',['Video ID','Average view duration','Average percentage viewed'],[[selected,'0:30','60%']])]),selected,'retention');
assert.equal(average.checks.required_metrics_co_present,false,'averages are not retention curve data');
const range=['2026-02-01','2026-02-20'];
function curve(rows,label='Elapsed video time ratio'){
  return product(inventory([csv('curve.csv',['Video ID','Start date','End date','Audience segment',label,'Audience watch ratio'],
    rows.map(([segment,x,y,dates=range])=>[selected,...dates,segment,x,y]))]),selected,'retention');
}
assert.equal(curve([['All','0.4','80%']]).partial,true);
const multi=curve([['New','0.2','1.1'],['Returning','0.5','85%']]);
assert.equal(multi.partial,true);
assert.equal(multi.checks.retention_curves[0].groups,2);
assert.equal(curve([['All','0.2','0.8'],['All','0.5','0.75',['2026-03-01','2026-03-31']]]).checks.retention_has_two_positions,false);
const duplicates=curve([['All','0.4','80%'],['All','40%','70%']]);
assert.equal(duplicates.checks.retention_curves[0].duplicate_positions,1);
assert.equal(duplicates.partial,true);
const valid=curve([['All','0,2','120%'],['All','65%','0.75']]);
assert.deepEqual(valid.checks.retention_curves[0].best,{unit:'video_fraction',distinct_positions:2,from:.2,to:.65});
assert.equal(valid.partial,false);
const invalid=curve([['All','0.4','0.8'],['All','2','0.6'],['All','-5%','-1']]);
assert.equal(invalid.sources[0].paired_rows,1);
assert.equal(invalid.partial,true);
assert.equal(curve([['All','0:20','1.2'],['All','1:00','0.8']],'Video time').checks.retention_curves[0].best.to,60);
assert.equal(curve([['All','20','1.2'],['All','90','0.8']],'Video progress (%)').partial,false);

const ambiguous=product(inventory([csv('ambiguous.csv',['Video ID','Views','Visualizzazioni','Traffic source'],[[selected,'1','20','Search']])]),selected,'traffic');
assert.equal(ambiguous.checks.ambiguous_metric_headers[0].metric,'views');
assert.equal(ambiguous.checks.required_metrics_co_present,false);
assert.equal(product(inventory([csv('total.csv',['Video ID','Views','Traffic source'],[[selected,'20','Total']])]),selected,'traffic').checks.required_metrics_co_present,false);
const all=csv('every-question.csv',['Video ID','Start date','End date','Impressions','Impressions click-through rate','Traffic source','Views','Elapsed video time ratio','Audience watch ratio'],[
  [selected,...range,'100','4%','Search','20','.1','95%'],
  [selected,...range,'200','6%','Search','40','0.2','90%']
]);
all.rows[0][7]='0.1';
const automatic={...snap(selected),source:'automated_visible_analytics',visible_text:['Displayed reach, not CSV'],tables:[{label:'Visible overview',rows:[['8']]}]};
const autoOther={...snap(other),source:'automated_visible_analytics',visible_text:['do not include other video']};
const full=packCombined(combined(inventory([all,{...all,id:'copy'},automatic,autoOther]),selected),selected);
assert.equal(full.schema,'studio-export/video-analysis-v2');
assert.equal(full.analytics_csv_tables.length,1,'the same raw table is included only once across all three questions');
assert.deepEqual(Object.keys(full.questions),['click','retention','traffic']);
for(const q of Object.values(full.questions)){
  assert.deepEqual(q.source_ids,['S01']);
  assert.equal(q.evidence_status,'required_inputs_present');
  assert.equal(q.checks.duplicate_sources[0].duplicate_of,'S01');
  assert.ok(!Object.hasOwn(q,'rows'));
}
assert.equal(full.evidence_status,'required_inputs_present');
assert.equal(full.studio_video_context[0].capture_method,'automated_visible_analytics');
assert.deepEqual(full.studio_video_context[0].visible_text,['Displayed reach, not CSV']);
assert.equal(full.studio_video_context.length,1);
assert.ok(!JSON.stringify(full).includes('do not include other video'));
const onlyContext=packCombined(combined(inventory([automatic,{...snap(selected),source:'manual_view',visible_text:['unrelated comment']}]),selected),selected);
assert.equal(onlyContext.evidence_status,'partial','visible context cannot satisfy the CSV checklist');
assert.equal(onlyContext.analytics_csv_tables.length,0);
assert.ok(!JSON.stringify(onlyContext).includes('unrelated comment'));
console.log('PASS focused evidence: exact content/video ID, same-title separation, co-presence, dates, duplicates, traffic totals, provenance, attribution and original values.');

async function run(){
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),ext=path.resolve(__dirname,'../extension');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-video-audit-'));
  let c;
  try{
    c=await chromium.launchPersistentContext(dir,{channel:'chromium',headless:true,acceptDownloads:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
    const popup=c.pages()[0];await popup.goto('chrome://extensions');
    const id=await popup.locator('extensions-item').filter({hasText:'Studio Export'}).getAttribute('id');
    const origin='chrome-extension://'+id;
    await popup.goto(origin+'/popup.html');
    assert.equal(await popup.getByRole('link',{name:'Analyze this video'}).count(),0,'not offered outside active Studio video');
    assert.equal(await popup.locator('#tools').getAttribute('open'),null,'secondary tools closed by default');
    const page=await c.newPage();
    await page.goto(origin+'/audit.html');
    await page.getByText(/Open the video in YouTube Studio/).first().waitFor();
    assert.equal(await page.locator('form').count(),0,'no manual ID flow');
    await page.goto(origin+'/audit.html?video='+selected+'&tab=12');
    await page.getByRole('heading',{name:'Analyze this video'}).waitFor();
    await page.locator('#extra-evidence summary').click();
    await page.locator('#evidence-sources summary').click();
    assert.equal(await page.locator('#save').isDisabled(),true);
    const payload=(name,body)=>({name,mimeType:'text/csv',buffer:Buffer.from(body)});
    await page.locator('#file').setInputFiles([
      payload('two-videos.csv','Content,Video title,Date,Impressions,Impressions click-through rate\n'+selected+',Titolo identico,2026-02-01,123,4%\n'+other+',Titolo identico,2026-02-01,999999,80%'),
      payload('without-id.csv','Views,Traffic source\n4,Ricerca YouTube')
    ]);
    await page.getByText('2 files added.',{exact:true}).waitFor();
    await page.getByText('Required inputs present',{exact:true}).waitFor();
    if(process.env.AUDIT_SCREENSHOT){
      await page.setViewportSize({width:1160,height:880});
      await page.screenshot({path:process.env.AUDIT_SCREENSHOT,fullPage:true});
    }
    async function download(){
      const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);
      assert.match(d.suggestedFilename(),new RegExp('^studio-export-video-'+selected+'-.*Z[.]json$'));
      return JSON.parse(fs.readFileSync(await d.path(),'utf8'));
    }
    await page.getByRole('heading',{name:'Next: Traffic',exact:false}).waitFor();
    await page.locator('#guided').getByRole('button',{name:'Studio does not show these data'}).click();
    await page.getByRole('heading',{name:'Next: Retention',exact:false}).waitFor();
    await page.locator('#guided').getByRole('button',{name:'Studio does not show these data'}).click();
    await page.getByText('Guide finished. Some data are still missing.',{exact:true}).waitFor();
    let result=await download();
    assert.equal(result.evidence_status,'partial');
    assert.equal(result.guided_collection.click,'validated');
    assert.equal(result.guided_collection.retention,'marked_unavailable');
    assert.equal(result.questions.click.evidence_status,'required_inputs_present');
    assert.equal(result.questions.traffic.evidence_status,'partial');
    assert.equal(result.questions.retention.evidence_status,'partial');
    assert.deepEqual(result.analytics_csv_tables[0].rows,[[selected,'Titolo identico','2026-02-01','123','4%']]);
    assert.ok(!JSON.stringify(result).includes(other));
    assert.equal(await page.locator('#question-panels h3').count(),3);
    await page.getByText('1 of 3 sections have the required data').waitFor();
    const retentionCard=page.getByRole('region',{name:'Retention',exact:true});
    await retentionCard.getByText('How to fill the gaps').click();
    await retentionCard.getByText(/If Studio shows only a chart, leave this section partial/).waitFor();

    page.once('dialog',dialog=>dialog.dismiss());
    await page.getByRole('button',{name:'Assign · without-id.csv',exact:true}).click();
    result=await download();
    assert.equal(result.analytics_csv_tables.length,1,'dismissed confirmation does not include file');
    page.once('dialog',async dialog=>{assert.match(dialog.message(),new RegExp(selected));await dialog.accept();});
    await page.getByRole('button',{name:'Assign · without-id.csv',exact:true}).click();
    await page.getByText(/You confirmed the video for this table/).waitFor();
    result=await download();
    assert.equal(result.evidence_status,'partial');
    const userAssigned=result.analytics_csv_tables.find(src=>src.filename==='without-id.csv');
    assert.equal(userAssigned.attribution,'user_confirmed_single_video');
    assert.deepEqual(userAssigned.rows,[['4','Ricerca YouTube']]);

    const header='Video ID,Start date,End date,Audience segment,Elapsed video time ratio,Audience watch ratio';
    await page.locator('#file').setInputFiles([
      payload('one-point.csv',header+'\n'+selected+',2026-02-01,2026-02-20,All,0.4,120%')
    ]);
    await page.getByText('Retention needs two different valid positions in the same report, date range and segment.',{exact:true}).waitFor();
    await page.getByText(/1 distinct positions, from 40% to 40%/).waitFor();
    result=await download();
    assert.equal(result.questions.retention.evidence_status,'partial');
    assert.equal(result.analytics_csv_tables.find(src=>src.filename==='one-point.csv').rows[0].at(-1),'120%');

    const autoPage=await c.newPage();
    await autoPage.goto(origin+'/audit.html?video='+selected+'&tab=12');
    await autoPage.getByText('Selected from the active Studio video.').waitFor();
    assert.equal(await autoPage.locator('body').getAttribute('data-video-id'),selected);
    assert.equal(await autoPage.locator('#scope').count(),0);
    await autoPage.locator('#evidence-sources summary').click();
    await autoPage.evaluate(async snapshot=>{
      const key='studio-export-v1',data=(await chrome.storage.session.get(key))[key];
      await chrome.storage.session.set({[key]:[...data,snapshot]});
    },automatic);
    await autoPage.getByText(/automatically collected views are available as context only/).waitFor();
    assert.equal(await autoPage.locator('#studio-link').getAttribute('href'),url(selected));

    await popup.getByLabel('Language').selectOption('it');
    await page.getByRole('heading',{name:'Analizza questo video'}).waitFor();
    await page.locator('#quality').getByText('Dati parziali',{exact:true}).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),'it');
    await page.goto(origin+'/audit.html?video='+other+'&tab=12');
    await page.getByRole('button',{name:'Assegna · without-id.csv',exact:true}).waitFor();
    assert.equal(await page.locator('form').count(),0);
    console.log('PASS Chromium focus flow: all three questions, launch selection, live capture context, English and Italian, one scoped download, explicit confirmation and reset.');
  }finally{try{if(c)await c.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
async function testPopupScope(){
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-video-invocation-')),ext=path.join(dir,'ext');
  fs.cpSync(path.resolve(__dirname,'../extension'),ext,{recursive:true});
  const manifestPath=path.join(ext,'manifest.json'),fixture=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  fixture.host_permissions=['https://studio.youtube.com/*'];fixture.optional_host_permissions=[];
  fs.writeFileSync(manifestPath,JSON.stringify(fixture));
  const script=path.join(ext,'popup.js'),popupSrc=fs.readFileSync(script,'utf8');
  fs.writeFileSync(script,popupSrc.replace("{active:true,currentWindow:true}","{url:'https://studio.youtube.com/*'}"));
  const c=await chromium.launchPersistentContext(path.join(dir,'profile'),{channel:'chromium',headless:true,acceptDownloads:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
  try{
    await c.route('https://studio.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><main><h1>Fixture</h1></main>'}));
    const popup=c.pages()[0];await popup.goto('chrome://extensions');
    const extId=await popup.locator('extensions-item').filter({hasText:'Studio Export'}).getAttribute('id');
    const studio=await c.newPage();await studio.goto(url(selected)+'?private-param=do-not-pass');
    await popup.goto('chrome-extension://'+extId+'/popup.html');
    const link=popup.getByRole('link',{name:'Analyze this video'});
    await popup.waitForFunction(()=>document.querySelector('.audit-link')?.href.includes('video='));
    const href=new URL(await link.getAttribute('href'),'chrome-extension://'+extId+'/');
    assert.equal(href.searchParams.get('video'),selected);
    assert.match(href.searchParams.get('tab'),/^\d+$/);
    assert.equal(href.searchParams.has('private-param'),false);
    const [page]=await Promise.all([c.waitForEvent('page'),link.click()]);
    await page.getByText('Selected from the active Studio video.').waitFor();
    console.log('PASS popup Studio video instance: active video and tab propagated, unrelated URL parameters excluded.');
  }finally{try{await c.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
if(process.env.PLAYWRIGHT_MODULE || require.main===module && process.argv.includes('--browser'))
  run().then(testPopupScope).catch(e=>{console.error(e);process.exitCode=1;});

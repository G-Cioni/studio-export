/* Synthetic fixtures only. Run: node tests/reports.cjs
   Optional extension UI check: PLAYWRIGHT_MODULE=playwright node tests/reports.cjs */
'use strict';
const assert=require('node:assert/strict'), zlib=require('node:zlib'), path=require('node:path');
const {importArchive,LIMIT}=require('../extension/report.js');
const {pack}=require('../extension/data.js');
const {textError}=require('../extension/i18n.js');
function checksum(b) { let crc=-1;for(const x of b){crc^=x;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^(-(crc&1)&0xedb88320);}return (~crc)>>>0; }
function fixture(defs){
  const pieces=[], index=[];let offset=0;
  for(const d of defs){
    const name=Buffer.from(d.name), body=Buffer.from(d.body||''), method=d.method??0, flags=d.flags??0x800;
    const payload=method===8?zlib.deflateRawSync(body):body, crc=d.crc??checksum(body), size=d.size??body.length;
    const local=Buffer.alloc(30),central=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(flags,6);local.writeUInt16LE(method,8);local.writeUInt16LE(name.length,26);
    const descriptor=Buffer.alloc(flags&8?16:0);
    if(descriptor.length){descriptor.writeUInt32LE(0x08074b50);descriptor.writeUInt32LE(crc,4);descriptor.writeUInt32LE(payload.length,8);descriptor.writeUInt32LE(size,12);}
    else {local.writeUInt32LE(crc,14);local.writeUInt32LE(payload.length,18);local.writeUInt32LE(size,22);}
    central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(flags,8);central.writeUInt16LE(method,10);
    central.writeUInt32LE(crc,16);central.writeUInt32LE(payload.length,20);central.writeUInt32LE(size,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(offset,42);
    pieces.push(local,name,payload,descriptor);index.push(central,name);
    offset+=local.length+name.length+payload.length+descriptor.length;
  }
  const dir=Buffer.concat(index),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(defs.length,8);end.writeUInt16LE(defs.length,10);
  end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...pieces,dir,end]);
}
const attack='<img src=x onerror="document.documentElement.dataset.injected=1">';
const extensive=Array.from({length:612},(_,i)=>'id-'+i+';'+i).join('\n');
const valid=fixture([
  {name:'report/'},{name:'report/Table data.csv',body:'key;views\r\n'+extensive,method:8,flags:0x808},
  {name:'report/Chart data.CSV',body:Buffer.concat([Buffer.from([255,254]),Buffer.from('Date,Nota\r\n2026-01-01,"due\nrighe"','utf16le')])},
  {name:'secondo/Table data.csv',body:'title\n'+JSON.stringify(attack).replaceAll('\\"','""'),method:8},
  {name:'Totals.csv',body:'Metric,Total\nViews,0\nOptional,'},{name:'extra.txt',body:'ignored'}]);
const broken=fixture([{name:'ok.csv',body:'A\nB'}, {name:'broken.csv',body:'A\n"unfinished',method:8}]);
async function unit(){
  const ent=await importArchive(valid,'Studio.zip');assert.equal(ent.kind,'analytics_report');
  assert.equal(ent.coverage.csv_count,4);assert.equal(ent.coverage.row_count,616);
  assert.deepEqual(ent.coverage.skipped_non_csv,['extra.txt']);assert.deepEqual(ent.coverage.directories,['report/']);
  assert.deepEqual(ent.tables[0].rows[611],['id-611','611']);assert.equal(ent.tables[1].encoding,'utf-16le');
  assert.equal(ent.tables[1].rows[0][1],'due\nrighe');assert.equal(ent.tables[2].rows[0][0],attack);
  assert.deepEqual(ent.tables[3].rows,[['Views','0'],['Optional','']]);
  assert.ok(pack([ent]).source_notes.some(n=>n.includes('500')));
  assert.deepEqual((await importArchive(fixture([{name:'headers.csv',body:'A,B,C'}]),'head.zip')).tables[0].rows,[]);
  const rejected=[
    [fixture([{name:'first.csv',body:'A\nX'},{name:'Table data.csv',body:'Video,Views,Watch time\nabc,120'}]),/Table data.csv: Record CSV 2: attesi 3 campi, trovati 2/],
    [fixture([{name:'report.csv',body:'Video,Views,Watch time\nabc,120,42,7'}]),/report.csv: Record CSV 2: attesi 3 campi, trovati 4/],
    [broken,/broken.csv.*interrotto/], [Buffer.from('not a zip'),/ZIP non riconosciuto/],
    [fixture([{name:'../report.csv'}]),/Percorso/],[fixture([{name:'folder\\report.csv'}]),/Percorso/],
    [fixture([{name:'nested.zip'}]),/Nessun CSV/],
    [fixture([{name:'FOO.csv'},{name:'foo.csv'}]),/duplicato/],
    [fixture([{name:'bad.csv',body:'A\nX',crc:0}]),/CRC/],
    [fixture([{name:'bad.csv',body:Buffer.from([0xff])}]),/non leggibile/],
    [fixture([{name:'formula.csv',body:'x\0'}]),/testuale/],
    [fixture([{name:'x.csv',flags:1}]),/cifrato/],
    [fixture([{name:'x.csv',method:12}]),/Compressione/],
    [fixture([{name:'x.csv',size:LIMIT.fileBytes+1}]),/2 MiB/],
    [fixture(['a','b','c'].map(k=>({name:k+'.csv',size:LIMIT.fileBytes}))),/5 MiB/],
    [fixture([{name:'x.csv',size:0xffffffff}]),/ZIP64/],
    [fixture(Array.from({length:129},(_,i)=>({name:i+'.txt'}))),/128/],
    [Buffer.alloc(LIMIT.zipBytes+1),/6 MiB/],
    [fixture([{name:'x.csv',body:'a'.repeat(100000),method:8,size:17}]),/dimensione dichiarata/],
    [fixture([{name:'x.csv',body:',x'.repeat(200001),method:8}]),/200.000 celle/]
  ];
  for(const [input,match] of rejected) await assert.rejects(importArchive(input,'fixture.zip'),err=>match.test(textError('it',err.studioFault)));
  console.log('PASS ZIP parser: stored/deflate+descriptor, 4 CSV, 616 rows, nested paths, encoding and '+rejected.length+' negative cases.');
}
async function browser(){
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE), fs=require('node:fs'), os=require('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-report-')),ext=path.resolve(__dirname,'../extension');
 let context;
 try {
   context=await chromium.launchPersistentContext(dir,{channel:'chromium',headless:true,acceptDownloads:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext]});
   const p=context.pages()[0];await p.goto('chrome://extensions');
   const id=await p.locator('extensions-item').filter({hasText:'Studio Export'}).getAttribute('id');
   await p.goto('chrome-extension://'+id+'/popup.html');await p.getByText(/Open a video or a channel in YouTube Studio first/).waitFor();
   const attach=(name,buffer)=>p.locator('#csv').setInputFiles({name,mimeType:'application/zip',buffer});
   await attach('report.zip',valid); await p.getByText(/1 full ZIP report imported/).waitFor();
   await p.locator('#collection > summary').click();
   await p.getByText(/report.zip · 4 CSV tables · 616 rows/).click();
   await p.getByText('report/Table data.csv · 612 rows',{exact:true}).waitFor();
   await p.getByText('extra.txt · Not imported (not CSV)',{exact:true}).waitFor();
   await attach('invalid.zip',broken);await p.getByText(/broken.csv.*ended inside a quoted field/).waitFor();
   await p.getByLabel('Language').selectOption('it');
   await p.getByText(/broken.csv.*interrotto/).waitFor();
   assert.equal(await p.locator('#count').innerText(),'1');
   await p.reload(); await p.locator('#collection > summary').click(); await p.getByText(/report.zip · 4 tabelle/).waitFor();
   const [download]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);
   const parsed=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
   assert.equal(parsed.entries.length,1); assert.equal(parsed.entries[0].tables[2].rows[0][0],attack);
   assert.equal(await p.locator('#items img').count(),0);assert.equal(parsed.entries[0].coverage.row_count,616);
   console.log('PASS unmodified Chrome extension: import → inspect → reject malformed archive atomically → reload → download JSON.');
 } finally {try{if(context)await context.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}}
}
unit().then(()=>process.env.PLAYWRIGHT_MODULE?browser():undefined).catch(e=>{console.error(e);process.exitCode=1;});

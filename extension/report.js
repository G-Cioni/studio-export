/* Read only the user-selected ZIP, in memory. No filesystem extraction or remote requests. */
(() => {
  'use strict';
  const data = globalThis.StudioExport || (typeof require === 'function' && require('./data.js'));
  const LIMIT = Object.freeze({ zipBytes:6*1024*1024, members:128, fileBytes:data.FILE_LIMIT, totalCsvBytes:5*1024*1024, pathBytes:1024 });
  const fail = msg => { throw Error(msg); };
  const utf8 = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const table = Uint32Array.from({length:256},(_,i)=>{
    let n=i;
    for(let j=0;j<8;j++) n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n>>>0;
  });
  function crc32(bytes) {
    let c=0xffffffff;
    for(const b of bytes) c=table[(c^b)&255]^(c>>>8);
    return (c^0xffffffff)>>>0;
  }
  function decodeCsv(bytes) {
    const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
    let text;
    try { text=new TextDecoder(encoding,{fatal:true}).decode(bytes); } catch { fail('CSV non leggibile come UTF-8 o UTF-16 con BOM.'); }
    if(text.includes('\0')) fail('Il file non sembra un CSV testuale.');
    const report=data.parseCsv(text);
    const malformed=report.rows.findIndex(row=>row.length!==report.header.length);
    if(malformed>=0) fail(`Record CSV ${malformed+2}: attesi ${report.header.length} campi, trovati ${report.rows[malformed].length}.`);
    return {encoding,...report};
  }
  function getIndex(raw) {
    const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength), n=raw.length;
    const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true);
    function need(i,count,limit=n) { if(i<0 || i+count>limit) fail('ZIP incompleto o indice non valido.'); }
    // EOCD may have a 65,535-byte comment. Match only records ending at EOF.
    let end=-1;
    for(let i=n-22;i>=Math.max(0,n-65557);i--) {
      if(u32(i)===0x06054b50 && i+22+u16(i+20)===n) {end=i;break;}
    }
    if(end<0) fail('ZIP non riconosciuto o incompleto.');
    if(u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10)) fail('Gli ZIP suddivisi in volumi non sono supportati.');
    const count=u16(end+10), start=u32(end+16), size=u32(end+12);
    if(count===65535 || size===0xffffffff || start===0xffffffff) fail('ZIP64 non supportato. Usa lo ZIP originale del report.');
    if(count>LIMIT.members) fail('Lo ZIP supera il limite di 128 voci.');
    if(start+size!==end) fail('Indice ZIP non coerente.');
    const items=[], known=new Set(), spans=[];
    let pos=start, total=0;
    for(let k=0;k<count;k++) {
      need(pos,46,end);
      if(u32(pos)!==0x02014b50) fail('Indice ZIP danneggiato.');
      const flags=u16(pos+8), method=u16(pos+10), crc=u32(pos+16), packed=u32(pos+20), unpacked=u32(pos+24);
      const len=u16(pos+28), extra=u16(pos+30), comment=u16(pos+32), offset=u32(pos+42);
      need(pos+46,len+extra+comment,end);
      if(u16(pos+34)!==0 || [packed,unpacked,offset].includes(0xffffffff)) fail('ZIP64 o ZIP multivolume non supportato.');
      if(flags & ~0x080e) fail('ZIP cifrato o con opzioni non supportate.');
      if(!len || len>LIMIT.pathBytes) fail('Nome file ZIP vuoto o troppo lungo.');
      const nameBytes=raw.subarray(pos+46,pos+46+len);
      let path;
      try {path=utf8.decode(nameBytes);} catch {fail('I nomi dei file nello ZIP devono essere in UTF-8.');}
      const dir=path.endsWith('/'), canonical=(dir?path.slice(0,-1):path);
      if(/[\\:\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(path) || canonical.split('/').some(p=>!p||p==='.'||p==='..')) fail('Percorso non valido nello ZIP.');
      const identifier=canonical.normalize('NFC').toLowerCase();
      if(known.has(identifier)) fail('Percorso duplicato nello ZIP: '+path);
      known.add(identifier);
      if((u32(pos+38)>>>28)===10) fail('I collegamenti simbolici non sono supportati.');
      if(dir && unpacked!==0) fail('Cartella ZIP non valida.');
      need(offset,30,start);
      if(u32(offset)!==0x04034b50 || u16(offset+6)!==flags || u16(offset+8)!==method || u16(offset+26)!==len)
        fail('Intestazione locale incoerente per '+path);
      if(!(flags&8) && (u32(offset+14)!==crc || u32(offset+18)!==packed || u32(offset+22)!==unpacked))
        fail('Dimensione o CRC incoerente per '+path);
      const dataStart=offset+30+len+u16(offset+28);
      need(offset+30,dataStart-(offset+30)+packed,start);
      if(!nameBytes.every((b,i)=>raw[offset+30+i]===b)) fail('Nomi locali incoerenti nello ZIP.');
      spans.push([offset,dataStart+packed]);
      if(!dir && /\.csv$/i.test(path)) {
        if(method!==0 && method!==8) fail('Compressione non supportata per '+path);
        if(unpacked>LIMIT.fileBytes) fail(path+': limite di 2 MiB per CSV superato.');
        total+=unpacked;
        if(total>LIMIT.totalCsvBytes) fail('I CSV decompressi superano 5 MiB complessivi.');
      }
      items.push({path,dir,method,crc,packed,unpacked,dataStart});
      pos+=46+len+extra+comment;
    }
    if(pos!==end) fail('Conteggio ZIP incoerente.');
    spans.sort((a,b)=>a[0]-b[0]);
    if(spans.some(([begin],i)=>i&&begin<spans[i-1][1])) fail('Voci ZIP sovrapposte.');
    return items;
  }
  async function content(raw,m) {
    const input=raw.subarray(m.dataStart,m.dataStart+m.packed);
    let out=input;
    if(m.method===8) {
      let ds;
      try { ds=new DecompressionStream('deflate-raw'); } catch {fail('Aggiorna Chrome per aprire ZIP compressi, oppure importa i CSV estratti.');}
      const reader=new Blob([input]).stream().pipeThrough(ds).getReader();
      // Allocate only the declared size and enforce it while streaming, before any concatenation.
      out=new Uint8Array(m.unpacked);
      let used=0, finished=false;
      try {
        while(true) {
          const {done,value}=await reader.read();
          if(done) {finished=true;break;}
          if(used+value.length>out.length) fail('Il contenuto supera la dimensione dichiarata.');
          out.set(value,used);used+=value.length;
        }
        if(used!==out.length) fail('Contenuto ZIP troncato.');
      } finally { if(!finished) await reader.cancel().catch(()=>{}); reader.releaseLock(); }
    }
    if(out.length!==m.unpacked || crc32(out)!==m.crc) fail('Verifica dimensione/CRC non riuscita.');
    return out;
  }
  async function importArchive(raw,filename) {
    if(raw.byteLength>LIMIT.zipBytes) fail('Lo ZIP supera il limite di 6 MiB.');
    const input=raw instanceof Uint8Array?raw:new Uint8Array(raw);
    const members=getIndex(input), tables=[], skipped=[], directories=[];
    for(const m of members) {
      if(m.dir) {directories.push(m.path);continue;}
      if(!/\.csv$/i.test(m.path)) {skipped.push(m.path);continue;}
      try {tables.push({path:m.path,...decodeCsv(await content(input,m))});}
      catch(e) {fail(m.path+': '+e.message);}
    }
    if(!tables.length) fail('Nessun CSV nello ZIP. Se contiene altri ZIP, aprili e importa i report singolarmente.');
    return {kind:'analytics_report',filename:data.safeName(filename),imported_at:new Date().toISOString(),source:'user_selected_archive',
      coverage:{scope:'csv_files_in_selected_archive',csv_count:tables.length,row_count:tables.reduce((n,t)=>n+t.rows.length,0),
        archive_entry_count:members.length,skipped_non_csv:skipped,directories},tables};
  }
  const api={importArchive,decodeCsv,LIMIT};
  if(typeof module==='object') module.exports=api;else globalThis.StudioReports=api;
})();

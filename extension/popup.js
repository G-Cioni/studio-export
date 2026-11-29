'use strict';
const $ = id => document.getElementById(id), data = globalThis.StudioExport;
const ui = { capture:$('capture'), comments:$('comments'), csv:$('csv'), save:$('save'), clear:$('clear'), status:$('status'), items:$('items'), count:$('count'), record:$('record'), recState:$('recording-state'), saveCsv:$('save-csv') };
let entries = [], recording=null, busy = false, studio = false, activeId = null;
const stopLabel={manual:'Fermata',tab_closed:'Scheda chiusa',left_studio:'Uscita da Studio',
  permission_lost:'Accesso alla scheda terminato',time_limit:'Limite di 60 minuti',package_limit:'Pacchetto pieno',attempt_limit:'Limite di controlli'};
async function send(op,params={}){
  const result=await chrome.runtime.sendMessage({op,...params});
  if(!result || result.error)throw Error(result?.error||'Operazione non riuscita.');
  apply(result.state);
}
function apply(state){
  if(!state)return;
  entries=state.entries;recording=state.recording;redraw();
}
const hint = message => { ui.status.textContent = message; };
const studioOrigin = url => { try { return new URL(url).origin === 'https://studio.youtube.com'; } catch { return false; } };
function redraw() {
  const active=recording?.active;
  ui.capture.disabled=busy||!studio||!!active;
  ui.comments.disabled=busy||!studio||!!active;
  if(active)ui.comments.checked=recording.comments;
  ui.record.disabled=busy||(!studio&&!active);
  ui.record.textContent=active?'Ferma registrazione':'Registra mentre navighi';
  ui.record.classList.toggle('active',!!active);
  ui.recState.hidden=!recording;
  if(recording){
    const skipped=Object.values(recording.skipped).reduce((sum,n)=>sum+n,0);
    const details=[recording.skipped.unsupported&&`${recording.skipped.unsupported} non supportati`,
      recording.skipped.comments_excluded&&`${recording.skipped.comments_excluded} per i commenti esclusi`,
      recording.skipped.unavailable&&`${recording.skipped.unavailable} senza dati leggibili`].filter(Boolean);
    const state=active?'● Registrazione attiva':stopLabel[recording.stop_reason]||'Registrazione terminata';
    const recText=`${state} · ${recording.saved} ${recording.saved===1?'vista salvata':'viste salvate'}${recording.truncated?` (${recording.truncated} parziali)`:''}${skipped?` · ${skipped} controlli saltati${details.length?' ('+details.join(', ')+')':''}`:''}`;
    if(ui.recState.textContent!==recText)ui.recState.textContent=recText;
  }
  ui.csv.disabled = busy; ui.save.disabled=ui.saveCsv.disabled=busy||!entries.length; ui.clear.disabled=busy||(!entries.length&&!recording);
  ui.count.textContent = String(entries.length);
  const open=new Set([...ui.items.querySelectorAll('details[open]')].map(el=>el.dataset.item));
  ui.items.replaceChildren(...entries.map((entry,i) => {
    const li=document.createElement('li'), text=document.createElement('span'), remove=document.createElement('button');
    text.textContent=entry.kind==='analytics_report' ? `${entry.filename} · ${entry.coverage.csv_count} tabelle CSV · ${entry.coverage.row_count} righe` : entry.kind==='csv' ? `${entry.filename} · ${entry.rows.length} righe` :
      `${entry.headings[0] || entry.title || 'Vista Studio'} · ${entry.tables.reduce((n,t)=>n+t.rows.length,0)} righe in tabelle`;
    remove.textContent='Rimuovi'; remove.type='button'; remove.className='remove'; remove.disabled=busy;
    remove.setAttribute('aria-label',`Rimuovi ${i+1}: ${text.textContent}`);
    remove.onclick=()=>operation(async()=>{ await send('remove',{id:entry.id,index:i}); hint('Elemento rimosso.'); });
    if(entry.kind==='analytics_report'){
      const info=document.createElement('details'), summary=document.createElement('summary'), list=document.createElement('ul');
      info.dataset.item=entry.id||String(i);info.open=open.has(info.dataset.item);summary.append(text);list.className='report-tables';
      const row=t=>{const item=document.createElement('li');item.textContent=t;list.append(item);};
      entry.tables.forEach(t=>row(`${t.path} · ${t.rows.length} righe`));
      entry.coverage.skipped_non_csv.forEach(path=>row(`${path} · non importato (non CSV)`));
      info.append(summary,list);li.append(info,remove);
    }else li.append(text,remove);
    return li;
  }));
}
async function operation(fn) {
  if (busy) return;
  busy=true; redraw();
  try { await fn(); } catch(e) { hint(e.message || 'Operazione non riuscita.'); }
  finally { busy=false; redraw(); }
}
ui.capture.onclick=()=>operation(async()=>{
  await send('manual',{tabId:activeId,comments:ui.comments.checked});
  hint(entries.at(-1)?.coverage.truncated ? 'Vista aggiunta, ma parziale: limite dell’estensione raggiunto.' : 'Vista aggiunta. Puoi passare a un altro report.');
});
ui.record.onclick=()=>operation(async()=>{
  const active=recording?.active;
  if(active){await send('stop');hint('Registrazione fermata. Puoi scaricare le viste salvate.');}
  else {await send('start',{tabId:activeId,comments:ui.comments.checked});hint('Registrazione avviata. Puoi chiudere il popup e navigare.');}
});
ui.csv.onchange=()=>operation(async()=>{
  const files=[...ui.csv.files]; ui.csv.value='';
  let accepted=0,reports=0;const errors=[];
  for(const file of files) {
    const name=data.safeName(file.name);
    try{
      if (entries.length>=80) throw Error('pacchetto pieno (80 elementi)');
      const zipped=/\.zip$/i.test(file.name);
      if (!zipped && !/\.csv$/i.test(file.name)) throw Error('scegli uno ZIP o un CSV');
      if(file.size>(zipped?StudioReports.LIMIT.zipBytes:data.FILE_LIMIT)) throw Error(zipped?'limite ZIP: 6 MiB':'limite CSV: 2 MiB');
      const buffer=new Uint8Array(await file.arrayBuffer());
      const entry=zipped?await StudioReports.importArchive(buffer,name):
        {kind:'csv',filename:name,imported_at:new Date().toISOString(),source:'user_selected_file',...StudioReports.decodeCsv(buffer)};
      await send('append',{item:entry});
      if(zipped) reports++;else accepted++;
    }catch(e){errors.push(`${name}: ${e.message}`);}
  }
  hint([reports ? `${reports} report ZIP importati per intero. Apri il nome per vedere le tabelle.` : '', accepted ? `${accepted} CSV aggiunti.` : '', ...errors.slice(0,4), errors.length>4?'Altri file non importati.':''].filter(Boolean).join(' '));
});
function download(format){
  const payload=format==='csv'?data.csv(entries,recording):JSON.stringify(data.pack(entries,recording),null,2)+'\n';
  const blob=new Blob([payload],{type:format==='csv'?'text/csv;charset=utf-8':'application/json'});
  const href=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=href;a.download='youtube-studio-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+format;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),20000);
  hint(format.toUpperCase()+' pronto. Controlla i dati prima di condividerlo.');
}
ui.save.onclick=()=>download('json');
ui.saveCsv.onclick=()=>download('csv');
ui.clear.onclick=()=>operation(async()=>{
  if(confirm('Svuotare il pacchetto e fermare un’eventuale registrazione?')) {await send('clear');hint('Pacchetto svuotato.');}
});
async function loadState(){
  const saved=await chrome.storage.session.get([data.key,data.recKey]);
  apply({entries:saved[data.key]||[],recording:saved[data.recKey]||null});
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='session' && (changes[data.key]||changes[data.recKey]))void loadState().catch(()=>{});
});
window.addEventListener('focus',()=>{void loadState().catch(()=>{});});
operation(async()=>{
  await loadState();
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  activeId=tab?.id;studio=studioOrigin(tab?.url);
  if(!studio)hint('Per catturare una vista, apri questo popup da YouTube Studio. Qui puoi comunque importare report ZIP e CSV.');
});

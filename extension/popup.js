'use strict';
const $ = id => document.getElementById(id), data = globalThis.StudioExport;
const ui = { capture:$('capture'), comments:$('comments'), csv:$('csv'), save:$('save'), clear:$('clear'), status:$('status'), items:$('items'), count:$('count') };
const key = 'studio-export-v1';
let entries = [], busy = false, studio = false, activeId = null;
const hint = message => { ui.status.textContent = message; };
const studioOrigin = url => { try { return new URL(url).origin === 'https://studio.youtube.com'; } catch { return false; } };
function redraw() {
  ui.capture.disabled = busy || !studio; ui.comments.disabled = busy || !studio;
  ui.csv.disabled = busy; ui.save.disabled = busy || !entries.length; ui.clear.disabled = busy || !entries.length;
  ui.count.textContent = String(entries.length);
  ui.items.replaceChildren(...entries.map((entry,i) => {
    const li=document.createElement('li'), text=document.createElement('span'), remove=document.createElement('button');
    text.textContent=entry.kind==='csv' ? `${entry.filename} · ${entry.rows.length} righe` :
      `${entry.headings[0] || entry.title || 'Vista Studio'} · ${entry.tables.reduce((n,t)=>n+t.rows.length,0)} righe in tabelle`;
    remove.textContent='Rimuovi'; remove.type='button'; remove.className='remove'; remove.disabled=busy;
    remove.setAttribute('aria-label',`Rimuovi ${i+1}: ${text.textContent}`);
    remove.onclick=()=>operation(async()=>{ await persist(entries.filter((_,n)=>n!==i)); hint('Elemento rimosso.'); });
    li.append(text,remove); return li;
  }));
}
async function persist(next) {
  if (data.bytes(next) > data.SESSION_LIMIT) throw Error('Pacchetto troppo grande. Scarica quello attuale e continua in un nuovo pacchetto.');
  await chrome.storage.session.set({[key]:next}); entries=next;
}
async function operation(fn) {
  if (busy) return;
  busy=true; redraw();
  try { await fn(); } catch(e) { hint(e.message || 'Operazione non riuscita.'); }
  finally { busy=false; redraw(); }
}
ui.capture.onclick=()=>operation(async()=>{
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (tab?.id!==activeId || !studioOrigin(tab?.url)) throw Error('Apri l’estensione dalla scheda di YouTube Studio.');
  let result;
  try {
    [{result}] = await chrome.scripting.executeScript({target:{tabId:tab.id}, func: captureStudio, args:[ui.comments.checked], world:'ISOLATED'});
  } catch(e) { throw Error(e.message.replace(/^Error: /,'')); }
  if (result?.error) throw Error(result.error);
  if (!result) throw Error('Nessun dato. Ricarica Studio o aggiungi un CSV.');
  if (entries.length>=80) throw Error('Hai raggiunto 80 elementi. Scarica il pacchetto prima di continuare.');
  await persist([...entries,result]);
  hint(result.coverage.truncated ? 'Vista aggiunta, ma parziale: limite dell’estensione raggiunto.' : 'Vista aggiunta. Puoi passare a un altro report.');
});
ui.csv.onchange=()=>operation(async()=>{
  const files=[...ui.csv.files]; ui.csv.value='';
  let accepted=0;const errors=[];
  for(const file of files) {
    const name=data.safeName(file.name);
    try{
      if (entries.length>=80) throw Error('pacchetto pieno (80 elementi)');
      if (!/\.csv$/i.test(name)||file.size>data.FILE_LIMIT) throw Error('serve un CSV fino a 2 MB');
      const buffer=await file.arrayBuffer();
      const encoding=new Uint8Array(buffer,0,Math.min(buffer.byteLength,2));
      const codec=encoding[0]===255&&encoding[1]===254?'utf-16le':encoding[0]===254&&encoding[1]===255?'utf-16be':'utf-8';
      const input=new TextDecoder(codec,{fatal:true}).decode(buffer);
      if (input.includes('\0')) throw Error('il file non sembra un CSV testuale');
      await persist([...entries,{kind:'csv',filename:name,imported_at:new Date().toISOString(),source:'user_selected_file',...data.parseCsv(input)}]);
      accepted++;
    }catch(e){errors.push(`${name}: ${e.message}`);}
  }
  hint([accepted ? `${accepted} CSV aggiunti.` : '', ...errors.slice(0,4), errors.length>4?'Altri file non importati.':''].filter(Boolean).join(' '));
});
ui.save.onclick=()=>{
  const blob=new Blob([JSON.stringify(data.pack(entries),null,2)+'\n'],{type:'application/json'});
  const href=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=href;a.download='youtube-studio-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
  document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(href),20000);
  hint('JSON pronto. Controlla i dati prima di allegarlo a un’AI.');
};
ui.clear.onclick=()=>operation(async()=>{
  if (confirm('Svuotare il pacchetto non ancora scaricato?')) {await persist([]); hint('Pacchetto svuotato.');}
});
operation(async()=>{
  const saved=(await chrome.storage.session.get(key))[key];
  if(Array.isArray(saved)) entries=saved;
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  activeId=tab?.id; studio=studioOrigin(tab?.url);
  if(!studio) hint('Per catturare una vista, apri questo popup da YouTube Studio. Qui puoi comunque aggiungere i CSV.');
});

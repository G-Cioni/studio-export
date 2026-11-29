(() => {
  'use strict';
  const preferenceKey='studio-export-language';
  const normalize=language=>language==='it'?'it':'en';
  const messages={
    en:{
      language:'Language', intro:'Collect the views you visit and official reports. Download as JSON or CSV without uploading anything.',
      captureRegion:'YouTube Studio views', record:'Record while you browse', stop:'Stop recording', capture:'Add this view',
      recordHelp:'Browse this tab as usual. Studio Export saves supported views once they load, even with the popup closed.',
      comments:'Include comment views', importFile:'Import full report · ZIP or CSV',
      reportPath:'Analytics → Advanced mode → Export current view → CSV',
      coverageBefore:'In Studio:',coverageAfter:'Select the downloaded ZIP without extracting it. All CSV tables, including those in folders, stay separate. This covers the file, not the entire channel. Studio limits downloads to 500 rows.',
      current:'Current collection', downloadJson:'Download JSON', downloadCsv:'Download CSV', clear:'Clear collection',
      privacy:'On this device only. Closing Chrome clears the collection. Download it first.',
      stoppedManual:'Stopped', stoppedTab:'Tab closed', stoppedLeft:'Left Studio', stoppedPermission:'Tab access ended',
      stoppedTime:'60-minute limit', stoppedPackage:'Collection full', stoppedAttempts:'Check limit reached', stopped:'Recording ended',
      active:'● Recording', savedOne:'{0} view saved', savedMany:'{0} views saved', partialOne:'{0} partial', partialMany:'{0} partial',
      skippedOne:'{0} check skipped', skippedMany:'{0} checks skipped',
      skippedUnsupported:'{0} unsupported', skippedComments:'{0} comments excluded', skippedUnreadable:'{0} without readable data',
      tableOne:'{0} CSV table', tableMany:'{0} CSV tables', rowOne:'{0} row', rowMany:'{0} rows',
      tableRowOne:'{0} table row', tableRowMany:'{0} table rows', studioView:'Studio view',
      remove:'Remove', removeLabel:'Remove item {0}: {1}', removed:'Item removed.', skippedFile:'Not imported (not CSV)',
      addedPartial:'View added, but it was incomplete because the capture limit was reached.', added:'View added. You can switch to another report.',
      recordingStarted:'Recording started. Close the popup and browse this tab.', recordingStopped:'Recording stopped. You can download the saved views.',
      reportsOne:'{0} full ZIP report imported. Open its name to see the tables.', reportsMany:'{0} full ZIP reports imported. Open a report name to see its tables.',
      csvOne:'{0} CSV added.', csvMany:'{0} CSVs added.', otherFiles:'Other files were not imported.',
      ready:'{0} ready. Review the data before sharing it.', cleared:'Collection cleared.',
      confirmClear:'Clear the collection and stop any active recording?',
      outsideStudio:'Open this popup from YouTube Studio to capture views. You can still import ZIP and CSV reports here.',
      pageRecord:'● Studio Export · Stop recording', pageStopping:'Stopping…', pageStopFallback:'Stop from Studio Export',
      operationError:'The operation could not be completed.', preferenceError:'Language could not be saved on this device.',
      unsupportedFile:'Choose a ZIP or CSV file.', fileRead:'This file could not be read.',
      csvSize:'CSV files must be 2 MiB or smaller.', zipSize:'ZIP files must be 6 MiB or smaller.',
      collectionLarge:'The collection is too large. Download it, then start a new collection.',
      collectionFull:'The collection has reached 80 items. Download it before continuing.',
      notStudio:'Open the extension from a YouTube Studio tab.', unreadable:'The view is not readable yet. Let it load or import a CSV.',
      unsupportedView:'Open Dashboard, Content, Analytics, or a video details page.',
      commentsExcluded:'This view contains comments. Select “Include comment views” only if you want them in the export.',
      alreadyRecording:'A recording is already running. Stop it before starting another.',
      permissionLost:'This tab could not be read. Open Studio Export from the YouTube Studio tab and try again.',
      invalidType:'Unsupported item type.',
      csvCells:'A CSV may contain up to 200,000 cells.', csvQuotes:'Invalid CSV quotation marks.', csvInterrupted:'CSV ended inside a quoted field.',
      csvEmpty:'CSV is empty or has no header.', csvEncoding:'CSV must be UTF-8 or UTF-16 with a byte order mark.',
      csvNotText:'This does not appear to be a text CSV.', csvWidth:'CSV record {0}: expected {1} fields, found {2}.',
      zipIndex:'The ZIP is incomplete or its index is invalid.', zipUnrecognized:'ZIP not recognized or incomplete.',
      zipSplit:'Split ZIP archives are not supported.', zip64:'ZIP64 is not supported. Use the original report ZIP.',
      zipEntryLimit:'The ZIP may contain up to 128 entries.', zipIndexSize:'The ZIP index size is inconsistent.',
      zipDamagedIndex:'The ZIP index is damaged.', zipUnsupportedFormat:'ZIP64 or split ZIP archives are not supported.',
      zipEncrypted:'The ZIP is encrypted or uses unsupported options.', zipNameLength:'A name in the ZIP is empty or too long.',
      zipNameEncoding:'File names in the ZIP must be UTF-8.', zipInvalidPath:'Invalid path in ZIP.',
      zipDuplicate:'Duplicate path in ZIP: {0}', zipLink:'Symbolic links are not supported.', zipDirectory:'Invalid ZIP folder.',
      zipLocalHeader:'Inconsistent local header for {0}', zipLocalSize:'Inconsistent size or CRC for {0}',
      zipLocalNames:'The ZIP contains inconsistent local names.', zipCompression:'Unsupported compression for {0}',
      zipCsvSize:'{0}: the CSV is larger than 2 MiB.', zipTotalSize:'The extracted CSVs exceed 5 MiB in total.',
      zipCount:'The ZIP entry count is inconsistent.', zipOverlap:'The ZIP contains overlapping entries.',
      chromeDeflate:'Update Chrome to open compressed ZIPs, or import the extracted CSVs.',
      zipExceedsSize:'The entry is larger than its declared size.', zipTruncated:'Truncated ZIP entry.',
      zipCrc:'The size or CRC check failed.', zipDecode:'The compressed data could not be read.',
      zipNoCsv:'No CSV found in the ZIP. If it contains other ZIPs, open them and import each report separately.'
    },
    it:{
      language:'Lingua', intro:'Raccogli le viste che visiti e i report ufficiali. Scarica in JSON o CSV, senza upload.',
      captureRegion:'Viste di YouTube Studio', record:'Registra mentre navighi', stop:'Ferma registrazione', capture:'Aggiungi questa vista',
      recordHelp:'Naviga normalmente in questa scheda. Studio Export salva le viste supportate quando sono cariche, anche col popup chiuso.',
      comments:'Includi le viste Commenti', importFile:'Importa report completo · ZIP o CSV',
      reportPath:'Analytics → Modalità avanzata → Esporta vista corrente → CSV',
      coverageBefore:'In Studio:',coverageAfter:'Seleziona lo ZIP scaricato senza estrarlo. Tutte le tabelle CSV, anche nelle sottocartelle, rimangono separate. L’esportazione copre il file, non tutto il canale. Studio limita i download a 500 righe.',
      current:'Pacchetto in corso', downloadJson:'Scarica JSON', downloadCsv:'Scarica CSV', clear:'Svuota il pacchetto',
      privacy:'Solo su questo dispositivo. Chiudere Chrome svuota il pacchetto. Scaricalo prima.',
      stoppedManual:'Fermata', stoppedTab:'Scheda chiusa', stoppedLeft:'Uscita da Studio', stoppedPermission:'Accesso alla scheda terminato',
      stoppedTime:'Limite di 60 minuti', stoppedPackage:'Pacchetto pieno', stoppedAttempts:'Limite di controlli', stopped:'Registrazione terminata',
      active:'● Registrazione attiva', savedOne:'{0} vista salvata', savedMany:'{0} viste salvate', partialOne:'{0} parziale', partialMany:'{0} parziali',
      skippedOne:'{0} controllo saltato', skippedMany:'{0} controlli saltati',
      skippedUnsupported:'{0} non supportati', skippedComments:'{0} per i commenti esclusi', skippedUnreadable:'{0} senza dati leggibili',
      tableOne:'{0} tabella CSV', tableMany:'{0} tabelle CSV', rowOne:'{0} riga', rowMany:'{0} righe',
      tableRowOne:'{0} riga in tabella', tableRowMany:'{0} righe in tabella', studioView:'Vista Studio',
      remove:'Rimuovi', removeLabel:'Rimuovi elemento {0}: {1}', removed:'Elemento rimosso.', skippedFile:'Non importato (non CSV)',
      addedPartial:'Vista aggiunta, ma parziale: limite di cattura raggiunto.', added:'Vista aggiunta. Puoi passare a un altro report.',
      recordingStarted:'Registrazione avviata. Puoi chiudere il popup e navigare.', recordingStopped:'Registrazione fermata. Puoi scaricare le viste salvate.',
      reportsOne:'{0} report ZIP importato per intero. Apri il nome per vedere le tabelle.', reportsMany:'{0} report ZIP importati per intero. Apri il nome di un report per vedere le tabelle.',
      csvOne:'{0} CSV aggiunto.', csvMany:'{0} CSV aggiunti.', otherFiles:'Altri file non importati.',
      ready:'{0} pronto. Controlla i dati prima di condividerlo.', cleared:'Pacchetto svuotato.',
      confirmClear:'Svuotare il pacchetto e fermare un’eventuale registrazione?',
      outsideStudio:'Per catturare una vista, apri il popup da YouTube Studio. Qui puoi comunque importare report ZIP e CSV.',
      pageRecord:'● Studio Export · Ferma registrazione', pageStopping:'Arresto…', pageStopFallback:'Ferma da Studio Export',
      operationError:'Operazione non riuscita.', preferenceError:'Impossibile salvare la lingua su questo dispositivo.',
      unsupportedFile:'Scegli un file ZIP o CSV.', fileRead:'Non è stato possibile leggere questo file.',
      csvSize:'Il CSV supera il limite di 2 MiB.', zipSize:'Lo ZIP supera il limite di 6 MiB.',
      collectionLarge:'Pacchetto troppo grande. Scaricalo e continua in un nuovo pacchetto.',
      collectionFull:'Hai raggiunto 80 elementi. Scarica il pacchetto prima di continuare.',
      notStudio:'Apri l’estensione dalla scheda di YouTube Studio.', unreadable:'La vista non è ancora leggibile. Attendi il caricamento o importa un CSV.',
      unsupportedView:'Apri Dashboard, Contenuti, Analytics o il dettaglio di un video.',
      commentsExcluded:'La vista contiene commenti. Spunta «Includi le viste Commenti» solo se vuoi esportarli.',
      alreadyRecording:'Una registrazione è già in corso. Fermala prima di iniziarne un’altra.',
      permissionLost:'Non è stato possibile leggere questa scheda. Apri Studio Export dalla scheda di YouTube Studio e riprova.',
      invalidType:'Tipo di dato non supportato.',
      csvCells:'Il CSV supera il limite di 200.000 celle.', csvQuotes:'Virgolette CSV non valide.', csvInterrupted:'CSV interrotto dentro un campo.',
      csvEmpty:'CSV vuoto o senza intestazione.', csvEncoding:'CSV non leggibile come UTF-8 o UTF-16 con BOM.',
      csvNotText:'Il file non sembra un CSV testuale.', csvWidth:'Record CSV {0}: attesi {1} campi, trovati {2}.',
      zipIndex:'ZIP incompleto o indice non valido.', zipUnrecognized:'ZIP non riconosciuto o incompleto.',
      zipSplit:'Gli ZIP suddivisi in volumi non sono supportati.', zip64:'ZIP64 non supportato. Usa lo ZIP originale del report.',
      zipEntryLimit:'Lo ZIP supera il limite di 128 voci.', zipIndexSize:'Indice ZIP non coerente.',
      zipDamagedIndex:'Indice ZIP danneggiato.', zipUnsupportedFormat:'ZIP64 o ZIP multivolume non supportato.',
      zipEncrypted:'ZIP cifrato o con opzioni non supportate.', zipNameLength:'Nome file ZIP vuoto o troppo lungo.',
      zipNameEncoding:'I nomi dei file nello ZIP devono essere in UTF-8.', zipInvalidPath:'Percorso non valido nello ZIP.',
      zipDuplicate:'Percorso duplicato nello ZIP: {0}', zipLink:'I collegamenti simbolici non sono supportati.', zipDirectory:'Cartella ZIP non valida.',
      zipLocalHeader:'Intestazione locale incoerente per {0}', zipLocalSize:'Dimensione o CRC incoerente per {0}',
      zipLocalNames:'Nomi locali incoerenti nello ZIP.', zipCompression:'Compressione non supportata per {0}',
      zipCsvSize:'{0}: il CSV supera il limite di 2 MiB.', zipTotalSize:'I CSV decompressi superano 5 MiB complessivi.',
      chromeDeflate:'Aggiorna Chrome per aprire ZIP compressi, oppure importa i CSV estratti.',
      zipCount:'Conteggio ZIP incoerente.', zipOverlap:'Voci ZIP sovrapposte.',
      zipExceedsSize:'Il contenuto supera la dimensione dichiarata.', zipTruncated:'Contenuto ZIP troncato.',
      zipCrc:'Verifica dimensione/CRC non riuscita.', zipDecode:'Impossibile leggere il contenuto compresso.',
      zipNoCsv:'Nessun CSV nello ZIP. Se contiene altri ZIP, aprili e importa i report singolarmente.'
    }
  };
  const hasKey=key=>Object.hasOwn(messages.en,key);
  const params=(args=[])=>Array.isArray(args)?args:[];
  const format=(language,key,...args)=>(hasKey(key)?messages[normalize(language)][key]||messages.en[key]:messages.en.operationError)
    .replace(/\{(\d+)\}/g,(_,n)=>String(args[n]??''));
  const textError=(language,{key,args,file}={})=>{
    const line=format(language,key,...params(args));
    return file?`${file}: ${line}`:line;
  };
  function fault(key,...args){
    const code=hasKey(key)?key:'operationError';
    return Object.assign(new Error(format('en',code,...args)),{studioFault:{key:code,args}});
  }
  function describe(error,fallback='operationError'){
    const from=error?.studioFault;
    return from&&hasKey(from.key)?from:{key:fallback,args:[]};
  }
  function inFile(file,error,fallback){
    const info={...describe(error,fallback),file};
    return Object.assign(new Error(textError('en',info)),{studioFault:info});
  }
  const number=(language,value)=>new Intl.NumberFormat(normalize(language)).format(value);
  const plural=(language,key,n)=>format(language,key+(n===1?'One':'Many'),number(language,n));
  const indicator=language=>({
    language:normalize(language),stop:format(language,'pageRecord'),stopping:format(language,'pageStopping'),fallback:format(language,'pageStopFallback')
  });
  const api={preferenceKey,normalize,format,fault,describe,inFile,textError,number,plural,indicator,messages};
  if(typeof module==='object')module.exports=api;else globalThis.StudioI18n=api;
})();

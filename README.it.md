# Studio Export

Porta fuori i dati di YouTube Studio senza dare a un altro strumento accesso al tuo account. **JSON** per l’AI, **CSV** per un foglio di calcolo. Nessun upload.

[English](README.md) · [Scarica Studio Export](https://github.com/G-Cioni/studio-export/releases/latest) · [Esempio JSON sintetico](docs/sample-export.json)

## CLI: la via più breve per i dati grezzi

1. Configura una sola volta [il client OAuth Desktop](tools/youtube-api/README.md#run), conservando il JSON fuori dal repository.
2. Estrai lo **ZIP CLI** e avvia **studio-export.command** sul Mac (Node.js 22+). Scegli l’account YouTube su Google.
3. Dai al tuo agente **studio-export-per-ai.json**, nella nuova cartella datata sotto `~/YouTube private exports`. Di default legge gli ultimi 90 giorni e indica cosa Google non ha restituito.

Per impressioni e CTR puoi usare `--reporting` se esistono file Reach. La CLI non attiva report automaticamente. I dati restano sul dispositivo; non inserire credenziali o export nel repository.

## Chrome: piano B

## Come si usa

1. Estrai lo **ZIP Chrome**, apri `chrome://extensions` e attiva **Modalità sviluppatore**.
2. Premi **Carica estensione non pacchettizzata** e scegli la cartella **extension**.
3. Apri [YouTube Studio](https://studio.youtube.com/) e poi Studio Export. La lingua iniziale è l’inglese; puoi scegliere **Italiano** nel popup.
4. **Aggiungi questa vista** salva la pagina corrente. **Registra mentre navighi** raccoglie le viste leggibili che apri nella scheda scelta: il bollino REC ti ricorda che la registrazione è attiva. Importa anche ZIP e CSV dei report ufficiali, poi scarica un **JSON** o un **CSV**.

## Analizza un video

Apri il video in Studio e scegli **Analizza questo video**: non devi copiare l’ID. La raccolta automatica visita Panoramica, Copertura, Coinvolgimento e Pubblico in una scheda temporanea. Ottieni un unico JSON per clic, fidelizzazione e traffico. Ogni domanda indica cosa è disponibile e quali passaggi fare se mancano ancora i report ufficiali. Le viste salvate danno contesto, non i dati sottostanti ai grafici.

Vedi un [pacchetto di esempio](docs/sample-video-analysis.json). Un ID corrispondente collega il dato al video. Se il report non include l’ID, conferma la singola tabella solo se sai a quale video appartiene: il JSON conserva la provenienza. Non abbina per titolo e non invia il file a un’AI.

## Cosa raccoglie

- Le viste leggono le tabelle e il testo già mostrati da Studio. Visite troppo brevi o dati non caricati possono non entrare nella raccolta; il riepilogo distingue i controlli saltati. Nella raccolta automatica, Studio Export può visitare le pagine Analytics supportate. Per il canale raccoglie Panoramica, Contenuti e Pubblico, non l’intero account né tutti i singoli video.
- Gli ZIP salvano tutte le tabelle CSV come parti distinte del report. Se una tabella non si legge, viene rifiutato l’intero ZIP. Le 500 righe sono il limite della [singola vista esportata da YouTube](https://support.google.com/youtube/answer/9717005), non del JSON finale.
- Il JSON conserva i dati come stringhe, compresi zeri e celle vuote. Il CSV usa una riga per campo o cella e protegge i valori che un foglio di calcolo potrebbe interpretare come formule.

## Dati locali

Nessun upload, cookie, token o API privata. Per la raccolta automatica Chrome può chiederti un permesso facoltativo per YouTube Studio. La raccolta parte solo quando la avvii, in una scheda temporanea senza modificare quella originale. I commenti richiedono un consenso separato. La registrazione riguarda una sola scheda e si ferma quando esci da Studio, chiudi la scheda o raggiungi 60 minuti o 200 controlli. Salva il file prima di chiudere Chrome. Prima di condividerlo, verifica che non contenga dati che non vuoi diffondere.

### Limiti dei file

Al massimo 80 elementi e 7 MiB di JSON per raccolta, entro la quota di Chrome. Gli ZIP possono avere 128 voci, 6 MiB compressi e 5 MiB totali di CSV non compressi; 2 MiB e 200.000 celle per CSV. Non legge ZIP cifrati, ZIP64 o archivi ZIP annidati. I test utilizzano dati sintetici, non un account reale.

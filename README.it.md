# Studio Export

Porta fuori i dati di YouTube Studio senza dare a un altro strumento accesso al tuo account. **JSON** per l’AI, **CSV** per un foglio di calcolo. Nessun upload.

[English](README.md) · [Scarica ZIP per Chrome](https://github.com/G-Cioni/studio-export/releases/latest) · [Esempio JSON sintetico](docs/sample-export.json)

## Come si usa

1. Estrai lo ZIP, apri `chrome://extensions` e attiva **Modalità sviluppatore**.
2. Premi **Carica estensione non pacchettizzata** e scegli la cartella **extension**.
3. Apri [YouTube Studio](https://studio.youtube.com/) e poi Studio Export. La lingua iniziale è l’inglese; puoi scegliere **Italiano** nel popup.
4. **Aggiungi questa vista** salva la pagina corrente. **Registra mentre navighi** raccoglie le viste leggibili che apri nella scheda scelta: il bollino REC ti ricorda che la registrazione è attiva. Importa anche ZIP e CSV dei report ufficiali, poi scarica un **JSON** o un **CSV**.

## Analizza un video

Scegli un video e una domanda: clic, retention o sorgenti di traffico. Usa le viste come contesto e importa i report ufficiali per i numeri. La checklist distingue cosa hai da cosa manca. Puoi produrre un JSON mirato anche se i dati non bastano, ma i limiti sono segnalati.

Vedi un [pacchetto di esempio](docs/sample-video-analysis.json). Un ID corrispondente collega il dato al video. Se il report non include l’ID, conferma la singola tabella solo se sai a quale video appartiene: il JSON conserva la provenienza. Non abbina per titolo e non invia il file a un’AI.

## Cosa raccoglie

- Le viste leggono le tabelle e il testo già mostrati da Studio. Visite troppo brevi o dati non caricati possono non entrare nella raccolta; il riepilogo distingue i controlli saltati. Non cambia pagina da sola e non esporta un intero account.
- Gli ZIP salvano tutte le tabelle CSV come parti distinte del report. Se una tabella non si legge, viene rifiutato l’intero ZIP. Le 500 righe sono il limite della [singola vista esportata da YouTube](https://support.google.com/youtube/answer/9717005), non del JSON finale.
- Il JSON conserva i dati come stringhe, compresi zeri e celle vuote. Il CSV usa una riga per campo o cella e protegge i valori che un foglio di calcolo potrebbe interpretare come formule.

## Dati locali

Nessun upload, cookie, token o API privata. I commenti richiedono un consenso separato. La registrazione riguarda una sola scheda e si ferma quando esci da Studio, chiudi la scheda o raggiungi 60 minuti o 200 controlli. Salva il file prima di chiudere Chrome. Prima di condividerlo, verifica che non contenga dati che non vuoi diffondere.

### Limiti dei file

Al massimo 80 elementi e 7 MiB di JSON per raccolta, entro la quota di Chrome. Gli ZIP possono avere 128 voci, 6 MiB compressi e 5 MiB totali di CSV non compressi; 2 MiB e 200.000 celle per CSV. Non legge ZIP cifrati, ZIP64 o archivi ZIP annidati. I test utilizzano dati sintetici, non un account reale.

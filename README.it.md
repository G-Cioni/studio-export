# Studio Export

Dati grezzi di YouTube Analytics in un JSON locale. **La CLI è la scelta consigliata** per analizzare il canale e i video con le API ufficiali. **L’estensione Chrome è facoltativa**: serve per raccogliere ciò che vedi in Studio o usare report scaricati manualmente.

[Download CLI e Chrome](https://github.com/G-Cioni/studio-export/releases/latest) · [Configurazione Google in italiano](docs/setup.it.md) · [English](README.md)

## Primo export con la CLI

1. Configura una sola volta il [client OAuth Desktop](docs/setup.it.md). Una chiave API non basta per gli Analytics privati.
2. Estrai lo ZIP della CLI. Con **Node.js 22+**, apri `studio-export.command` sul Mac, oppure esegui `node cli.mjs`.
3. Scegli il tuo account su Google e autorizza la sola lettura. Nella nuova cartella sotto `~/YouTube private exports` trovi **`studio-export-per-ai.json`**, i file grezzi e il riepilogo di copertura `manifest.json`.

L’intervallo predefinito è di 90 giorni fino a ieri (UTC). Puoi impostarlo con `--from YYYY-MM-DD --to YYYY-MM-DD`. Il JSON unico viene creato fino a 25 MiB; oltre quel limite restano i file originali e il manifest.

## Cosa funziona e cosa manca

| Dato | Copertura |
| --- | --- |
| Canale e video | La CLI verifica il canale autorizzato, elenca i video nella playlist dei caricamenti e legge i relativi metadati. Non salva i file video, i commenti o i sottotitoli. |
| Visualizzazioni, tempo di visione, traffico e dispositivi | Report strutturati dalle API ufficiali, per le combinazioni supportate. Google può non aver ancora elaborato le date più recenti. |
| Fidelizzazione e demografia | La CLI richiede i dati aggregati supportati. Una risposta senza righe non equivale a zero; la durata media non sostituisce la curva di fidelizzazione. |
| Impressioni e CTR | `--reporting` legge i [CSV Reach](https://developers.google.com/youtube/reporting/v1/reports/channel_reports#reach) già generati. Abilitare l’API non attiva un report, e la CLI non ne crea uno automaticamente. |

**Verificato:** primo export autenticato su un canale reale autorizzato. Google ha restituito report utilizzabili, ma non tutte le sezioni avevano righe e non risultavano attivi report Reach. I test automatici usano dati sintetici, non dati di un canale reale.

## Chrome: quando usarla

Scarica lo ZIP **Chrome** dalle release. In `chrome://extensions` attiva **Modalità sviluppatore**, premi **Carica estensione non pacchettizzata** e seleziona la cartella `extension/`. Nel popup puoi scegliere **Italiano**.

- **Analizza questo video** riconosce il video aperto e guida alla raccolta per clic, fidelizzazione e traffico.
- **Esporta riepilogo del canale** visita le viste supportate: Panoramica, Contenuti e Pubblico. **Non** è un export di tutti i video o dei dati nascosti dietro i grafici.
- **Strumenti manuali** raccoglie una vista o le viste che visiti e importa CSV/ZIP scaricati da [Modalità avanzata di Studio](https://support.google.com/youtube/answer/9717005). Il limite di 500 righe riguarda il singolo report scaricato da Studio.

[Report di esempio (dati sintetici)](docs/sample-video-analysis.json) · [Riferimento tecnico CLI](tools/youtube-api/README.md)

Niente telemetria o invio a un servizio AI. Non pubblicare file OAuth, token o dati personali in issue e repository. L’estensione conserva temporaneamente la raccolta: scaricala prima di chiudere Chrome.

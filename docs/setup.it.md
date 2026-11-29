# Configurare Studio Export CLI su Google Cloud

Serve una volta sola per progetto. Per usare la CLI non serve l’estensione di Chrome.

1. **Progetto.** Accedi a [Google Cloud Console](https://console.cloud.google.com/) con l’account personale che gestisce il canale. Scegli un progetto del quale hai il controllo o creane uno chiamato **Studio Export**. Puoi riusare un progetto che contiene già una chiave API: non serve toccarla. Per gli Analytics privati serve comunque OAuth.
2. **API.** Verifica di essere nello stesso progetto e abilita [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) e [YouTube Analytics API](https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com). Se vedi **Gestisci**, sono già abilitate. Per leggere anche report nativi già generati, abilita [YouTube Reporting API](https://console.cloud.google.com/apis/library/youtubereporting.googleapis.com) e usa `--reporting`.
3. **Consenso.** Apri [Google Auth Platform](https://console.cloud.google.com/auth/overview). Se compare **Inizia**, scegli un nome per l’app e usa il tuo indirizzo per assistenza e contatto. In **Audience**, per un account personale scegli **Esterno** e lascia lo stato su **Testing**. In **Utenti di test**, aggiungi l’esatto account Google con cui autorizzerai l’export.
4. **Client.** In [Clients](https://console.cloud.google.com/auth/clients), scegli **Crea client → Applicazione desktop**. Chiamalo **Studio Export CLI** e scarica il JSON. Non scegliere **Applicazione web**. [Guida OAuth Desktop di Google](https://developers.google.com/identity/protocols/oauth2/native-app).
5. **Salvataggio.** Conserva il file fuori dal repository, in una cartella accessibile solo a te. Sul Mac, rinominalo `oauth-client.json` e mettilo in `~/Library/Application Support/Studio Export/`, oppure passa il suo percorso con `--client`. Se esiste già un JSON diverso, non sovrascriverlo. Puoi farne un backup locale protetto. Non allegarlo a chat, issue o prompt.
6. **Export.** Estrai lo ZIP CLI da [Releases](https://github.com/G-Cioni/studio-export/releases/latest). Con Node.js 22+, apri `studio-export.command` o esegui `node cli.mjs`. Nel browser scegli l’account giusto e dai il consenso in sola lettura. La CLI stampa la cartella dell’export: prendi `studio-export-per-ai.json`. Se l’account ha più canali, usa `--channel` con il relativo ID `UC…`.

## Se qualcosa non funziona

| Messaggio | Controllo |
| --- | --- |
| **Access blocked** / `403: access_denied` prima del consenso | Aggiungi l’account agli **Utenti di test** nello stesso progetto e riavvia la CLI. Non pubblicare l’app solo per risolvere questo blocco. |
| Consentito, ma l’API risponde `403` | Controlla che l’API che ha risposto sia abilitata nel progetto del client e che tu abbia approvato entrambi i permessi in sola lettura. Il codice 403 da solo non identifica la causa. |
| Reporting disponibile, ma nessun file Reach | Abilitare l’API non basta. Serve un report Reach già attivo e Google deve avere generato i CSV. La CLI non attiva nuovi report. |
| Retention o dati demografici senza righe | Non considerarli zero. Controlla intervallo, video e copertura in Studio. I dati possono non essere pronti o non abbastanza granulari per essere restituiti. |

[Guida in inglese con comandi](setup.md) · [Parametri della CLI](../tools/youtube-api/README.md) · [Requisiti di autorizzazione YouTube](https://developers.google.com/youtube/reporting/guides/authorization)

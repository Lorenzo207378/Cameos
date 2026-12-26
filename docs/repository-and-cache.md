# Architettura Data Layer — Repository, Lookup TTL e Cache IndexedDB

Documentazione tecnica trasparente del layer **Repository & Storage Locale** (`src/repository/` e `src/storage/IndexedDBService.js`), focalizzata su:
1. Come le richieste vengono smistate tra **cache locale (IndexedDB)** e **rete remota (Backend → ApiService)**.
2. Come funziona il **lookup del TTL per lingua** (copie indipendenti per la stessa risorsa).
3. Come vengono gestite le **liste di oggetti incompleti (`isComplete: false`)** e la politica **offline senza fallback cross-lingua**.

Per la costruzione delle chiamate HTTP verso TMDB, i parametri `append_to_response` e la gestione degli URL immagini vedere [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md).

---

## 1. Gerarchia dei Repository (SRP)

- [IndexedDBService.js](../src/storage/IndexedDBService.js) gestisce `cameos_pwa_db` v4. Ogni store ha `cacheKey` come chiave primaria. I test Node senza IndexedDB usano la memoria.
- [BaseRepository.js](../src/repository/base/BaseRepository.js) gestisce richieste concorrenti, TTL di 5 minuti, fallback offline, salvataggio delle liste e dettagli delle entità.
- [MediaCatalogRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/MediaCatalogRepository.js): estende `BaseRepository` con le operazioni condivise di catalogo paginato (`_executeMediaCatalogPage`) e ricerca media per titolo (`_executeMediaSearch`).
- Repository di dominio: [MovieRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/movies/MovieRepository.js), [SeriesRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/series/SeriesRepository.js), [PersonRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/person/PersonRepository.js).

---

## 2. Smistamento Locale ↔ Online e Lookup del TTL (`executeCatalogQuery` + `executeWithFallback`)

Tutte le letture di catalogo e dettagli passano attraverso la stessa pipeline deterministica in [BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L254-L326):

```mermaid
flowchart TD
    Start["Richiesta Repository\n(es. getMovieDetails { movieId: 550, language: 'it-IT', force })"] --> Norm["Normalizza lingua: 'it' -> 'it-IT'\nCostruisce cacheKey univoca con lingua\n(es. movie:550:it-IT)"]
    Norm --> Dedup{"Stessa risorsa, lingua e livello di dettaglio\ngià richiesti?"}
    Dedup -- "Si'" --> Share["Restituisce la Promise in corso\n(0 chiamate extra)"]
    Dedup -- "No" --> Force{"force === true?"}

    Force -- "No" --> ReadIDB["Legge record da IndexedDB\nstorage.get(storeName, cacheKey)"]
    ReadIDB --> Valid{"isRecordValid(record)\nAND\nDate.now() - timestamp < 300.000 ms?"}
    Valid -- "Si' (TTL HIT)" --> ReturnCache["Re-idrata modello (new Movie / Series / ...)\nRestituisce da cache locale\n(0 rete, TTL NON rinnovato)"]

    Valid -- "No (Miss / Incompleto / TTL Scaduto)" --> Online{"isOnline() === true?"}
    Force -- "Si'" --> Online

    Online -- "Si'" --> Fetch["Chiama Backend -> ApiService\n(1 sola GET nella lingua normalizzata)"]
    Fetch -- "OK" --> Save["Scrive sulla chiave della lingua attiva\nUn record scaduto viene sostituito;\nuna risposta leggera conserva solo un dettaglio completo fresco"]
    Save --> ReturnFresh["Restituisce dati freschi"]

    Fetch -- "Errore di rete / HTTP" --> FallbackErr["getLocal(): cerca in IndexedDB\nSOLO nella lingua richiesta"]
    FallbackErr -- "Trovato (anche TTL scaduto)" --> ReturnFallback["Restituisce copia locale di emergenza"]
    FallbackErr -- "Assente" --> ThrowNet["Rilancia networkError originale"]

    Online -- "No (Offline)" --> FallbackOff["getLocal(): cerca in IndexedDB\nSOLO nella lingua richiesta\n(anche se force === true)"]
    FallbackOff -- "Trovato" --> ReturnOff["Restituisce copia locale offline"]
    FallbackOff -- "Assente" --> ThrowOff["Lancia errore controllato:\n'Connettivita' assente e nessun dato locale in cache'"]
```

### Passi chiave spiegati nel dettaglio

1. **Normalizzazione lingua e coerenza della chiave**:
   Ogni Repository normalizza la lingua una volta sola con `this.normalizeLanguage(language)` (`'it'` / `'it-IT'` → `'it-IT'`; `'en'` / `'en-US'` → `'en-US'`) e usa la **stessa** stringa normalizzata sia nella `cacheKey` di IndexedDB sia nel parametro `language` passato al Backend.
2. **Deduplicazione in-flight (`this._catalogRequests`)**:
   Le richieste simultanee per la stessa risorsa, lingua e livello di dettaglio condividono la `Promise`. Il prefisso `full:` distingue le richieste complete soltanto nella mappa in memoria. `finally` libera la voce al termine della richiesta.
3. **Valutazione del TTL (`CATALOG_CACHE_TTL_MS = 5 * 60 * 1000`)** ([catalogCache.js](file:///C:/GitHub_Repositories/Cameos/src/repository/catalogCache.js)):
   - Il timestamp letto è `record.cachedAt ?? record.updatedAt`.
   - Un record è considerato fresco se `Date.now() - timestamp < 300_000`.
   - **Importante**: su `TTL HIT` il record viene restituito direttamente **senza** riscriverlo in IndexedDB, quindi la finestra di 5 minuti è una scadenza fissa dalla scrittura (non uno sliding TTL infinito).
4. **Validità strutturale del record (`isRecordValid`)**:
   - Per le liste in `STORES.QUERIES`: basta che il record esista ed entro TTL.
   - Una richiesta leggera riusa qualsiasi record fresco della lingua attiva, inclusi i sommari dei caroselli e delle stagioni.
   - Una richiesta completa richiede `isComplete: true` e un `cachedAt` valido. Online, se la voce è parziale o scaduta, il repository scarica i dettagli.
5. **Comportamento di `force: true` (pulsante "Riprova")**:
   - **Online**: salta il controllo TTL e forza una nuova richiesta remota.
   - **Offline**: salta comunque la rete (non spreca un tentativo destinato a fallire) e prova il recupero locale per la lingua richiesta.

---

## 3. Schema IndexedDB e Formato Esatto delle `cacheKey` per Lingua

Ogni entità ha **una sola chiave per lingua**. `isComplete` indica se contiene i dettagli completi. Un record scaduto viene sempre sostituito dal nuovo fetch (completo o leggero). Se esiste già un dettaglio completo **ancora fresco**, una risposta leggera non lo sovrascrive (anche in caso di richieste concorrenti). Il controllo avviene nella stessa transazione IndexedDB della scrittura.

Durante il passaggio a v4, IndexedDB riunisce le vecchie chiavi `:basic` e `:summary` sotto quella della risorsa. Conserva il dettaglio completo o, in sua assenza, la copia leggera più recente. Mantiene i timestamp originali.

| Store IndexedDB | Indici secondari | Formato `cacheKey` | `isComplete` | Timestamp TTL | Scritto da |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `STORES.MOVIES` (`movies`) | `id`, `language` | `movie:<id>:<lang>` | `true` / `false` | `cachedAt` / `updatedAt` | `MovieRepository.getMovieDetails`, `_cacheEntitiesFromList` |
| `STORES.SERIES` (`series`) | `id`, `language` | `series:<id>:<lang>` | `true` / `false` | `cachedAt` / `updatedAt` | `SeriesRepository.getSeriesDetails`, `_cacheEntitiesFromList` |
| `STORES.SEASONS` (`seasons`) | `seriesId`, `seasonKey: [seriesId, seasonNumber]` | `season:<seriesId>:<seasonNumber>:<lang>` | `true` / `false` | `cachedAt` | `SeriesRepository.getSeasonDetails` |
| `STORES.EPISODES` (`episodes`) | `seriesId`, `episodeKey: [seriesId, seasonNumber, episodeNumber]` | `episode:<seriesId>:<season>:<ep>:<lang>` | `true` / `false` | `cachedAt` / `updatedAt` | `SeriesRepository.getEpisodeDetails`, `getSeasonDetails` |
| `STORES.PERSONS` (`persons`) | `id`, `language` | `person:<id>:<lang>` | `true` / `false` | `cachedAt` | `PersonRepository.getPersonProfile` |
| `STORES.QUERIES` (`queries`) | *(nessuno)* | `<prefix>:<parametri ordinati alfabeticamente>&language=<lang>`<br>Es. `category_movies_action:categoryKey=action&language=it-IT&page=1`<br>Es. `trending_movies:language=en-US&limit=10&page=1` | *(n/a)* | `updatedAt` / `cachedAt` | `MediaCatalogRepository._executeMediaCatalogPage` |

> **Nota Camei (Opzione 1A):** [CameoViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/cameos/CameoViewModel.js) deriva i camei di film, serie TV, episodi e carriera persona in modo 100% sincrono dai modelli già caricati (`Movie`, `Series`, `Episode`, `Person`) senza Repository, Backend, I/O né store dedicato (`CameoRepository`, `CameoBackend` e `STORES.CAMEOS` rimossi).

### Dettaglio del media e dati Cameos

I dettagli completi (`appendCredits !== false` / `appendAggregateCredits !== false`) di [MovieBackend.js](../src/backend/movies/MovieBackend.js) e [SeriesBackend.js](../src/backend/series/SeriesBackend.js) caricano in parallelo il dettaglio TMDB nella lingua attiva e i dati community Firestore (`MediaCatalogBackend._getCommunityData`), restituendo un unico modello `Movie` / `Series` / `Season` / `Episode` con `media.stats` e `media.reviews`. I dettagli leggeri (`appendCredits: false`, es. profilo o anteprima episodio) eseguono solo la chiamata TMDB senza interrogare Firestore.

In IndexedDB, [MediaCatalogRepository._executeMediaDetails](../src/repository/base/MediaCatalogRepository.js) mantiene separati i dati per lingua da quelli condivisi tra lingue:

| Dati | Store IndexedDB | Chiave | Comportamento |
| --- | --- | --- | --- |
| Dettaglio TMDB | `MOVIES`, `SERIES`, `SEASONS`, `EPISODES` | `<tipo>:<id>:<lang>` | Salvato senza `stats` né `reviews`; TTL indipendente di 5 minuti per lingua |
| Statistiche | `MEDIA_STATS` | `stats:<targetKey>` | Condivise tra lingue (`movie:550`, `tv:1418`, `season:1418:3`, `episode:1418:3:16`) |
| Recensioni | `REVIEWS` | `review:<reviewId>` | Indicizzate per `targetKey` e `uid`, condivise tra lingue |

- **Online (cache miss o TTL scaduto)**: scarica in parallelo TMDB + Firestore, salva i dati TMDB nello store del media e aggiorna `MEDIA_STATS` e `REVIEWS`.
- **Cache hit entro TTL o offline**: legge il dettaglio dallo store del media; se presente, legge in parallelo `MEDIA_STATS` e `REVIEWS` e ricompone il modello. Se il dettaglio non è in cache offline, restituisce errore controllato.
- **Scritture recensioni/like**: eseguite solo online in transazione Firestore da [ReviewBackend.js](../src/backend/reviews/ReviewBackend.js) tramite [ReviewRepository.js](../src/repository/reviews/ReviewRepository.js), che aggiorna la cache locale in modalità best-effort; `ReviewSection` richiama `onRefresh()` rileggendo i dati aggiornati dalla cache locale senza nuove chiamate TMDB/Firestore.

### Esempio concreto di TTL indipendenti per lingua

1. **t = 0:00** — Utente in **IT** apre `/movie/550` → Cache miss su `movie:550:it-IT` → 1 GET TMDB (`language=it-IT`) → salvato `movie:550:it-IT` (`cachedAt = 0:00`, scade a `5:00`).
2. **t = 3:00** — Utente passa a **EN** su `/movie/550` → Cache miss su `movie:550:en-US` → 1 GET TMDB (`language=en-US`) → salvato `movie:550:en-US` (`cachedAt = 3:00`, scade a `8:00`). `movie:550:it-IT` **non viene toccato**.
3. **t = 4:00** — Utente torna a **IT** → `movie:550:it-IT` ha età `4:00 < 5:00` → **TTL HIT locale** (`0` chiamate di rete).
4. **t = 6:00** — Utente in **IT** riapre `/movie/550` → `movie:550:it-IT` è scaduto (`6:00 >= 5:00`) → 1 GET TMDB (`language=it-IT`) e sovrascrive **solo** `movie:550:it-IT` (`cachedAt = 6:00`). `movie:550:en-US` resta valido fino a `8:00`!

---

## 4. Gestione delle Liste di Oggetti Incompleti (`_cacheEntitiesFromList`)

Quando una pagina catalogo (`discover`, `upcoming`, `category`, `trending`, `search`) ottiene una pagina di risultati in una lingua `lang`:

1. **Salvataggio della lista in `STORES.QUERIES`**:
   - La pagina completa (`{ page, total_pages, total_results, results }`) viene salvata in `STORES.QUERIES` con la chiave specifica della query + `language=<lang>`.
   - Questa voce ha il proprio TTL di 5 minuti: finché è fresca, la stessa pagina nella stessa lingua viene servita istantaneamente da IndexedDB senza chiamare TMDB.
2. **Persistenza non-distruttiva dei singoli elementi (`BaseRepository._cacheEntitiesFromList`)** ([BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L148-L169)):
   - Per ogni elemento della lista costruisce un record parziale con chiave specifica per lingua (`movie:<id>:<lang>` o `series:<id>:<lang>`), `language: lang`, `isComplete: false`.
   - Chiama `storage.putMany(storeName, recordsToPut, { shouldReplace: (existing) => !existing })`:
     - La condizione `!existing` viene valutata **atomicamente dentro la stessa transazione IndexedDB** per ciascuna chiave.
     - Se `movie:550:en-US` **non esiste**, viene inserito come sommario `isComplete: false`.
     - Se `movie:550:en-US` **esiste già** (completo `isComplete: true` con cast/trailer oppure già sommario), **non viene sovrascritto**.
     - La copia `movie:550:it-IT` ha chiave distinta, quindi non viene mai letta né modificata da una lista `en-US`.
3. **Upgrade a record completo**:
   - Quando l'utente apre `/movie/550` in `en-US` online, `MovieRepository.getMovieDetails` trova `movie:550:en-US` con `isComplete: false` (e senza `cachedAt`) → `isRecordValid` restituisce `false` → scarica il dettaglio completo in `en-US` e sovrascrive `movie:550:en-US` con `isComplete: true` e `cachedAt = Date.now()`.
   - `SeriesRepository.getSeasonDetails` salva il sommario su `episode:<seriesId>:<season>:<ep>:<lang>` solo se la voce manca o è parziale. Un episodio completo mantiene anche il proprio TTL.

---

## 5. Politica Offline: Isolamento Linguistico Rigoroso

Cameos è una WebApp pensata per funzionare online; la cache IndexedDB offre una navigazione offline **limitata ai contenuti già visitati nella lingua attiva**, senza mai mischiare lingue diverse:

- **Dettagli**. `BaseRepository._executeEntityDetails` legge la chiave esatta e ricostruisce il modello dai dati locali nella lingua richiesta. Se la rete manca o fallisce, può usare anche un record parziale o scaduto. Se la copia manca, la schermata riceve un errore e propone `Riprova`.
- **Liste e Query di catalogo (`STORES.QUERIES`)**:
  - Lookup esatto per `cacheKey` contenente `language=<lang>`. Se assente offline → errore controllato.
- **Ricerca Online / Offline (`MediaCatalogRepository._executeMediaSearch`, `PersonRepository.searchPeople`)**:
  - **Online**: chiama TMDB con dedup in-flight (`_dedupeRequest`) e popola `STORES.MOVIES`/`STORES.SERIES` (`isComplete: false` solo se assenti), senza duplicare pagine `search_*` in `STORES.QUERIES`.
  - **Offline**: ricerca direttamente negli store locali `STORES.MOVIES`, `STORES.SERIES` e `STORES.PERSONS` filtrando rigorosamente `record.language === lang` (titolo/nome normalizzato senza accenti), restituendo tutti e soli gli item locali pertinenti (`page: 1, total_pages: 1`).

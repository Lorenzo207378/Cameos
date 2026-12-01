# Architettura Data Layer — Repository, Lookup TTL e Cache IndexedDB

Documentazione tecnica trasparente del layer **Repository & Storage Locale** (`src/repository/` e `src/storage/IndexedDBService.js`), focalizzata su:
1. Come le richieste vengono smistate tra **cache locale (IndexedDB)** e **rete remota (Backend → ApiService)**.
2. Come funziona il **lookup del TTL per lingua** (copie indipendenti per la stessa risorsa).
3. Come vengono gestite le **liste di oggetti incompleti (`isComplete: false`)** e la politica **offline senza fallback cross-lingua**.

Per la costruzione delle chiamate HTTP verso TMDB, i parametri `append_to_response` e la gestione degli URL immagini vedere [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md).

---

## 1. Gerarchia dei Repository (SRP)

- [IndexedDBService.js](file:///C:/GitHub_Repositories/Cameos/src/storage/IndexedDBService.js): wrapper W3C IndexedDB (`cameos_pwa_db` v3) con fallback in-memory automatico nei test Node headless. Ogni object store usa `cacheKey` come chiave primaria e definisce indici secondari dichiarativi (`STORE_INDEXES`).
- [BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js): motore unico di **deduplicazione in-flight**, **TTL (`CATALOG_CACHE_TTL_MS = 300_000 ms` = 5 min)**, **Network-First con fallback offline**, salvataggio non distruttivo delle liste (`_cacheEntitiesFromList`) e gestione dettagli entità (`_executeEntityDetails`, `_getLocalEntity`).
- [MediaCatalogRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/MediaCatalogRepository.js): estende `BaseRepository` con le operazioni condivise di catalogo paginato (`_executeMediaCatalogPage`), registri generi (`_getGenres`), ricerca media (`_executeMediaSearch`) e ricerca locale offline (`_searchLocalEntities`).
- Repository di dominio: [MovieRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/movies/MovieRepository.js), [SeriesRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/series/SeriesRepository.js), [PersonRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/person/PersonRepository.js), [CameoRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/cameos/CameoRepository.js).

---

## 2. Smistamento Locale ↔ Online e Lookup del TTL (`executeCatalogQuery` + `executeWithFallback`)

Tutte le letture di catalogo, dettagli, ricerche, generi e camei passano attraverso la stessa pipeline deterministica in [BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L254-L326):

```mermaid
flowchart TD
    Start["Richiesta Repository\n(es. getMovieDetails { movieId: 550, language: 'it-IT', force })"] --> Norm["Normalizza lingua: 'it' -> 'it-IT'\nCostruisce cacheKey univoca con lingua\n(es. movie:550:it-IT)"]
    Norm --> Dedup{"Chiave gia' in volo\nin _catalogRequests?"}
    Dedup -- "Si'" --> Share["Restituisce la Promise in corso\n(0 chiamate extra)"]
    Dedup -- "No" --> Force{"force === true?"}

    Force -- "No" --> ReadIDB["Legge record da IndexedDB\nstorage.get(storeName, cacheKey)"]
    ReadIDB --> Valid{"isRecordValid(record)\nAND\nDate.now() - timestamp < 300.000 ms?"}
    Valid -- "Si' (TTL HIT)" --> ReturnCache["Re-idrata modello (new Movie / Series / ...)\nRestituisce da cache locale\n(0 rete, TTL NON rinnovato)"]

    Valid -- "No (Miss / Incompleto / TTL Scaduto)" --> Online{"isOnline() === true?"}
    Force -- "Si'" --> Online

    Online -- "Si'" --> Fetch["Chiama Backend -> ApiService\n(1 sola GET nella lingua normalizzata)"]
    Fetch -- "OK" --> Save["saveLocal(freshData)\nSalva/sovrascrive SOLO la copia di quella lingua\ncon nuovo cachedAt / updatedAt (TTL reset 300s)"]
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
   La chiave di deduplicazione è `${storeName}:${cacheKey}`. Richieste simultanee (es. React StrictMode in sviluppo o più componenti montati insieme) condividono la stessa `Promise`; al completamento (successo o errore), il blocco `finally` rimuove sempre la chiave dalla mappa.
3. **Valutazione del TTL (`CATALOG_CACHE_TTL_MS = 5 * 60 * 1000`)** ([catalogCache.js](file:///C:/GitHub_Repositories/Cameos/src/repository/catalogCache.js)):
   - Il timestamp letto è `record.cachedAt ?? record.updatedAt`.
   - Un record è considerato fresco se `Date.now() - timestamp < 300_000`.
   - **Importante**: su `TTL HIT` il record viene restituito direttamente **senza** riscriverlo in IndexedDB, quindi la finestra di 5 minuti è una scadenza fissa dalla scrittura (non uno sliding TTL infinito).
4. **Validità strutturale del record (`isRecordValid`)**:
   - Per le liste in `STORES.QUERIES` e `STORES.CAMEOS`: basta che il record esista ed entro TTL.
   - Per i dettagli entità (`_executeEntityDetails`, [BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L368)):
     ```js
     isRecordValid: (record) => Boolean(record?.cachedAt) && (!isComplete || Boolean(record?.isComplete))
     ```
     Questo garantisce che un record sommario (`isComplete: false`, privo di `cachedAt`) inserito da una lista catalogo **non venga mai scambiato per un dettaglio completo valido** quando si apre la scheda dettaglio online.
5. **Comportamento di `force: true` (pulsante "Riprova")**:
   - **Online**: salta il controllo TTL e forza una nuova richiesta remota.
   - **Offline**: salta comunque la rete (non spreca un tentativo destinato a fallire) e prova il recupero locale per la lingua richiesta.

---

## 3. Schema IndexedDB e Formato Esatto delle `cacheKey` per Lingua

Ogni risorsa può avere **più copie indipendenti in cache**, una per lingua. Nessuna operazione in una lingua tocca, sovrascrive o invalida i record di un'altra lingua.

| Store IndexedDB | Indici secondari | Formato `cacheKey` | `isComplete` | Timestamp TTL | Scritto da |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `STORES.MOVIES` (`movies`) | `id`, `language` | `movie:<id>:<lang>` (dettaglio o sommario da lista)<br>`movie:<id>:<lang>:basic` (`appendCredits: false`) | `true` (dettaglio)<br>`false` (lista / basic) | `cachedAt` (dettaglio/basic)<br>`updatedAt` (sommario lista) | `MovieRepository.getMovieDetails`, `_cacheEntitiesFromList`, `CameoRepository.getMovieCameos` |
| `STORES.SERIES` (`series`) | `id`, `language` | `series:<id>:<lang>`<br>`series:<id>:<lang>:basic` | `true` / `false` | `cachedAt` / `updatedAt` | `SeriesRepository.getSeriesDetails`, `_cacheEntitiesFromList` |
| `STORES.SEASONS` (`seasons`) | `seriesId`, `seasonKey: [seriesId, seasonNumber]` | `season:<seriesId>:<seasonNumber>:<lang>`<br>`...:basic` | `true` / `false` | `cachedAt` | `SeriesRepository.getSeasonDetails`, `CameoRepository.getSeasonCameos` |
| `STORES.EPISODES` (`episodes`) | `seriesId`, `episodeKey: [seriesId, seasonNumber, episodeNumber]` | `episode:<seriesId>:<season>:<ep>:<lang>`<br>`...:basic`<br>`...:summary` (da lista stagione) | `true` (dettaglio)<br>`false` (basic / summary) | `cachedAt` (dettaglio)<br>`updatedAt` (summary) | `SeriesRepository.getEpisodeDetails`, `getSeasonDetails` (`onSave`), `CameoRepository.getEpisodeCameos` |
| `STORES.PERSONS` (`persons`) | `id`, `language` | `person:<id>:<lang>`<br>`person:<id>:<lang>:basic` | `true` / `false` | `cachedAt` | `PersonRepository.getPersonProfile`, `getPersonFilmography` |
| `STORES.QUERIES` (`queries`) | *(nessuno)* | `<prefix>:<parametri ordinati alfabeticamente>&language=<lang>`<br>Es. `category_movies_action:categoryKey=action&language=it-IT&page=1`<br>Es. `trending_movies:language=en-US&limit=10&onlyReleased=true&page=1&timeWindow=month`<br>Es. `genres_movie:language=it-IT`<br>Es. `search_movies:language=it-IT&page=1&query=batman` | *(n/a)* | `updatedAt` / `cachedAt` | `MediaCatalogRepository._executeMediaCatalogPage`, `_getGenres`, `_executeMediaSearch`, `PersonRepository.searchPeople`, `getPersonFilmography` |
| `STORES.CAMEOS` (`cameos`) | *(nessuno)* | `<prefix>:<parametri>&language=<lang>`<br>Es. `actor_movie_cameos:language=it-IT&minPopularity=2&personId=7624` | *(n/a)* | `cachedAt` | `CameoRepository._executeCameoList`, `_executeCameoEntity` |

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
   - Lo stesso vale per `SeriesRepository.getSeasonDetails`, che salva gli episodi della stagione come `episode:<seriesId>:<season>:<ep>:<lang>:summary` (`isComplete: false`), tenendoli separati dal record completo `episode:<seriesId>:<season>:<ep>:<lang>`.

---

## 5. Politica Offline: Isolamento Linguistico Rigoroso

Cameos è una WebApp pensata per funzionare online; la cache IndexedDB offre una navigazione offline **limitata ai contenuti già visitati nella lingua attiva**, senza mai mischiare lingue diverse:

- **Dettagli (`BaseRepository._getLocalEntity`)** ([BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L171-L209)):
  1. Controlla `exact` (`storage.get(storeName, exactKey)`). Se `exact.isComplete === true`, lo restituisce subito.
  2. Altrimenti cerca sull'indice secondario filtrando **esclusivamente** `record.language === lang` (per preferire un record completo della stessa lingua rispetto a un `:basic` o `:summary`, oppure usare il sommario nella stessa lingua se è l'unica copia disponibile).
  3. Se in IndexedDB non esiste alcuna copia per `lang` (anche se esiste una copia in un'altra lingua), restituisce `null` → `executeWithFallback` lancia un errore controllato offline e la UI mostra lo stato di errore con pulsante **Riprova**.
- **Liste e Query (`STORES.QUERIES` / `STORES.CAMEOS`)**:
  - Lookup esatto per `cacheKey` contenente `language=<lang>`. Se assente offline → errore controllato.
- **Ricerca locale per titolo (`MediaCatalogRepository._searchLocalEntities`)** ([MediaCatalogRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/MediaCatalogRepository.js#L115-L145)):
  - Quando una ricerca per titolo non è in `STORES.QUERIES` offline, scansiona gli store `MOVIES`/`SERIES` filtrando subito `record.language !== language`: restituisce solo corrispondenze presenti nella lingua attiva (preferendo i record `isComplete: true`).

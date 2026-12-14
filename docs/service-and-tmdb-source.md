# Architettura Sorgente Remota — `ApiService`, Parametri `append` e Gestione Immagini

Documentazione tecnica trasparente del layer **Service & Backend TMDB** (`src/service/` e `src/backend/`), focalizzata su:
1. Come vengono **costruite, autenticate, accodate ed eseguite** le chiamate verso TMDB v3.
2. Quali parametri **`append_to_response`**, **`include_image_language`** e **`include_video_language`** arricchiscono ciascun endpoint in una **singola chiamata HTTP**.
3. Come vengono trasformati, selezionati e serviti gli **indirizzi delle immagini** dal JSON grezzo di TMDB fino ai tag `<img>` responsive in UI.

Per la cache locale IndexedDB, i TTL indipendenti per lingua e lo smistamento locale ↔ online vedere [repository-and-cache.md](file:///C:/GitHub_Repositories/Cameos/docs/repository-and-cache.md).

---

## 1. Pipeline Trasparente di una Chiamata HTTP (`ApiService.fetch`)

Ogni richiesta remota verso TMDB v3 attraversa una pipeline lineare in due file:
- [ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js): definizione degli endpoint TMDB, deduplicazione in-flight e ciclo HTTP con retry (`_performFetch`, `_fetchJson`, `fetch`).
- [ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js): utility confinate di trasporto (estrazione chiave v3, costruzione URL, coda di concorrenza FIFO, clonazione payload) e arricchimento URL immagini (`enrichWithImageUrls`).

```mermaid
flowchart LR
    Call["Backend chiama ApiService\n(es. getMovieDetails(550, { language: 'it-IT' }))"] --> Build["createApiRequest()\nNormalizza language\nCostruisce URL + query\nSceglie ?api_key vs Bearer"]
    Build --> Dedup{"requestKey in\n_inflightRequests?"}
    Dedup -- "Si'" --> WaitInflight["Condivide la Promise in volo"]
    Dedup -- "No" --> Queue["scheduleApiRequest()\nCoda FIFO max 10 simultanee"]
    Queue --> Http["_fetchJson()\n1. await _performFetch()\n2. Retry 200ms rete (fallback Bearer)\n3. Retry 300ms su 429 / 5xx\n4. Controllo if (!response.ok)\n5. await response.json()"]
    WaitInflight --> Clone["cloneApiPayload()\nIsola la risposta condivisa"]
    Http --> Clone
    Clone --> Img["enrichWithImageUrls()\nConverte images e *_path\nin stringhe URL complete"]
    Img --> Out["Payload JSON pronto per\nBackend -> Model (Movie, Series, ...)"]
```

### Dettaglio di ogni fase

1. **Costruzione dell'URL e normalizzazione lingua (`createApiRequest`)** ([ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js#L116-L147)):
   - Concatena `baseUrl` (`https://api.themoviedb.org/3`) + endpoint normalizzato con `/` iniziale.
   - Normalizza sempre `language` tramite `normalizeLanguage(params.language || apiService.defaultLanguage || DEFAULT_LANGUAGE)` (`'it'` → `'it-IT'`, `'en'` → `'en-US'`) e lo aggiunge una sola volta in query string.
   - Appende tutti gli altri parametri non vuoti (`value !== undefined && value !== null && value !== ''`).
   - **Una sola richiesta remota per risorsa**: viene richiesta esclusivamente la lingua attualmente selezionata dall'utente (nessun fetch parallelo multi-lingua né merging di risposte).

2. **Autenticazione CORS-simple vs Bearer (`extractApiKeyFromJwt` + `_performFetch`)** ([ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js#L35-L71), [ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js#L93-L115)):
   - TMDB v4 fornisce un JWT Read Access Token (`VITE_TMDB_API_TOKEN`) il cui claim `aud` contiene la API key v3 a 32 caratteri esadecimali.
   - `extractApiKeyFromJwt` decodifica quel claim con `atob()` nativo (funzione pura confinata di ~15 righe).
   - Se è disponibile la API key v3 e non ci sono header custom, la richiesta viene inviata come **CORS Simple Request** (`GET ...?language=it-IT&api_key=<32hex>` senza header `Authorization`), evitando completamente i preflight HTTP `OPTIONS` del browser.
   - Se invece sono presenti header custom, manca la key v3, oppure il primo tentativo di rete fallisce, `_performFetch` passa ad `Authorization: Bearer <token>` (rimuovendo `api_key` dalla query).

3. **Deduplicazione in-flight e coda di concorrenza (`_inflightRequests` + `scheduleApiRequest`)** ([ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js#L168-L194), [ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js#L89-L114)):
   - `requestKey = "${url.toString()}|${headersKey}"`: richieste simultanee identiche condividono la stessa `Promise` e vengono rimosse sempre in `.finally()`.
   - `scheduleApiRequest` limita le richieste HTTP simultanee a **`MAX_CONCURRENT_REQUESTS = 10`** mediante una coda FIFO (`_requestQueue`) gestita con `new Promise` + `try / catch / finally` (lo slot viene sempre liberato anche in caso di errore).
   - Prima di restituire i dati ai chiamanti, `cloneApiPayload` (`structuredClone`) crea una copia indipendente così eventuali mutazioni o l'arricchimento immagini non interferiscono tra consumer condivisi.

4. **Retry controllato e validazione HTTP (`_fetchJson`)** ([ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js#L125-L157)):
   - **Errore di rete (`fetch` rigettata)**: attende `200 ms` (`wait(200)`) e riprova una volta (eventualmente con fallback `Bearer`); se fallisce anche il retry rilancia il primo errore originale.
   - **Throttling / errore server (`429` o `>= 500`)**: attende `300 ms` (`wait(300)`) e riprova una volta.
   - **Verifica esplicita `if (!response.ok)`**: poiché `fetch()` non rigetta su HTTP `4xx/5xx`, legge il testo di errore e lancia `new Error("TMDB API Error [status statusText] at endpoint: ...")`.
   - **Doppio `await`**: `await this._performFetch(...)` per gli header HTTP, poi `return await response.json()` per il parsing asincrono del body JSON.

---

## 2. Mappa Completa degli Endpoint TMDB e Parametri `append_to_response`

### 2.1 Endpoint di lista, ricerca e metadati (1 GET per chiamata)

| Metodo `ApiService` | Endpoint TMDB | Parametri automatici aggiunti | Usato da |
| :--- | :--- | :--- | :--- |
| `discoverMovie(params)` | `GET /discover/movie` | `language=<lang>` + filtri (`page`, `sort_by`, `with_genres`, `primary_release_date.lte`, `vote_count.gte`, ...) | `MovieBackend.discoverMovies`, `getMoviesByCategory` |
| `discoverTv(params)` | `GET /discover/tv` | `language=<lang>` + filtri (`page`, `sort_by`, `with_genres`, `first_air_date.lte`, ...) | `MediaCatalogBackend._getMediaByCategory`, `SeriesBackend._getUpcomingSeasons` |
| `getUpcomingMovies(params)` | `GET /discover/movie` | `language=<lang>`, `sort_by=popularity.desc`, `primary_release_date.gte=<oggi>` | `MediaCatalogBackend._getUpcomingMedia` via `MovieBackend.getUpcomingMovies` (0 chiamate N+1) |
| `getUpcomingSeries(params)` | `GET /discover/tv` | `language=<lang>`, `sort_by=popularity.desc`, `first_air_date.gte=<oggi>` | `SeriesBackend._getNewUpcomingSeries` via `MediaCatalogBackend._getUpcomingMedia` (1 GET, 0 N+1; combinato in `getUpcomingSeries` con `_getUpcomingSeasons` con `with_status=0` + `insertRandomly`) |
| `getTrendingMovies(params)` | `GET /discover/movie` | `language=<lang>`, `sort_by=popularity.desc`, `primary_release_date.gte=<oggi-30gg>`, `primary_release_date.lte=<oggi>` | `MovieBackend.getTrendingMovies` |
| `getTrendingTv(params)` | `GET /discover/tv` | `language=<lang>`, `sort_by=popularity.desc`, `first_air_date.gte=<oggi-30gg>`, `first_air_date.lte=<oggi>` | `SeriesBackend.getTrendingSeries` |
| `searchMovie(params)` / `searchTv(params)` | `GET /search/movie` / `GET /search/tv` | `language=<lang>`, `query`, `page` | `BaseBackend._searchMedia` |
| `searchMoviesByGenre({ genreId, ...rest })` / `searchSeriesByGenre(...)` | `GET /discover/movie` / `GET /discover/tv` | Estrae `genreId` e lo mappa in `with_genres=<genreId>` (senza inviare `genreId` a TMDB) | `BaseBackend._searchMedia` |
| `searchPeople(params)` | `GET /search/person` | `language=<lang>`, `query`, `page` | `PersonBackend.searchPeople`, `BaseBackend._resolvePersonId` |
| `getGenres(mediaType, params)` | `GET /genre/{movie\|tv}/list` | `language=<lang>` | `MediaCatalogBackend.getGenresList`, `SearchViewModel` |
| `getTvSeriesSummary(seriesId, params)` | `GET /tv/{series_id}` | `language=<lang>` *(senza `append_to_response`)* | `SeriesBackend._enrichUpcomingSeasonItem` |
| `getPersonMediaCredits(personId, mediaType, params)` | `GET /person/{id}/{movie\|tv}_credits` | `language=<lang>` | `BaseBackend._searchPersonCredits` |

### 2.2 Endpoint di dettaglio e arricchimento tramite `append_to_response`

Per evitare chiamate multiple in cascata quando si apre una scheda di dettaglio, `ApiService._fetchDetail` ([ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js#L204-L226)) e `getEpisodeDetails` ([ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js#L350-L366)) combinano tutti i dati accessori nella **stessa unica GET** usando `append_to_response`:

| Metodo `ApiService` | Endpoint TMDB | `append_to_response` di default | `include_image_language` | `include_video_language` | Dati aggregati nella singola risposta |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `getMovieDetails(id, params)` | `GET /movie/{id}` | `credits,watch/providers,videos,recommendations,similar,images` | `<langKey>,null` | `<langKey>,en,null` *(o `en,null` se EN)* | Metadati film, cast & crew (usati anche per derivare i camei in memoria senza altre GET), piattaforme streaming, trailer/teaser, pagina 1 correlati (`recommendations` + `similar`), galleria poster/backdrop localizzati |
| `getTvSeriesDetails(id, params)` | `GET /tv/{id}` | `aggregate_credits,watch/providers,videos,recommendations,similar,images` | `<langKey>,null` | `<langKey>,en,null` *(o `en,null`)* | Metadati serie, elenco stagioni, cast & crew aggregati multi-stagione (usati per derivare i camei in memoria), piattaforme streaming, trailer, pagina 1 correlati (`recommendations` + `similar`), galleria immagini |
| `getSeasonDetails(id, s, params)` | `GET /tv/{id}/season/{s}` | `aggregate_credits,videos,images` | `<langKey>,null` | `<langKey>,en,null` *(o `en,null`)* | Elenco completo episodi della stagione (con guest star), crediti aggregati, trailer stagione, galleria poster |
| `getEpisodeDetails(id, s, e, params)` | `GET /tv/{id}/season/{s}/episode/{e}` | `credits,videos` *(da `SeriesBackend`, default `videos` in `ApiService`)* | *(non richiesto)* | `<langKey>,en,null` *(o `en,null`)* | Dettagli episodio, cast, crew, guest star (classificate in `cameos`), trailer episodio |
| `getPersonDetails(id, params)` | `GET /person/{id}` | `tv_credits,movie_credits` *(passato da `PersonBackend`)* | *(non richiesto)* | *(non richiesto)* | Biografia e anagrafica persona + filmografia completa film/TV in una sola richiesta |

#### Come funzionano i filtri lingua sui dati `append`
- **`append_to_response` esplicito dal chiamante**: se un Backend richiede un dettaglio leggero senza crediti (`appendCredits: false` → `append_to_response: ''`), `_fetchDetail` rispetta l'override aggiungendo solo `images` (e **non** reinserendo `credits` o `videos` di default).
- **`include_image_language=<langKey>,null`**: chiede a TMDB esclusivamente i poster/backdrop nella lingua attiva (`it` oppure `en`) più le immagini senza testo (`null`), riducendo la dimensione del JSON rispetto a tutte le lingue del mondo.
- **`include_video_language=<langKey>,en,null`**: se la lingua attiva è `it`, chiede nella stessa chiamata sia i video italiani sia eventuali trailer ufficiali inglesi/neutri (molti titoli su TMDB hanno solo il trailer originale). `Movie/Series/Season/Episode.getTrailersByPlatform(lang)` (`Trailer.selectByPlatform`) seleziona sempre prima i video nella lingua attiva per ciascuna piattaforma (YouTube/Vimeo) e ricade su `en` solo se assenti.

#### Esempi concreti di URL generati da `ApiService`

- **Lista categoria Film (Azione, pagina 1, italiano):**
  ```text
  GET https://api.themoviedb.org/3/discover/movie?language=it-IT&page=1&sort_by=popularity.desc&primary_release_date.lte=2026-12-01&with_genres=28&api_key=<v3_key>
  ```
- **Dettaglio Film (id 550, italiano):**
  ```text
  GET https://api.themoviedb.org/3/movie/550?language=it-IT&include_image_language=it%2Cnull&append_to_response=credits%2Cwatch%2Fproviders%2Cvideos%2Cimages&include_video_language=it%2Cen%2Cnull&api_key=<v3_key>
  ```

---

## 3. Gestione Trasparente degli Indirizzi delle Immagini (End-to-End)

La costruzione e l'ottimizzazione degli URL immagini segue **tre stadi ben separati**, ognuno con una sola responsabilità:

### Stadio 1 — Arricchimento del payload JSON nel Service (`enrichWithImageUrls`)

Subito dopo `await response.json()` e `cloneApiPayload(rawData)`, `ApiService.fetch` esegue `enrichWithImageUrls(this, data, language)` ([ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js#L204-L246)), che visita ricorsivamente il payload (inclusi array `results`, `seasons`, `episodes`, `cast`, `crew`, `guest_stars`):

1. **Se è presente la galleria `data.images` (risposte di dettaglio)**:
   - Chiama `pickGalleryImageUrl(apiService, items, defaultPath, langKey, size, preferTextlessFallback, placeholder)` scegliendo la migliore immagine disponibile con ordine di priorità esplicito:
     1. Prima immagine della galleria con `iso_639_1 === langKey` (lingua attiva).
     2. `defaultPath` (`data.poster_path` / `data.backdrop_path` / `data.logo_path`).
     3. *(Solo per `backdrops`, `preferTextlessFallback = true`)*: prima immagine textless (`iso_639_1 === null`).
     4. Prima immagine disponibile `items[0]?.file_path`.
     5. Placeholder SVG inline (`IMAGE_PLACEHOLDERS`) se non esiste alcun path.
   - Salva il risultato come **singola stringa URL** in `data.posterUrl`, `data.backdropUrl` (e `data.logoUrl` se presente), poi rimuove il pesante oggetto grezzo `delete data.images`.

2. **Conversione dei 5 campi `*_path` TMDB**:

   | Campo grezzo TMDB (rimosso) | Campo URL arricchito | Taglia base TMDB | Placeholder SVG di fallback |
   | :--- | :--- | :---: | :--- |
   | `poster_path` | `posterUrl` | `w500` | `IMAGE_PLACEHOLDERS.POSTER` |
   | `backdrop_path` | `backdropUrl` | `w780` | `IMAGE_PLACEHOLDERS.BACKDROP` |
   | `profile_path` | `profileUrl` | `w185` | `IMAGE_PLACEHOLDERS.PROFILE` |
   | `still_path` | `stillUrl` | `w300` | `IMAGE_PLACEHOLDERS.STILL` |
   | `logo_path` | `logoUrl` | `w185` | `IMAGE_PLACEHOLDERS.POSTER` |

   Se `data[targetKey]` non è già stato valorizzato da `data.images`, costruisce `${apiService.imageBaseUrl}/${size}${path}` (es. `https://image.tmdb.org/t/p/w500/abc.jpg`), oppure il placeholder SVG se `path` è nullo; rimuove poi `data[pathKey]`.

### Stadio 2 — Risoluzione della taglia nei Modelli (`resolveImageUrl`)

Nei modelli (`Movie`, `Series`, `Season`, `Episode`, `Person`, `Cameo`), i getter `getPosterUrl(size)`, `getBackdropUrl(size)`, `getStillUrl(size)` e `getProfileUrl(size)` delegano a `resolveImageUrl` ([modelUtils.js](file:///C:/GitHub_Repositories/Cameos/src/models/utils/modelUtils.js)):
- Opera direttamente sulla stringa URL piatta salvata sul modello (con fallback al placeholder SVG di default se assente).
- Quando la View passa un parametro `size` esplicito (es. `'w1280'` per il backdrop desktop), riscrive il segmento `/t/p/<oldSize>/` nell'URL TMDB senza toccare URL esterni né placeholder SVG.

### Stadio 3 — Ottimizzazione responsive in UI (`imageUtils.js`)

Nella View, [imageUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/dom/imageUtils.js) adatta la risoluzione alla larghezza effettiva dello schermo:
- **`buildTmdbSrcSet(url, isWide)`**: genera l'attributo HTML `srcSet` con 3 tagli TMDB (`w185`, `w342`, `w500` per poster/profili; `w185`, `w300`, `w780` per still/backdrop) abbinati a `sizes`, permettendo al browser di scaricare solo la risoluzione realmente necessaria.
- **`getDetailBackdropSize(isMobile)`**: restituisce `'w780'` su mobile e `'w1280'` su desktop/tablet; lo stesso URL esatto è condiviso tra `DetailBackdrop` e `MediaTrailerCard` per evitare doppi download della stessa immagine di sfondo.

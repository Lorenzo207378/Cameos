# Documentazione Pagina `Movies.jsx`

Documentazione tecnica della pagina [Movies.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Movies.jsx), responsabile del catalogo principale Film (`/` e `/movies`).

> **Nota di perimetro:** la sezione Recensioni (`ReviewSection` e `INITIAL_COMMUNITY_REVIEWS` da `catalogData.js`) è gestita su un branch separato ed è quindi trattata solo come segnaposto strutturale.

---

## Parte 1 — Fetch dei Dati (Architettura, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica rigorosamente l'architettura **MVVM unidirezionale** (`View -> ViewModel -> Repository -> Backend -> ApiService / IndexedDB -> Models`): `Movies.jsx` non importa né interroga mai Repository, Backend, `ApiService` o `IndexedDBService`. La configurazione statica dei generi è separata in [mediaCategoryConfig.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/mediaCategoryConfig.js) (usata da Backend e ViewModel), mentre il mapping di presentazione/i18n risiede in [mediaCategoryPresentation.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/mediaCategoryPresentation.js) (usato dalla View).

```mermaid
flowchart LR
    View["Movies.jsx (View)"] --> MVM["MovieViewModel\n(extends MediaCatalogViewModel -> BaseViewModel)"]

    MVM --> MRepo["MovieRepository\n(extends MediaCatalogRepository -> BaseRepository)"]

    MRepo <--> IDB[("IndexedDBService\nQUERIES / MOVIES")]

    MRepo --> MBack["MovieBackend\n(extends BaseBackend)"]

    MBack --> API["ApiService + ApiServiceHelpers\n(Coda max 10, Dedup, Lingua attiva)"]

    API --> TMDB[("TMDB API v3")]
```

Al mount, `Movies.jsx` attiva **due flussi dati indipendenti** orchestrati da `MovieViewModel.loadFilmsFeed()`:

1. **Film in tendenza (`trendingMovies`)** — slider Hero Top 10 del mese.
2. **Prossime uscite + 13 categorie di genere (`upcomingMovies`, `categoryMovies`)** — orchestrati in parallelo seguendo l'ordine di [MOVIE_CATEGORY_CONFIG](file:///C:/GitHub_Repositories/Cameos/src/utils/media/mediaCategoryConfig.js#L2-L60) (allineato 1:1 all'ordine visivo della pagina) e paginabili incrementalmente allo scorrimento.

---

### 1.2 Layer ViewModel (`MovieViewModel`, `MediaCatalogViewModel`, `BaseViewModel`)

La gerarchia rispetta il principio di *Single Responsibility*:
- [BaseViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/BaseViewModel.js) gestisce esclusivamente lo stato osservabile immutabile compatibile con `useSyncExternalStore`, la normalizzazione della lingua, lo stato di connettività e la guardia anti race-condition `runAsync`.
- [MediaCatalogViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/MediaCatalogViewModel.js) estende `BaseViewModel` aggiungendo la logica condivisa di catalogo: `mapPaginatedResult`, `_loadCategoryList`, `_loadMediaFeed` e la paginazione unificata `loadPagination` (delegata a [pagination.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js)).
- [MovieViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/movies/MovieViewModel.js) estende `MediaCatalogViewModel` mantenendo i soli metodi e stati del dominio Film.

Punti chiave del flusso:
- **Istanziazione condivisa**: `useMovieViewModel({ language: normalizedLang })` restituisce il singleton di sessione `sharedMovieVM` ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js#L67-L108)).
- **Protezione da race condition**: `BaseViewModel.runAsync` assegna un contatore progressivo per ogni `operationKey` (`_requestCounters`); risposte lente arrivate fuori ordine vengono ignorate prima di aggiornare lo stato.
- **Paginazione unificata (`MediaCatalogViewModel.loadPagination`)**:
  - Gestisce sia il caricamento iniziale (`initialPages: 1` → scarica pagina `1` per ogni carosello) sia l'accodamento incrementale (`append: true` → pagina `currentPage + 1`).
  - **Ritorno su `/` senza flash del loader**: quando `retainPages: true` è attivo nella stessa lingua e la categoria possiede già elementi in memoria (`hasRetainedItems`), la rivalidazione in background avviene **senza** riportare `categoryPagination[key].loading` a `true`. Se invece cambia lingua, la lista è vuota o `force: true` (`retainPages: false`), imposta normalmente `loading: true`.
  - **Isolamento per categoria e uniformità di `upcoming`**: ogni categoria ha una propria voce in `categoryPagination[key]` (`{ page, totalPages, hasMore, loadingMore, loading, error, language }`) unita a commit tramite `mergeCategoryPatch`, con cattura locale `requestError` in `loadPagination` resistente a operazioni concorrenti. Anche `loadUpcomingMovies` ([MovieViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/movies/MovieViewModel.js#L127-L138)) popola `groupedListProp: 'categoryMovies'` oltre a `upcomingMovies`, delegando il filtraggio temporale esclusivamente a Repository e Backend (nessun filtro ridondante nel ViewModel).

---

### 1.3 Snodo Centrale: Layer Repository (`BaseRepository`, `MediaCatalogRepository`, `MovieRepository`)

La Repository è il punto di controllo unico di **caching, deduplicazione, persistenza locale e resilienza offline**, strutturato su due classi base:
- [BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js): meccaniche generiche di persistenza, deduplicazione in-flight, TTL (`executeCatalogQuery`), fallback offline (`executeWithFallback`), caching di singole entità da lista (`_cacheEntitiesFromList`) e dettagli (`_executeEntityDetails`).
- [MediaCatalogRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/MediaCatalogRepository.js): specializzazione per il dominio catalogo media (`_executeMediaCatalogPage`, `_getGenres`, `_executeMediaSearch`, `_searchLocalEntities`), estesa da `MovieRepository`.

#### Politica di esecuzione (`executeCatalogQuery` + `executeWithFallback`)

1. **Deduplicazione in-flight (`this._catalogRequests`)**: se due chiamate richiedono contemporaneamente la stessa chiave `storeName:cacheKey` (es. React StrictMode in dev o più componenti), condividono la stessa `Promise` senza duplicare lavoro di rete o scrittura DB.
2. **Controllo freschezza TTL (`CATALOG_CACHE_TTL_MS = 300_000 ms` = 5 minuti)** ([catalogCache.js](file:///C:/GitHub_Repositories/Cameos/src/repository/catalogCache.js#L1-L7)):
   - Se `force` è `false`, legge la chiave in IndexedDB e verifica `Date.now() - timestamp < 300_000`.
   - **TTL Hit**: restituisce subito i modelli re-idratati (`new Movie(...)`) senza chiamare la rete e **senza rinnovare il TTL**.
   - **Cache Miss / TTL Scaduto / `force: true`**: passa a `executeWithFallback`.
3. **Network-First con Fallback Offline (`executeWithFallback`)**:
   - **Online (`isOnline() === true`)**: invoca `fetchRemote()` sul Backend → persiste il risultato in IndexedDB con `saveLocal()` → ritorna i dati freschi. Se la rete fallisce (errore HTTP/timeout), tenta `getLocal()`: se trova dati in cache (anche oltre i 5 minuti), li restituisce invece di fallire.
   - **Offline (`isOnline() === false`)**: **anche quando `force: true`**, salta la rete e legge direttamente da IndexedDB tramite `getLocal()`. Se la cache è vuota lancia un errore controllato (`Connettività assente e nessun dato locale in cache per: ...`).

#### Store IndexedDB, chiavi di cache e politica non-distruttiva (`shouldReplace: (existing) => !existing`)

Database: `cameos_pwa_db` v3 gestito da [IndexedDBService.js](file:///C:/GitHub_Repositories/Cameos/src/storage/IndexedDBService.js).

| Repository & Metodo | Store principale | Formato `cacheKey` | Effetti secondari di salvataggio |
| :--- | :--- | :--- | :--- |
| [MovieRepository.getTrendingMovies](file:///C:/GitHub_Repositories/Cameos/src/repository/movies/MovieRepository.js#L141-L158) | `STORES.QUERIES` | `trending_movies:language=<lang>&limit=10&onlyReleased=true&page=1&timeWindow=month` | Inserisce i singoli `Movie` in `STORES.MOVIES` (`movie:<id>:<lang>`, `isComplete: false`) **solo se non già presenti** |
| [MovieRepository.getUpcomingMovies](file:///C:/GitHub_Repositories/Cameos/src/repository/movies/MovieRepository.js#L87-L102) | `STORES.QUERIES` | `upcoming_movies:language=<lang>&page=<p>` | Inserisce i singoli `Movie` in `STORES.MOVIES` (`isComplete: false`, solo se assenti) e ri-applica il filtro `isMediaUpcoming` contro la data odierna anche sui dati letti da cache |
| [MovieRepository.getMoviesByCategory](file:///C:/GitHub_Repositories/Cameos/src/repository/movies/MovieRepository.js#L114-L128) | `STORES.QUERIES` | `category_movies_<key>:categoryKey=<key>&language=<lang>&page=<p>` | Inserisce i singoli `Movie` in `STORES.MOVIES` (`isComplete: false`, solo se assenti) |

- **Inserimento senza sovrascrittura ([BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L148-L169))**: quando le liste catalogo salvano le singole card in `STORES.MOVIES` tramite `putMany(..., { shouldReplace: (existing) => !existing })`, la condizione viene valutata atomicamente dentro la transazione IndexedDB per ciascuna chiave `movie:<id>:<lang>`: i record sommari (`isComplete: false`) vengono scritti **solo se la chiave per quella lingua non esiste già**, evitando sovrascritture di dettagli completi (`isComplete: true`) e mantenendo isolate le copie per lingua.
- **Isolamento rigoroso per lingua offline**: ogni copia linguistica ha un proprio TTL indipendente; offline il Repository legge esclusivamente i record della lingua attiva senza fallback cross-lingua. Per il flusso completo di smistamento locale/remoto e TTL vedi [repository-and-cache.md](file:///C:/GitHub_Repositories/Cameos/docs/repository-and-cache.md).

---

### 1.4 Layer Backend & Sorgente Remota (`MovieBackend`, `ApiService`)

#### `ApiService` e `ApiServiceHelpers` ([ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js), [ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js))

- **Autenticazione CORS-simple**: estrae l'API key v3 (32 hex dal claim `aud` del JWT `VITE_TMDB_API_TOKEN`) e la invia via `?api_key=...` senza header custom per evitare i preflight HTTP `OPTIONS`.
- **Coda di concorrenza FIFO**: massimo **`MAX_CONCURRENT_REQUESTS = 10`** richieste HTTP simultanee (`scheduleApiRequest`). È il motivo per cui l'ordine delle categorie in `MOVIE_CATEGORY_CONFIG` è allineato all'ordine visivo: i caroselli visibili sopra la piega (`upcoming`, `animation`, `adventure`) entrano in coda per primi.
- **Deduplicazione HTTP in-flight**: `_inflightRequests` condivide la stessa fetch per URL identici e clona il payload (`cloneApiPayload`) prima di arricchirlo con gli URL immagine (`enrichWithImageUrls`).
- **Retry automatico**: 1 retry dopo 200 ms su errore di rete (con fallback ad `Authorization: Bearer`) e 1 retry dopo 300 ms su HTTP `429` o `5xx`.
- **Fetch nella sola lingua attiva (`1 GET`)**: ogni lista o dettaglio esegue una singola chiamata TMDB con `language=<normalizedLang>` (`it-IT` o `en-US`) e converte i campi `*_path` in URL completi tramite `enrichWithImageUrls`. Per la costruzione puntuale di URL, `append_to_response` e immagini vedi [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md).

#### Endpoint TMDB e logica di trasformazione per flusso

1. **Trending (`MovieBackend.getTrendingMovies`)** ([MovieBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/movies/MovieBackend.js), [BaseBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/BaseBackend.js)):
   - Endpoint: `GET /discover/movie` nella lingua attiva con `sort_by=popularity.desc`, `primary_release_date.gte=<oggi - 30gg>`, `primary_release_date.lte=<oggi>` (finestra mobile ultimi 30 giorni).
   - Post-processing: filtra `releaseDate <= oggi` (`onlyReleased: true`), taglia ai primi `limit: 10` e mappa in `new Movie(item)`.
2. **Prossime uscite (`MovieBackend.getUpcomingMovies`)** ([MovieBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/movies/MovieBackend.js)):
   - Endpoint lista: `GET /discover/movie` nella lingua attiva con `sort_by=popularity.desc`, `primary_release_date.gte=<oggi>`.
   - Post-processing: filtra direttamente la risposta con `isMediaUpcoming(item, today)` senza chiamate N+1 aggiuntive su `/movie/{id}`, e mappa in `new Movie(item)`.
3. **13 Categorie di genere (`MovieBackend.getMoviesByCategory`)** ([MovieBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/movies/MovieBackend.js), [BaseBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/BaseBackend.js)):
   - Endpoint: `GET /discover/movie` nella lingua attiva con `page`, `sort_by=popularity.desc`, `primary_release_date.lte=<oggi>` (esclude titoli non ancora usciti), `with_genres=<genreId>` (e `vote_count.gte=500` per `sagas`).

---

### 1.5 Giustificazione dei parametri impiegati

| Parametro | Layer / Chiamata | Valore in `Movies.jsx` | Motivazione tecnica |
| :--- | :--- | :--- | :--- |
| `language` / `normalizedLang` | Hook → VM → Repo → Backend → API | `'it-IT'` o `'en-US'` | Chiave primaria di ordinamento/fallback e partizionamento cache in `STORES.QUERIES`; assicura coerenza con la lingua attiva in `LanguageContext`. |
| `initialPages` | `loadFilmsFeed`, `retryByCategory` | `1` | Carica 1 pagina (~20 film per carosello) all'apertura, dimezzando le richieste TMDB iniziali e il numero di nodi DOM pur riempiendo il viewport (eventuali righe sparse attivano l'auto-fill progressivo di `useCarouselNavigation`). |
| `retainPages` | `loadFilmsFeed` → `loadPagination` | `!force` (`true`) | Quando si torna su `/` nella stessa lingua, preserva tutte le pagine già caricate dall'utente (es. 3 pagine dopo lo scroll) invece di troncarle a 1, ed evita di rimettere `loading: true`. |
| `append` | `loadMoreByCategory` | `true` | Indica a `loadPagination` di richiedere `currentPage + 1` e accodare i nuovi elementi (deduplicandoli per chiave stabile) impostando `loadingMore: true` invece di `loading: true`. |
| `timeWindow` | `loadTrendingMovies` | `'month'` | Seleziona l'endpoint `/discover/movie` filtrato sugli ultimi 30 giorni per mostrare uscite recenti ad alta popolarità anziché classifiche giornaliere volatili. |
| `onlyReleased` | `loadTrendingMovies` | `true` | Esclude dallo slider Hero titoli non ancora distribuiti, tenendoli separati nel carosello dedicato `upcoming`. |
| `limit` (Trending) | `MovieRepository.getTrendingMovies` | `10` (default) | Coerente con lo slider Hero (massimo 10 dot / Top 10 del mese) e riduce il numero di oggetti salvati in cache. |
| `primary_release_date.lte` | `MovieBackend.getMoviesByCategory` | data odierna (`YYYY-MM-DD`) | Impedisce che film futuri non ancora usciti appaiano nei caroselli di genere con valutazioni 0 o nulle. |
| `vote_count.gte` | `MOVIE_CATEGORY_CONFIG.sagas` | `500` | Filtra i titoli `28,12` (Azione + Avventura) mantenendo solo grandi franchise e saghe affermate. |

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e meccanismo di rivelazione (`LoadingScreen` + `usePageReady`)

`Movies.jsx` non smonta mai il contenuto mentre sta caricando: mantiene il DOM montato ma invisibile (`visibility: hidden`, `inert`, `aria-hidden="true"`) dietro `LoadingScreen` finché `isPageReady` non diventa `true`. Questo permette a `usePageReady` di misurare geometria e visibilità reale nel viewport (`getBoundingClientRect()`) ed eseguire il pre-decoding delle sole immagini visibili sopra la piega prima di mostrare la pagina senza layout shift.

```mermaid
flowchart TD
    Root["Movies.jsx (.catalog-page)"]
    Root -->|"!isPageReady"| Loader["LoadingScreen"]
    Root --> Main["div.main-page (ref=contentRef, inert=!isPageReady)"]

    Main --> Slider["TrendingMediaCardSlider (Hero Top 10)"]
    Slider --> LatL["TrendingMediaCardLateral (side='left')"]
    Slider --> Hero["TrendingMediaCardMain (3D flip fronte/retro)"]
    Slider --> LatR["TrendingMediaCardLateral (side='right')"]

    Main --> CatLoop["14 × MediaCarousel (carouselSections.map)"]
    CatLoop -->|"loading / error"| Place["CarouselHeading + Skeleton / Alert + Retry"]
    CatLoop -->|"items.length > 0"| Car["Carousel (useCarouselNavigation)"]
    Car --> Head["CarouselHeading (useSingleLineFit)"]
    Car --> Cards["N × MediaCard"]

    Main --> Rev["ReviewSection (fuori scope)"]
```

#### Gestione degli stati UI per sezione

| Stato | `TrendingMediaCardSlider` | `MediaCarousel` (14 categorie) |
| :--- | :--- | :--- |
| **Loading iniziale** (`items=[]`, `loading=true`) | Box Hero shimmer con `data-catalog-loading="true"` e `role="status"` | `CarouselHeading` + 8 skeleton poster (`catalog-placeholder-track`) con `data-catalog-loading="true"` |
| **Successo** (`items.length > 0`) | Card centrale + 2 anteprime laterali (desktop) + controlli/dot + swipe | `Carousel` scrollabile orizzontalmente con `MediaCard` + auto-fill viewport |
| **Caricamento pagina successiva** (`isLoadingMore=true`) | N/A | Spinner compatto in coda alla track (`.carousel-loading`) |
| **Errore senza dati** (`items=[]`, `error!=null`) | Box errore `role="alert"` + pulsante `common.retry` (`onRetry`) | `CarouselHeading` + alert `role="alert"` + pulsante `common.retry` (`onRetry`) |
| **Vuoto senza errori** (`items=[]`, `loading=false`, `error=null`) | Ritorna `null` | Ritorna `null` |

---

### 2.2 Utilizzo degli Hooks e motivazioni

#### Hook usati direttamente in [Movies.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Movies.jsx)

| Hook | Codice / Dipendenze | Come funziona e perché viene usato |
| :--- | :--- | :--- |
| `useTranslation()` | `const { t, normalizedLang } = useTranslation()` | Legge lingua attiva (`'it-IT'` / `'en-US'`) e funzione di traduzione da `LanguageContext`; reagisce automaticamente al cambio lingua. |
| `useMovieViewModel({ language })` | Wrapper di `useViewModel` (`useState` + `useSyncExternalStore` + `useEffect` lingua/rete) | Sottoscrive la pagina allo snapshot immutabile di `sharedMovieVM` in modo tearing-safe (React 19). In `Movies.jsx` vengono **destrutturati solo slice e metodi usati** (mai l'intero oggetto `movieViewModel` nelle dipendenze di memo/effetti). |
| `useRef(null)` | `contentRef` | Fornisce a `usePageReady` il riferimento diretto al contenitore `.main-page` per ispezionare solo i nodi visibili nel viewport senza query globali su `document`. |
| `usePageReady(contentRef, movieState)` | [usePageReady.js](file:///C:/GitHub_Repositories/Cameos/src/utils/use/usePageReady.js) (`useState` + `useEffect` + `requestAnimationFrame` + `preloadImages`) | Attende esclusivamente il completamento di `[data-catalog-loading="true"]` e `.carousel-loading` **visibili nel viewport iniziale**, decodifica le relative immagini (`timeoutMs: 1200`) e `document.fonts.ready`, poi abilita `isPageReady = true` così i caroselli fuori schermo non bloccano l'apertura della pagina. |
| `useScrollToTop('movies', isPageReady)` | [domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L71-L86) | Imposta `history.scrollRestoration = 'manual'` (con cleanup simmetrico allo smontaggio) e riporta lo scroll a `(0, 0)` non appena `isPageReady` diventa `true`. |
| `useEffect` (fetch iniziale) | Deps: `[loadFilmsFeed, normalizedLang]` | Avvia il caricamento asincrono del feed film (`initialPages: 1`) al mount e al cambio lingua. Le azioni provengono da campi bound del ViewModel, quindi sono referenzialmente stabili. |
| `useMemo` (`carouselSections`) | Deps: `[upcomingMovies, categoryMovies, t]` | Costruisce la lista ordinata delle 14 sezioni tramite [getMovieCarouselSections](file:///C:/GitHub_Repositories/Cameos/src/utils/media/mediaCategoryPresentation.js#L4-L92) passando solo `{ upcomingMovies, categoryMovies }`: evita ricalcoli inutili quando cambiano altri campi di `movieViewModel` (es. `trendingMovies`, `categoryPagination`, `loading`). |
| `useMemo` (`loadMoreByCategory`) | Deps: `[loadMoviesFromCategory, loadUpcomingMovies, normalizedLang]` | Costruisce la mappa `{ [key]: () => void }` sulle chiavi statiche `MOVIE_CATEGORY_KEYS` inoltrando esplicitamente `language: normalizedLang`. È `useMemo` (non `useCallback`) perché produce un oggetto di 14 callback, impossibile da generare con `useCallback` dentro `.map()` per le Rules of Hooks. |
| `useMemo` (`retryByCategory`) | Deps: `[loadMoviesFromCategory, loadUpcomingMovies, normalizedLang]` | Costruisce una mappa stabile `{ [key]: () => void }` per il retry (`initialPages: 1`) di ciascuna delle 14 categorie, coerente con `loadMoreByCategory`, aggiornandosi solo al cambio lingua. |
| `useCallback` (`handleRetryTrending`) | Deps: `[loadTrendingMovies, normalizedLang]` | Callback stabile passata come `onRetry` a `TrendingMediaCardSlider`. |

#### Hook chiave nei componenti figli di `Movies.jsx`

- **`useCarouselNavigation`** ([useCarouselNavigation.js](file:///C:/GitHub_Repositories/Cameos/src/utils/use/useCarouselNavigation.js)): gestisce frecce sinistra/destra, `ResizeObserver`, prefetch allo scroll (`shouldTriggerLoadMore`), destinazione unica durante click multipli (`pendingNextScroll`) e auto-fill controllato delle righe sparse. Usa **`useEffectEvent`** (React 19) per invocare `onLoadMore` dai due `useEffect` senza ri-sottoscrivere `ResizeObserver` o dover sincronizzare ref in un `useEffect` senza dipendenze.
- **`useSingleLineFit`** ([domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L137-L161)): usato in `CarouselHeading` con `useLayoutEffect` + `ResizeObserver` + `document.fonts.ready` per scalare i titoli su una riga singola rispettando `--text-min-size` prima del paint, evitando flicker.
- **`useDevice`** (`DeviceContext`): usato in `TrendingMediaCardMain` (badge compatto `#rank` su mobile).

---

### 2.3 Componenti e Parametri (Props)

#### 1. `LoadingScreen` ([LoadingScreen.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/LoadingScreen.jsx))
| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `message` | `string` | `t('common.loading')` | Testo mostrato sotto lo spinner |
| `className` | `string` | `''` | Classi extra (`"catalog-loading-screen"` in `Movies.jsx`) |

#### 2. `TrendingMediaCardSlider` ([TrendingMediaCardSlider.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/TrendingMediaCardSlider.jsx))
Slider Hero con rotazione automatica ogni 7 s (in pausa su hover, focus tastiera `onFocus`/`onBlur` e mentre la card attiva è girata sul retro), swipe touch orizzontale e `safeCurrentIndex` per clamping sicuro se la lista cambia lunghezza.

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `items` | `Array<Movie\|Series>` | `[]` | Lista titoli trending (troncata a max 10) |
| `type` | `'movie' \| 'tv'` | `'movie'` | Determina route di dettaglio, getter titolo e badge stagioni/anno |
| `className` | `string` | `''` | Classi extra (`"mb-3"` in `Movies.jsx`) |
| `loading` | `boolean` | `false` | Mostra placeholder shimmer con `data-catalog-loading` quando `items` è vuoto |
| `error` | `Error \| string \| object \| null` | `null` | Mostra stato errore `role="alert"` quando `items` è vuoto |
| `onRetry` | `() => void` | `undefined` | Se fornito insieme a `error`, mostra il pulsante `common.retry` |

- **Figli interni**:
  - `TrendingMediaCardMain` ([TrendingMediaCardMain.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/TrendingMediaCardMain.jsx)): props `{ media, rank, slideDirection='', isFlipped=false, onToggleFlip, onAnimationEnd }`. Flip 3D spring con `motion/react` (`rotateY(0 ↔ 180)`, `useReducedMotion`): fronte con backdrop, badge, titolo compatto sotto i badge e pulsante `Dettagli Completi`; retro scuro senza immagine con titolo in verde smeraldo, trama completa e text-button in basso a destra. Cambio slide o ritorno alla pagina ripristinano sempre il fronte; nessun `key={currentIndex}` per non distruggere il focus.
  - `TrendingMediaCardLateral` ([TrendingMediaCardLateral.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/TrendingMediaCardLateral.jsx)): props `{ media, rank, side: 'left'|'right', animationClass='', onSelect }`. Anteprima laterale cliccabile/attivabile da tastiera (`role="button"`, `Enter`/`Space`) visibile su desktop (`d-none d-lg-block`).

#### 3. `MediaCarousel` ([MediaCarousel.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCarousel.jsx))
| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `title` | `string` *(req)* | — | Titolo del carosello |
| `subtitle` | `string` | `undefined` | Sottotitolo sopra il titolo |
| `categoryKey` | `string` | `undefined` | Genera il link alla pagina categoria (`APP_ROUTES.category(type, categoryKey)`) |
| `titleLink` | `string` | `undefined` | Link alternativo personalizzato se `categoryKey` non è passato |
| `items` | `Array<Object>` | `[]` | Lista media da renderizzare |
| `type` | `'movie' \| 'tv' \| 'mixed'` | `'movie'` | Tipo media per card e link categoria |
| `rows` | `1 \| 2` | `1` | Layout a 1 riga flex o 2 righe CSS grid |
| `upcoming` | `boolean` | `false` | Nasconde il badge rating sulle card (`true` per `section.key === 'upcoming'`) |
| `onLoadMore` | `() => any` | `undefined` | Callback per caricare la pagina successiva |
| `onRetry` | `() => void` | `undefined` | Callback del pulsante `common.retry` nello stato di errore |
| `hasMore` | `boolean` | `false` | Abilita paginazione e pulsante freccia destra oltre i card caricati |
| `isLoadingMore` | `boolean` | `false` | Mostra lo spinner `.carousel-loading` in coda e blocca richieste duplicate |
| `loading` | `boolean` | `false` | Mostra 8 card skeleton con `data-catalog-loading` quando `items` è vuoto |
| `error` | `Error \| string \| object \| null` | `null` | Mostra blocco errore `role="alert"` quando `items` è vuoto |

- **Figli interni e isolamento render (React Compiler)**: grazie a **React Compiler** ([react-compiler.md](file:///C:/GitHub_Repositories/Cameos/docs/react-compiler.md)) e alla costante `EMPTY_ITEMS` condivisa in [mediaCategoryPresentation.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/mediaCategoryPresentation.js), `MediaCarousel`, `MediaCard` e `TrendingMediaCardSlider` mantengono il normale `export default function` senza wrapper `React.memo` manuali. Combinati con `loadMoreByCategory` / `retryByCategory` stabili e `mergeCategoryPatch` nel ViewModel, il `loadMore` di un carosello ri-renderizza **esclusivamente** il `Carousel` e le card della categoria attiva, lasciando a `0` re-render gli altri 13 `Carousel`, le loro `MediaCard` e lo slider Hero.
  - `Carousel` ([Carousel.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/Carousel.jsx)): props `{ header, children, itemCount, className, headerClassName, trackClassName, previousLabel, nextLabel, scrollDistance='page', onLoadMore, hasMore, isLoadingMore }`.
  - `CarouselHeading` ([CarouselHeading.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/CarouselHeading.jsx)): props `{ title, subtitle, as='h3', className, subtitleClassName='text-success', titleLink }`.
  - `MediaCard` ([MediaCard.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCard.jsx)): props `{ item, type='movie', upcoming=false, showType=false, variant='default', role=null }`. Risolve titolo e poster localizzati nella lingua corrente (`langKey`) con `srcSet` responsive (`buildTmdbSrcSet`: `w185`/`w342`/`w500`), `sizes`, `decoding="async"` e fallback su `IMAGE_PLACEHOLDERS.POSTER`.

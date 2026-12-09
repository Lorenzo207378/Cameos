# Documentazione Pagina `MovieDetail.jsx`

Documentazione tecnica della pagina [MovieDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieDetail.jsx), responsabile della scheda di dettaglio di un singolo film (`/movie/:id`).

> **Nota di perimetro:** la barra preferenze utente ([MediaPreferencesBar.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaPreferencesBar.jsx)) e la sezione Recensioni ([ReviewSection.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/ReviewSection.jsx), `getReviewsForTarget` da `catalogData.js`, `ReviewViewModel` / `UserViewModel`) sono sviluppate su un branch separato e sono trattate qui solo come segnaposto strutturale.

---

## Parte 1 — Fetch dei Dati (Architettura, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica rigorosamente l'architettura **MVVM unidirezionale** (`View -> ViewModel -> Repository -> Backend -> ApiService / IndexedDB -> Models`): `MovieDetail.jsx` non importa né interroga mai Repository, Backend, `ApiService` o `IndexedDBService`.

```mermaid
flowchart LR
    View["MovieDetail.jsx (View)"] --> MVM["MovieViewModel\n(sharedMovieVM)"]
    View --> CVM["CameoViewModel\n(getMovieCastAndCameos sincrono)"]

    MVM --> MRepo["MovieRepository\n(STORES.MOVIES, TTL 5m)"]
    CVM --> CRepo["CameoRepository\n(delega pura, zero I/O)"]

    MRepo <--> IDB[("IndexedDBService\nSTORES.MOVIES")]

    MRepo --> MBack["MovieBackend\n(extends BaseBackend)"]
    CRepo --> CBack["CameoBackend"] --> Class["cameoClassification.js\n(extractCameosFromMovieCast)"]

    MBack --> API["ApiService + ApiServiceHelpers\n(1 GET nella lingua attiva + append)"]
    API --> TMDB[("TMDB API v3\nGET /movie/{id}")]
```

Al mount su `/movie/:id`, `MovieDetail.jsx` esegue **un solo flusso di rete** e **una derivazione sincrona in memoria**:

1. **Dettagli completi del film (`selectedMovie`)**: `MovieViewModel.loadMovieDetails({ movieId: id, appendCredits: true, language: normalizedLang })` esegue **1 GET** verso `/movie/{id}?append_to_response=credits,watch/providers,videos,recommendations,similar,images&include_image_language=<lang>,null&include_video_language=<lang>,en,null` nella lingua attiva (`normalizedLang`) e restituisce un modello [Movie](file:///C:/GitHub_Repositories/Cameos/src/models/Movie.js) completo di cast, crew, provider streaming, immagini, trailer e singola pagina di media correlati (`relatedMedia`, uniti e ordinati con priorità ai generi condivisi da [relatedMedia.js](file:///C:/GitHub_Repositories/Cameos/src/models/utils/relatedMedia.js)).
2. **Cast disgiunto e camei del film (`cast`, `cameos`)**: invece di effettuare un'ulteriore GET su `/movie/{id}`, la pagina delega al ViewModel `CameoViewModel.getMovieCastAndCameos(movie, { language: normalizedLang })` → `extractMovieCameos` → `CameoRepository.extractCameosFromMovie` → `CameoBackend.extractCameosFromMovie` → `extractCameosFromMovieCast` ([cameoClassification.js](file:///C:/GitHub_Repositories/Cameos/src/backend/cameos/cameoClassification.js)) e filtra i camei dal cast nel ViewModel via `excludeCameosFromCast`. Questo garantisce **0 richieste HTTP aggiuntive**, **0 logica di filtraggio nella View** e piena disponibilità offline dei camei ogni volta che il film nella lingua attiva è presente in `STORES.MOVIES`.
3. **Carosello "Potrebbe interessarti anche" (`movie.relatedMedia`)**: renderizzato via [MediaCarousel](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCarousel.jsx) (`type="movie"`) subito dopo `CameoCarousel` e prima di `ReviewSection`. Mostra i film correlati estratti dalla singola pagina di `recommendations` + `similar` con **0 chiamate extra**, auto-hide se vuoto e cache offline inclusa nel record `STORES.MOVIES`.

---

### 1.2 Layer ViewModel (`MovieViewModel`, `CameoViewModel`, `BaseViewModel`)

- **Istanziazione e sottoscrizione**:
  - `useMovieViewModel({ language: normalizedLang })` sottoscrive il singleton di sessione `sharedMovieVM` ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js#L55-L101)) tramite `useSyncExternalStore`.
  - `useCameoViewModel({ language: normalizedLang })` fornisce `getMovieCastAndCameos` con identità stabile (bound method del ViewModel), senza accoppiare la logica euristica dei camei al modello [Movie](file:///C:/GitHub_Repositories/Cameos/src/models/Movie.js) né filtrare il cast nella View.
- **Caricamento dettagli (`MovieViewModel.loadMovieDetails`)** ([MovieViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/movies/MovieViewModel.js#L254-L293)):
  - Mantiene deliberatamente l'operazione isolata in `MovieViewModel` (senza un wrapper generico condiviso con `SeriesViewModel`), così da poter evolvere logiche specifiche del dominio film senza accoppiamenti rigidi, rispettando però la stessa pipeline difensiva in 5 stadi.
- **Derivazione cast & camei (`CameoViewModel.getMovieCastAndCameos`)** ([CameoViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/cameos/CameoViewModel.js)):
  - Funzione sincrona pura sul ViewModel: se `movie` è `null` restituisce `{ cast: [], cameos: [] }`, altrimenti deriva `cameos` via `extractMovieCameos` e filtra `movie.cast` tramite `excludeCameosFromCast` senza modificare lo stato osservabile né attivare `loading`.

#### Struttura in 5 stadi del recupero dettagli (`loadMovieDetails`)

| Passo | Responsabilità | Implementazione in `MovieViewModel` | Problema prevenuto |
| :--- | :--- | :--- | :--- |
| **1. Normalizzazione argomenti** | Adattatore dual-signature (oggetto opzioni + posizionale legacy) | Risolve `movieId = movieIdOrParams.movieId ?? movieIdOrParams.id` (o argomento posizionale) e costruisce `params = { movieId, appendCredits, language, force? }`. | Retrocompatibilità con test/chiamanti legacy e supporto uniforme a `force: true` su retry. |
| **2. Validazione route (early exit)** | Guard numerico prima di ogni stato o I/O | Verifica `isValidNumericParam(movieId)` ([BaseViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/BaseViewModel.js#L10-L17), intero positivo `> 0`); su ID assenti o malformati (es. `/movie/abc`, `0`, `-1`) ritorna subito `null`. | Evita chiamate TMDB invalide (`/movie/abc`) e impedisce che `isMovieLoading` resti bloccato su `<LoadingScreen />`. |
| **3. Tracking richiesta & loading isolato** | Identità della richiesta su singleton condiviso | Crea `requestToken = {}`, lo assegna a `this._latestMovieRequest` e imposta `{ requestedMovieId: params.movieId, movieError: null }`. Il selettore `isMovieLoading(id)` ([MovieViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/movies/MovieViewModel.js#L230)) delega a `_isEntityDetailLoading` ([BaseViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/BaseViewModel.js#L177-L180)). | Isola il caricamento del film dalle altre operazioni di `sharedMovieVM` (catalogo/ricerca) ed elimina il flash `"Film non trovato"` prima del mount effect. |
| **4. Esecuzione protetta (`runAsync`)** | Concorrenza, immutabilità e gestione errori non-throwing | Esegue `this.runAsync('loadMovieDetails', ..., (selectedMovie) => ({ selectedMovie, movieError: null }))` ([BaseViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/BaseViewModel.js#L191-L232)). | Il contatore `_requestCounters` scarta risposte out-of-order; `setState` congela lo stato (`Object.freeze`) e notifica solo su diff reale; gli errori non generano unhandled rejection. |
| **5. Isolamento errore & guard anti-stale** | Commit condizionale di `movieError` | Cattura `requestError` nel `try/catch` locale e fa `setState({ movieError: requestError })` solo se `movie === null && this._latestMovieRequest === requestToken && requestError !== null`. In `clearSelection()` ([MovieViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/movies/MovieViewModel.js#L301-L304)) azzera `_latestMovieRequest`, `requestedMovieId` e `movieError`. | Impedisce che una lista/ricerca parallela azzeri l'errore del film (`state.error`), che un fallimento lento sovrascriva un retry riuscito sullo stesso `movieId` o dopo `clearSelection()`, e distingue vero not-found (`null`) da errore rete. |

> **Perché serve `requestToken` (`{}`):** `requestedMovieId` è salvato in stato come valore primitivo (`number | string`), quindi due chiamate ravvicinate sullo **stesso** `movieId` (es. primo fetch lento + retry veloce o remount) avrebbero entrambe `requestedMovieId === id`. Creando un nuovo oggetto `const requestToken = {}` ad ogni invocazione (in JavaScript `{}` è uguale con `===` solo a se stesso), `this._latestMovieRequest === requestToken` identifica in modo univoco la singola esecuzione: se la richiesta più vecchia va in timeout dopo il successo della seconda — o dopo `clearSelection()`, che imposta `_latestMovieRequest = null` — il confronto fallisce e l'errore obsoleto viene scartato.

---

### 1.3 Snodo Centrale: Layer Repository (`BaseRepository`, `MovieRepository`, `CameoRepository`)

#### Dettagli film (`MovieRepository.getMovieDetails`)
[MovieRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/movies/MovieRepository.js#L197-L210) delega a [BaseRepository._executeEntityDetails](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L343-L382):

1. **Separazione record completi vs sommari**:
   - Store IndexedDB: `STORES.MOVIES` (`cameos_pwa_db` v3, [IndexedDBService.js](file:///C:/GitHub_Repositories/Cameos/src/storage/IndexedDBService.js)).
   - Chiave di cache per dettagli completi (`appendCredits !== false`): `movie:<id>:<lang>` con flag `isComplete: true` e `cachedAt`.
   - Chiave per richieste parziali (`appendCredits === false`): `movie:<id>:<lang>:basic` con `isComplete: false`.
   - I record sommari salvati dalle liste catalogo (`isComplete: false`) non soddisfano mai `isRecordValid` per una richiesta completa e non possono mai sovrascrivere un record completo (`shouldReplace: (existing) => !existing`).
2. **Deduplicazione in-flight e TTL 5 minuti (`executeCatalogQuery`)**:
   - Richieste concorrenti per la stessa chiave (es. StrictMode in dev) condividono la stessa `Promise` in `this._catalogRequests`.
   - Con `force: false`, un record completo con `Date.now() - cachedAt < 300_000 ms` viene servito subito da IndexedDB re-idratato in `new Movie(record.data)` (incluse istanze [WatchProvider](file:///C:/GitHub_Repositories/Cameos/src/models/WatchProvider.js) e [Trailer](file:///C:/GitHub_Repositories/Cameos/src/models/Trailer.js)).
3. **Network-First con fallback offline isolato per lingua (`_getLocalEntity`)** ([BaseRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js)):
   - Online: interroga `MovieBackend.getMovieDetails` nella lingua attiva, salva il record `isComplete: true` sotto `movie:<id>:<lang>` (lasciando intatte eventuali copie in altre lingue) e lo restituisce.
   - Offline o su errore di rete (anche con `force: true`): cerca esclusivamente tra i record con `record.language === lang` (prima sulla chiave esatta `movie:<id>:<lang>`, poi filtrando l'indice `id` per la stessa lingua, preferendo `isComplete: true`). Non esiste alcun fallback cross-lingua: se offline manca la copia nella lingua attiva, rilancia un errore controllato che fa mostrare a `MovieDetail.jsx` lo stato di errore con pulsante `Riprova`. Per il flusso completo vedi [repository-and-cache.md](file:///C:/GitHub_Repositories/Cameos/docs/repository-and-cache.md).

#### Derivazione camei (`CameoRepository.extractCameosFromMovie`)
[CameoRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/cameos/CameoRepository.js) espone un delegato sincrono privo di I/O (`this.backend.extractCameosFromMovie(movie, options)`), speculare al già esistente `extractCameosFromGuestStars`.

---

### 1.4 Layer Backend, Classificazione Camei & Sorgente Remota

- **`MovieBackend.getMovieDetails`** ([MovieBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/movies/MovieBackend.js)) → **`ApiService.getMovieDetails`** → **`_fetchDetail`** ([ApiService.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js)):
  - Esegue **1 GET** verso `GET /movie/{id}` nella lingua attiva con `append_to_response=credits,watch/providers,videos,recommendations,similar,images`, `include_image_language=<langKey>,null` e `include_video_language=<langKey>,en,null` (oppure `en,null` se già in inglese).
  - `enrichWithImageUrls` ([ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js)) seleziona gli URL di `posterUrl` e `backdropUrl` dalla galleria `images` per la lingua richiesta (con fallback ai `*_path` di TMDB) e ripulisce i campi grezzi. Per i dettagli completi di costruzione URL e immagini vedi [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md).
  - Restituisce `new Movie(data)`, in cui `dedupeCast` ([formatters.js](file:///C:/GitHub_Repositories/Cameos/src/utils/formatters.js)) fonde eventuali crediti duplicati dello stesso attore, `formatWatchProviders` normalizza/reidrata le piattaforme streaming in istanze `WatchProvider` e `formatTrailers` normalizza i trailer YouTube/Vimeo.
- **Classificazione pura camei (`cameoClassification.js`)** ([cameoClassification.js](file:///C:/GitHub_Repositories/Cameos/src/backend/cameos/cameoClassification.js)):
  - `MAIN_CAST_CUTOFF = 8`: soglia che separa il cast principale (primi 8 attori accreditati) dai ruoli secondari; `DEFAULT_CAMEO_MIN_POPULARITY = 2`: soglia unificata condivisa con film, serie, episodi e pagina persona (`CameoBackend.getActorMovieCameos`).
  - `extractCameosFromMovieCast(movieData, { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, excludeMainCast = false })`:
    1. Raggruppa eventuali crediti ripetuti per lo stesso attore (`order` minimo, popolarità massima, ruoli fusi via `mergeCharacterRoles`), analizza i ruoli tramite `analyzeCameoRole` (rileva `self`/`himself`/`herself`/`se stesso`/`cameo`/`uncredited` o corrispondenza col nome dell'attore) e verifica `isFamousGuest = (order || 0) >= 8 && popularity >= minPopularity`.
    2. Costruisce istanze [Cameo](file:///C:/GitHub_Repositories/Cameos/src/models/Cameo.js) complete di `cameoBadge` (`Cameo (Se stesso)`, `Cameo`, `Special Guest Star`) e `mediaTitle` nella lingua attiva.
    3. Ordina gli elementi evidenziati per popolarità decrescente.
    4. Quando `excludeMainCast: true` (default di `CameoBackend.extractCameosFromMovie`), applica `excludeMainCastCameos` per rimuovere i primi 8 attori del cast principale anche se accreditati come `"Himself"`/`"Self"`.
    5. `CameoViewModel.getMovieCastAndCameos` rimuove dal `cast` restituito alla View gli attori già presenti in `cameos` tramite `excludeCameosFromCast` ([formatters.js](file:///C:/GitHub_Repositories/Cameos/src/utils/formatters.js)), mantenendo `CastCarousel` e `CameoCarousel` strettamente disgiunti.

---

### 1.5 Giustificazione dei parametri impiegati

| Parametro | Layer / Chiamata | Valore in `MovieDetail.jsx` | Motivazione tecnica |
| :--- | :--- | :--- | :--- |
| `movieId` / `id` | `useParams()` → `loadMovieDetails` | `:id` dalla route `/movie/:id` | Identifica univocamente il film su TMDB, isola `isMovieLoading(id)` e compone la chiave IndexedDB `movie:<id>:<lang>`. |
| `appendCredits` | `loadMovieDetails` → `MovieRepository` | `true` | Richiede `credits,watch/providers,videos,recommendations,similar,images` in **1 sola GET** nella lingua attiva e marca il record IndexedDB come `isComplete: true`. |
| `language` / `normalizedLang` | Hook → VM → Repo → API / `extractMovieCameos` | `'it-IT'` o `'en-US'` | Determina lingua del fetch TMDB, partizionamento cache `movie:<id>:<lang>` e `mediaTitle` dei camei; al cambio lingua `useEffect` interroga `MovieRepository` (TTL hit locale immediato se la copia è fresca, altrimenti 1 GET nella nuova lingua). |
| `force` | `handleRetryMovie` → `loadMovieDetails` | `true` (solo su Retry) | Su errore rete/cache, forza il bypass del TTL di 5 minuti se online, mantenendo il fallback automatico su IndexedDB se offline. |
| `minPopularity` | `extractMovieCameos` (default `DEFAULT_CAMEO_MIN_POPULARITY`) | `2` (omesso nella View) | Soglia unificata di popolarità TMDB (`cameoClassification.js`) per promuovere a `Special Guest Star` gli attori accreditati oltre le prime 8 posizioni (`order >= 8`), simmetrica con `PersonDetail`. |
| `excludeMainCast` | `extractMovieCameos` (default) | `true` | Evita che protagonisti già in cima a `CastCarousel` compaiano anche in `CameoCarousel` (es. attori che interpretano se stessi in meta-film). |
| `size` | `movie.getBackdropUrl(langKey, getDetailBackdropSize(isMobile))` | `'w780'` (mobile) / `'w1280'` (desktop) | Richiede direttamente al modello la variante adeguata al viewport tramite `getDetailBackdropSize(isMobile)` ([imageUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/imageUtils.js)), riutilizzata identica anche da `MediaTrailerCard` per evitare doppi download. |
| `langKey` | Getter di `Movie` in `MovieDetail`, `MediaOverview`, `MediaDetail` | `'it'` o `'en'` | Parametro esplicito su `getTitle`, `getTagline`, `getOverview`, `getGenres`, `getRuntime`, `getBudget`, `getRevenue`, `getStatusLabel`, `getPosterUrl`, `getBackdropUrl` per tradurre live senza dipendere da `localStorage`. |

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e gestione degli stati (Loading, Errore, Not-Found, Cambio lingua)

La route `/movie/:id` in `App.jsx` monta `<MovieDetail key={pathname} />`, garantendo un reset pulito di stati locali e modali al passaggio da un film a un altro.

```mermaid
flowchart TD
    Route["MovieDetail.jsx (/movie/:id)"]
    Route -->|"!loading && !movie && movieError"| Err["PageNotFound (role='alert' + Riprova + Home/Indietro)"]
    Route -->|"!loading && !movie && !movieError"| NF["PageNotFound (404 generica + Home/Indietro)"]
    Route -->|"!isPageReady || !movie"| Loader["LoadingScreen"]
    Route -->|"isPageReady && movie"| Page["div.film-detail-page"]

    Page --> Bg["DetailBackdrop (w780 mobile / w1280 desktop)"]
    Page --> Content["div.carousel-page-padding"]
    Content --> TopBar["Top Bar: Pulsante Indietro + MediaTrailerCard"]
    Content --> Heading["Hero: h1 movieTitle + p movieTagline"]
    Content --> Grid["section.row (col-lg-8 + col-lg-4)"]
    Grid --> Left["col-lg-8: MediaOverview + MediaProvidersSection (desktop) + MediaPreferencesBar (fuori scope)"]
    Grid --> Right["col-lg-4: MediaDetail (scheda tecnica + poster)"]
    Content --> MobileModal["MediaProvidersSection (isModal, solo mobile)"]
    Content --> Cast["CastCarousel (cast filtrato senza camei)"]
    Content --> Crew["CrewCredits (directors, writers)"]
    Content --> Cameos["CameoCarousel (cameos derivati)"]
    Content --> Reviews["ReviewSection (fuori scope)"]
```

#### Stati di visualizzazione
- **Loading iniziale**: mostra [LoadingScreen](file:///C:/GitHub_Repositories/Cameos/src/components/LoadingScreen.jsx) finché `movie` non corrisponde a `id`, `!loading` è vero e `useMovieImagesReady(movieId, backdropSrc)` ha decodificato il backdrop (con timeout di sicurezza `1200 ms`).
- **Rivelazione sticky al cambio lingua (`revealedMovieId`)**: una volta che `isReadyNow` diventa `true` per `movieId === String(id)`, `revealedMovieId` memorizza `movieId`. Al cambio lingua `IT <-> EN`, la pagina **resta montata senza mostrare `LoadingScreen`** mentre `loadMovieDetails` risolve la copia nella nuova lingua tramite `MovieRepository` (cache TTL o 1 GET remoto) e aggiorna titolo, tagline, trama, generi, durata, budget, incassi, stato, provider, trailer e camei.
- **Errore di rete/offline vs Risorsa non trovata e route malformate**: la pagina filtra `activeMovieError = String(requestedMovieId) === String(id) ? movieError : null`. Quando `!loading && !movie`, renderizza [PageNotFound](file:///C:/GitHub_Repositories/Cameos/src/pages/PageNotFound.jsx): se `activeMovieError` è valorizzato riceve `onRetry={handleRetryMovie}` (`role="alert"`, `t('common.error')`, `Riprova` + `Torna alla Home` + `Torna indietro`); altrimenti (inclusi URL malformati non numerici come `/movie/abc`, bloccati a 0 chiamate di rete) mostra la vista 404 generica senza `role="alert"`.

---

### 2.2 Utilizzo degli Hooks e motivazioni

#### Hook usati direttamente in [MovieDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieDetail.jsx)

| Hook | Codice / Dipendenze | Come funziona e perché viene usato |
| :--- | :--- | :--- |
| `useParams()` | `const { id } = useParams()` | Estrae l'identificativo film dal segmento `:id` di React Router. |
| `useTranslation()` | `const { t, langKey, normalizedLang } = useTranslation()` | Legge dizionario, chiave corta (`'it'` / `'en'`) per i getter del modello e tag esteso (`'it-IT'` / `'en-US'`) per il ViewModel. |
| `useDevice()` | `const { isMobile } = useDevice()` | Alterna `MediaProvidersSection` inline (desktop) vs modale + pulsante mobile nella barra azioni, e adatta spaziatura/titolo sezione recensioni. |
| `useMovieViewModel({ language })` | Destrutturati `selectedMovie`, `requestedMovieId`, `movieError`, `isMovieLoading`, `loadMovieDetails` | Sottoscrive `sharedMovieVM` in modo tearing-safe, filtrando `movieError` rispetto a `requestedMovieId === id` e passando solo i campi usati alle dipendenze di hook e callback. |
| `useCameoViewModel({ language })` | Destrutturato `getMovieCastAndCameos` | Espone cast filtrato e camei derivati dal ViewModel mantenendo la View puramente presentazionale. |
| `useState` | `isReviewModalOpen`, `isProvidersModalOpen`, `revealedMovieId` | Controlla apertura modali e stato sticky di avvenuta rivelazione della pagina per il film corrente. |
| `useEffect` (fetch iniziale / cambio lingua) | Deps: `[id, normalizedLang, loadMovieDetails]` | Avvia `loadMovieDetails({ movieId: id, appendCredits: true, language: normalizedLang })` al mount, al cambio `id` e al cambio lingua (delegando a `MovieRepository` il lookup TTL per lingua). |
| `useCallback` (`handleRetryMovie`) | Deps: `[id, normalizedLang, loadMovieDetails]` | Callback stabile passata a `PageNotFound.onRetry` per forzare il ricaricamento (`force: true`). |
| `useMemo` (`cast`, `cameos`) | Deps: `[movie, normalizedLang, getMovieCastAndCameos]` | Ricalcola in memoria `{ cast, cameos }` disgiunti solo quando cambia `movie` o la lingua attiva. |
| `useMovieImagesReady(movieId, backdropSrc)` | [imageUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/imageUtils.js#L70-L74) | Precarica e decodifica il backdrop HTTP con timeout `1200 ms` e cleanup anti-stale prima del reveal iniziale. |
| `useScrollToTop(id, isPageReady)` | [domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L71-L86) | Imposta `history.scrollRestoration = 'manual'` (ripristinandolo all'unmount) e porta lo scroll a `(0, 0)` a pagina pronta. |
| `useGoBack(APP_ROUTES.movies)` | [domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L55-L60) | Torna alla route precedente nella cronologia interna oppure ripiega su `/movies` in caso di ingresso diretto via URL. |

#### Hook chiave nei componenti figli di `MovieDetail.jsx`

- **`useModal(isOpen, onClose)`** ([domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L16-L51)): gestisce `<dialog>` nativo (`showModal()`, focus trap del browser, chiusura su `Escape` e click sul backdrop, lock coordinato di `document.body.style.overflow` via `openDialogs` Set condiviso e ripristino del focus al chiamante). Usato da `MediaTrailerCard` e `MediaProvidersSection` (modalità mobile).
- **`useNetwork()`** ([NetworkContext.jsx](file:///C:/GitHub_Repositories/Cameos/src/contexts/NetworkContext.jsx#L50-L61)): usato da `MediaTrailerCard` per rilevare lo stato offline e azzerare `isOpen` / `showOfflineNotice` sulle transizioni online ↔ offline tramite pattern `prevIsOffline` in render.
- **`useCarouselNavigation`** ([useCarouselNavigation.js](file:///C:/GitHub_Repositories/Cameos/src/utils/use/useCarouselNavigation.js)) e **`useSingleLineFit`** ([domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L137-L161)): usati da `CastCarousel` e `CameoCarousel` tramite `Carousel` e `CarouselHeading`.

---

### 2.3 Componenti e Parametri (Props)

#### 1. `DetailBackdrop` ([MediaDetailLayout.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaDetailLayout.jsx)) e `PageNotFound` ([PageNotFound.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/PageNotFound.jsx))
Componenti condivisi tra `MovieDetail.jsx`, `TVSeriesDetail.jsx` e `TVSeriesEpisodeDetail.jsx` (con `PageNotFound` usata uniformemente in tutta l'app per 404 ed errori full-page).

| Componente | Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- | :--- |
| `DetailBackdrop` | `src` | `string \| null` | `null` | Immagine backdrop full-bleed con overlay gradiente o placeholder scuro |
| `PageNotFound` | `onRetry` | `() => void` | `undefined` | Senza `onRetry`: vista 404 generica (`Torna alla Home` + `Torna indietro`); con `onRetry`: stato errore `role="alert"` con `Riprova` + `Torna alla Home` + `Torna indietro` |

#### 2. `MediaTrailerCard` ([MediaTrailerCard.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaTrailerCard.jsx))
Anteprima compatta (desktop) o pillola (mobile) che apre un `<dialog>` nativo via `createPortal` con selettore YouTube/Vimeo e gestione stato offline. Usa `getDetailBackdropSize(isMobile)` per riutilizzare esattamente l'URL backdrop/still già caricato dalla pagina senza richieste extra.

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `media` | `Movie \| Series \| Season \| Episode \| null` | — | Modello sorgente per `getTrailersByPlatform(langKey)` e cover |
| `placement` | `'corner' \| 'inline'` | `'corner'` | Posizionamento CSS del trigger |
| `variant` | `'auto' \| 'card'` | `'auto'` | `'auto'` usa la pillola su mobile e la card 16:9 su desktop/tablet; `'card'` forza la card 16:9 su tutti i viewport |
| `fallbackImage` | `string \| null` | `null` | Immagine di ripiego se backdrop/still non disponibili |
| `ctaLabel` | `string` | `''` | Etichetta custom (default `t('detail.watchTrailer')`) |

#### 3. `MediaOverview` ([MediaOverview.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaOverview.jsx))
Mostra generi localizzati (`media.getGenres(langKey)`), sinossi espandibile/collassabile su mobile, badge tipo/upcoming, anno, durata (`media.getRuntime(langKey)`) e pillole rating TMDb + Cameos (`MediaRatingPill`, con icona vettoriale unificata `app-icon.svg`).

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `media` | `Object` | — | Modello `Movie`, `Series` o `Episode` |
| `type` | `'movie' \| 'tv' \| 'episode'` | `'movie'` | Adatta campi mostrati (anno, durata vs stagioni, rating) |

#### 4. `MediaDetail` ([MediaDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaDetail.jsx))
Scheda tecnica laterale (collassabile su mobile) con poster responsive (`buildTmdbSrcSet` + `sizes` + `onError` che azzera `srcset` prima del fallback `IMAGE_PLACEHOLDERS`), titolo originale, data di uscita formattata, durata, lingua originale, budget, incassi, stato localizzato e case di produzione.

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `media` | `Object \| null` | — | Modello `Movie`, `Series` o `Episode` |
| `type` | `'movie' \| 'tv' \| 'episode'` | `'movie'` | Seleziona lo schema di righe tecniche |

#### 5. `MediaProvidersSection` ([MediaProvidersSection.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaProvidersSection.jsx)) e `MediaProviders` ([MediaProviders.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaProviders.jsx))
Visualizza le piattaforme streaming per categoria (`subscription`, `freeStream`, `rent`, `buy`) consumando istanze [WatchProvider](file:///C:/GitHub_Repositories/Cameos/src/models/WatchProvider.js) già normalizzate/reidratate dal modello `Movie`.

| Componente | Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- | :--- |
| `MediaProvidersSection` | `media` | `Object` | — | Modello contenente `watchProviders` |
| `MediaProvidersSection` | `isModal` | `boolean` | `false` | `false` = card inline desktop; `true` = `<dialog>` modale mobile |
| `MediaProvidersSection` | `isOpen` | `boolean` | `false` | Stato apertura della modale mobile |
| `MediaProvidersSection` | `onClose` | `() => void` | `undefined` | Callback chiusura modale |
| `MediaProviders` | `label` | `string` | `''` | Etichetta localizzata della categoria |
| `MediaProviders` | `badgeClass` | `string` | `'bg-secondary'` | Classe badge Bootstrap |
| `MediaProviders` | `items` | `Array<WatchProvider>` | `[]` | Lista provider con `displayName` e `getLogoUrl(langKey)` |

#### 6. `CastCarousel`, `CrewCredits`, `CameoCarousel`
- **`CastCarousel`** ([CastCarousel.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/CastCarousel.jsx)): props `{ cast=[], title, limit=20, onLoadMore, hasMore=false, isLoadingMore=false, showRoles=true }`. Renderizza fino a `limit` card [PersonCard](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonCard.jsx) (`variant="cast"`); usa `t('cast.title')` se `title` non è fornito.
- **`CrewCredits`** ([CrewCredits.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/CrewCredits.jsx)): props `{ directors=[], writers=[], creators=[], className='' }`. Deduplica via `dedupeCrew` e renderizza badge linkati a `/person/:id` (`CreditBadge`).
- **`CameoCarousel`** ([CameoCarousel.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/cameo/CameoCarousel.jsx)): props `{ title, cameos=[], onLoadMore, hasMore=false, isLoadingMore=false }`. Ritorna `null` se non ci sono camei; renderizza avatar circolari `PersonCard` (`variant="cameo"`).

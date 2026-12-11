# Documentazione Pagina `PersonDetail.jsx`

Documentazione tecnica della pagina [PersonDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/PersonDetail.jsx), responsabile della scheda di dettaglio di un attore, regista, sceneggiatore o produttore (`/person/:id` e alias `/actor/:id`).

> **Nota di perimetro:** questa pagina non monta componenti dell'area Utente/Preferenze/Recensioni (`MediaPreferencesBar`, `ReviewSection`).

---

## Parte 1 — Fetch dei Dati (Architettura, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica rigorosamente l'architettura **MVVM unidirezionale** (`View -> ViewModel -> Repository -> Backend -> ApiService / IndexedDB -> Models`), allineata 1:1 a [MovieDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieDetail.jsx), [TVSeriesDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesDetail.jsx) e [TVSeriesEpisodeDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesEpisodeDetail.jsx): `PersonDetail.jsx` non importa né interroga mai Repository, Backend, `ApiService` o `IndexedDBService`.

```mermaid
flowchart LR
    View["PersonDetail.jsx (View)"] --> PVM["PersonViewModel\n(sharedPersonVM + personFilmography.js)"]
    View --> CVM["CameoViewModel\n(extractActorCameos sincrono)"]

    PVM --> PRepo["PersonRepository\n(STORES.PERSONS)"]
    CVM --> CRepo["CameoRepository\n(delega pura, zero I/O)"]

    PRepo <--> IDB[("IndexedDBService\nSTORES.PERSONS")]

    PRepo --> PBack["PersonBackend\n(getPersonProfile)"]
    CRepo --> CBack["CameoBackend"] --> Class["cameoClassification.js\n(extractAllActorCareerCameos)"]

    PBack --> API["ApiService + ApiServiceHelpers\n(1 GET nella lingua attiva + append)"]
    API --> TMDB[("TMDB API v3\nGET /person/{id}")]
```

Al mount su `/person/:id` (o `/actor/:id`), `PersonDetail.jsx` esegue **un solo flusso di rete** e **due derivazioni sincrone in memoria**:

1. **Profilo e filmografia (`personProfile`, `filmography`)**: `PersonViewModel.loadPersonFilmography({ personId: id, language: normalizedLang })` chiama `PersonRepository.getPersonProfile` (**1 sola GET** verso `/person/{id}?append_to_response=tv_credits,movie_credits&language=<lang>` nella lingua attiva, salvato nel solo store `STORES.PERSONS`) e deriva in memoria `{ profile: Person, cast, crew }` tramite `buildPersonFilmography` ([personFilmography.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/personFilmography.js)).
2. **Camei di carriera (`cameos`)**: invece di lanciare chiamate di rete duplicate per camei film/TV, la pagina deriva i camei in memoria dal modello [Person](file:///C:/GitHub_Repositories/Cameos/src/models/Person.js) già caricato (che conserva `movieCredits` e `tvCredits`) tramite `CameoViewModel.extractActorCameos(activeProfile)` → `CameoRepository.extractActorCameos` → `CameoBackend.extractActorCameos` → `extractAllActorCareerCameos` ([cameoClassification.js](file:///C:/GitHub_Repositories/Cameos/src/backend/cameos/cameoClassification.js)). Questo garantisce **0 GET extra** (`-67%` richieste rispetto alle 3 GET storiche), **0 store IndexedDB duplicati** e piena disponibilità offline non appena la persona nella lingua attiva è in cache.

---

### 1.2 Layer ViewModel (`PersonViewModel`, `CameoViewModel`, `BaseViewModel`)

- **Istanziazione e sottoscrizione**:
  - `usePersonViewModel({ language: normalizedLang })` sottoscrive il singleton di sessione `sharedPersonVM` ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js#L106-L137)) tramite `useSyncExternalStore`, eliminando flash di `<LoadingScreen />` al ritorno indietro da un film o una serie dell'attore.
  - `PersonViewModel.static stateSelectors = ['getPersonPageData', 'isPersonLoading']` assicura che React Compiler ricalcoli i selettori sincronizzati allo snapshot `state`, mantenendo stabile l'identità di `loadPersonFilmography`.
  - `useCameoViewModel({ language: normalizedLang })` fornisce l'azione pura `extractActorCameos(person)` senza stato né I/O di rete.
- **Pipeline difensiva a 5 stadi (`PersonViewModel.loadPersonFilmography`)** ([PersonViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/PersonViewModel.js#L77-L135)):

| Passo | Responsabilità | Implementazione in `PersonViewModel` | Problema prevenuto |
| :--- | :--- | :--- | :--- |
| **1. Normalizzazione argomenti** | Adattatore dual-signature | Supporta sia `{ personId, id, mediaType, sortBy, language, force }` sia `(personId, { mediaType, sortBy, language, force })`. | Uniformità con `MovieViewModel` / `SeriesViewModel` e supporto completo a `force: true` su retry. |
| **2. Validazione route (early exit)** | Guard numerico prima di ogni I/O | Verifica `isValidNumericParam(personId)` ([BaseViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/BaseViewModel.js#L10-L17), intero positivo `> 0`); su `/person/abc` o `/actor/0` restituisce subito `null`. | **0 chiamate TMDB** per route malformate, nessuna chiave cache `personId=NaN`, nessun `<LoadingScreen />` infinito. |
| **3. Tracking richiesta & loading isolato** | Identità richiesta su singleton condiviso | Crea `requestToken = {}`, aggiorna `this._latestPersonRequest`, imposta `{ requestedPersonId, personError: null }`. `isPersonLoading(id)` delega a `BaseViewModel._isEntityDetailLoading`. | Elimina il flash di 404 prima del mount effect e isola lo stato della route corrente. |
| **4. Esecuzione protetta (`runAsync`)** | Concorrenza, immutabilità e non-throwing | Esegue `this.runAsync('loadPersonFilmography', ..., (filmography) => ({ personProfile: filmography.profile, filmography, personError: null }))`. | Risposte out-of-order scartate da `_requestCounters`; stato immutabile (`Object.freeze`). |
| **5. Isolamento errore & guard anti-stale** | Commit condizionale di `personError` | Salva `personError: requestError` solo se `result === null && this._latestPersonRequest === requestToken && requestError !== null`. | Un fallimento lento sullo stesso `personId` non sovrascrive mai un retry riuscito e un vero not-found (`null`) resta distinto da un errore rete. |

- **Derivazione dati pagina (`PersonViewModel.getPersonPageData`)** ([PersonViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/PersonViewModel.js#L58-L71)):
  - Verifica corrispondenza `String(personProfile?.id) === String(personId)`; in caso di mismatch restituisce `person: null` e array vuoti (impedendo flash di crediti/camei di una persona precedente).
  - Separa i crediti di recitazione (`credits`, da cui esclude i media presenti in `cameos`) dai crediti creativi (`creativeCredits`: regia, sceneggiatura e creazione, mantenuti visibili anche in presenza di cameo) tramite `selectPersonCredits` ([formatters.js](file:///C:/GitHub_Repositories/Cameos/src/utils/formatters.js#L328-L372)).

---

### 1.3 Snodo Centrale: Layer Repository (`BaseRepository`, `PersonRepository`, `CameoRepository`)

#### Profilo persona (`PersonRepository.getPersonProfile`)
[PersonRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/person/PersonRepository.js#L57-L71) utilizza `BaseRepository._executeEntityDetails` su `cameos_pwa_db` v3 ([IndexedDBService.js](file:///C:/GitHub_Repositories/Cameos/src/storage/IndexedDBService.js)):

| Store | Chiave di cache | Contenuto salvato | TTL / Dedup |
| :--- | :--- | :--- | :--- |
| `STORES.PERSONS` | `person:<id>:<lang>` (`isComplete: true`) | `Person` completo di `tvCredits` e `movieCredits` + `cachedAt` | 5 min (`300_000 ms`) + dedup in-flight |

- **Network-First + Fallback offline (isolato per lingua, store unico)**:
  1. Online: se `person:<id>:<lang>` in `STORES.PERSONS` è completo (`isComplete: true`) ed entro TTL (e `force` è `false`), serve subito dalla cache locale; altrimenti interroga `PersonBackend.getPersonProfile` e persiste il modello `Person` in `STORES.PERSONS` senza duplicare copie in `STORES.QUERIES`.
  2. Offline o su errore di rete (anche con `force: true`): consulta `STORES.PERSONS` tramite `_getLocalEntity(..., lang)`. La filmografia viene poi derivata in memoria da `PersonViewModel` tramite `buildPersonFilmography` ([personFilmography.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/personFilmography.js)).
  3. **Isolamento linguistico rigoroso**: nessun fallback cross-lingua; se offline manca la copia nella lingua attiva, rilancia un errore controllato che fa mostrare a `PersonDetail.jsx` lo stato di errore con pulsante `Riprova`. Per i dettagli completi vedi [repository-and-cache.md](file:///C:/GitHub_Repositories/Cameos/docs/repository-and-cache.md).

#### Derivazione camei (`CameoRepository.extractActorCameos`)
[CameoRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/cameos/CameoRepository.js#L45-L53) è un delegato sincrono puro privo di I/O (`this.backend.extractActorCameos(person, options)`), identico a `extractCameosFromMovie` e `extractCameosFromSeries`. Lo store `STORES.CAMEOS` è stato rimosso.

---

### 1.4 Layer Backend, Classificazione Camei & Sorgente Remota

- **`PersonBackend.getPersonProfile`** ([PersonBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/person/PersonBackend.js)):
  - Chiama [ApiService.getPersonDetails](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js#L392-L396) eseguendo **1 GET** `GET /person/{id}` con `append_to_response=tv_credits,movie_credits` nella lingua attiva e restituisce il modello `Person`.
  - `enrichWithImageUrls` ([ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js)) converte ricorsivamente `profile_path` (`w185`), `poster_path` (`w500`) e `backdrop_path` (`w780`) in URL completi. Per i dettagli vedi [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md).
- **Derivazione filmografia in memoria (`buildPersonFilmography`)** ([personFilmography.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/personFilmography.js)):
  - Modulo puro nel layer ViewModel (`src/viewmodel/person/`): filtra i media esclusi (`isExcludedMedia`: documentari, talk show, reality, news), proietta i crediti in un formato uniforme (`mediaType`, `releaseDate`, `firstAirDate`, `voteAverage`, `voteCount`, `popularity`, `upcoming`) e li ordina per `popularity` (default, serie prima dei film a parità) o `date`.
- **Classificazione camei carriera (`extractAllActorCareerCameos`)** ([cameoClassification.js](file:///C:/GitHub_Repositories/Cameos/src/backend/cameos/cameoClassification.js#L203-L296)):
  - Legge sia i campi camelCase del modello `Person` (`movieCredits`/`tvCredits`) sia quelli snake_case grezzi TMDB (`movie_credits`/`tv_credits`).
  - Applica regole simmetriche rispetto alle schede Film/Serie: `MAIN_CAST_CUTOFF = 8` (film con `order >= 8`), `MAX_SERIES_CAMEO_EPISODES = 2` (serie con `1..2` episodi), `DEFAULT_CAMEO_MIN_POPULARITY = 2`, più bypass esplicito per ruoli `Self`/`Cameo`/`Uncredited`.
  - Combina film e serie TV, deduplica per `(mediaType, mediaId)` e ordina per popolarità decrescente.
- **Modello dominio `Person`** ([Person.js](file:///C:/GitHub_Repositories/Cameos/src/models/Person.js)):
  - Espone `getProfileUrl(lang, size)` (supportando varianti TMDB come `'w185'` e `'h632'` con fallback al placeholder SVG) e `isAlive` (`this.deathday === null`).

---

### 1.5 Giustificazione dei parametri impiegati

| Parametro | Layer / Chiamata | Valore in `PersonDetail.jsx` | Motivazione tecnica |
| :--- | :--- | :--- | :--- |
| `personId` (`id`) | `useParams()` → `loadPersonFilmography` | `:id` da `/person/:id` o `/actor/:id` | Identifica univocamente la persona su TMDB, valida la route (`isValidNumericParam`), isola `isPersonLoading(id)` e compone le chiavi IndexedDB. |
| `mediaType` | `loadPersonFilmography` → `buildPersonFilmography` | `'all'` (default) | Filtra in memoria film e serie TV già presenti nel modello `Person` restituito dalla singola GET. |
| `sortBy` | `loadPersonFilmography` → `buildPersonFilmography` | `'popularity'` (default) | Ordina in memoria i caroselli per popolarità TMDB decrescente (o data), mettendo in evidenza le opere più note dell'artista. |
| `language` / `normalizedLang` | Hook → VM → Repo → API | `'it-IT'` o `'en-US'` | Governa lingua di biografia e titoli filmografia/camei, partizionamento cache per lingua e ricaricamento live su cambio lingua. |
| `force` | `handleRetryPerson` → `loadPersonFilmography` | `true` (solo su Retry) | Su errore rete/offline, bypassa il TTL di 5 minuti se online preservando il fallback IndexedDB se offline. |
| `minPopularity` | `extractActorCameos` (default `DEFAULT_CAMEO_MIN_POPULARITY`) | `2` (omesso nella View) | Soglia unificata (`cameoClassification.js`) condivisa tra film, serie, episodi e pagina persona. |
| `size` | `person.getProfileUrl(langKey, 'h632')` / `'w185'` | `'h632'` (`src` + `421w`), `'w185'` (`185w`) | Garantisce ritratto nitido su schermi desktop/Retina (`.actor-header-portrait` fino a `192px` → `384px` a 2× DPR) allineando preload hero e `<img>`. |
| `langKey` | Getter di `Person`, `Cameo`, `MediaCard` | `'it'` o `'en'` | Traduzione live di ritratto, titoli camei (`getMediaTitle`), date (`formatDate`), badge dipartimento e stato anagrafico. |

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e gestione degli stati (Loading, Errore, Not-Found, Cambio lingua)

La route `/person/:id` (e `/actor/:id`) in [App.jsx](file:///C:/GitHub_Repositories/Cameos/src/App.jsx#L57-L58) monta `<PersonDetail key={pathname} />`, che monta `<PersonProfile key={id ?? ''} id={id} />`: la `key` dipende solo da `id` (mai da `langKey`), così il cambio persona azzera `revealedPersonId` e lo stato espanso di `PersonBiography`, mentre il cambio lingua (`IT ↔ EN`) aggiorna la pagina dal vivo **senza unmount né `<LoadingScreen />`**.

Il gate immagini (`useMovieImagesReady(personId, profileSrc)`) precarica **solo il ritratto hero (`h632`)** con timeout massimo di `1200ms`; i poster dei caroselli sotto la piega restano delegati al `loading="lazy"` + `srcSet` nativo di `MediaCard`.

```mermaid
flowchart TD
    Route["PersonDetail.jsx (/person/:id | /actor/:id)"]
    Route -->|"!loading && !person && activePersonError"| Err["PageNotFound (role='alert' + Riprova + Home/Indietro)"]
    Route -->|"!loading && !person && !activePersonError\n(incluse route malformate)"| NF["PageNotFound (404 generica + Home/Indietro)"]
    Route -->|"!isPageReady || !person"| Loader["LoadingScreen"]
    Route -->|"isPageReady && person"| Page["div.actor-detail-page"]

    Page --> Header["PersonHeader (Back + Pills + Ritratto h632/GlareHover + Nome/Metadati/Alias)"]
    Page --> Bio["PersonBiography (glass-card espandibile con aria-controls)"]
    Page --> Acting["PersonFilmography (rows=2, recitazione esclusi camei)"]
    Page --> Cameos["PersonCameos (camei di carriera derivati 1A)"]
    Page --> Creative["PersonFilmography (rows=1, Regia e Sceneggiatura)"]
```

---

### 2.2 Uso degli Hooks e motivazione

| Hook | Dove viene usato | Funzionamento e motivazione tecnica |
| :--- | :--- | :--- |
| `useParams` | `PersonDetail` | Legge il parametro `:id` della route `/person/:id` o `/actor/:id`. |
| `useTranslation` | `PersonDetail`, `PersonHeader`, `PersonBiography`, `PersonCameos`, `PersonFilmography` | Fornisce `t`, `formatTranslation`, `langKey`, `language` e `normalizedLang` dal `LanguageContext` per traduzioni live e formattazione date. |
| `usePersonViewModel` | `PersonProfile` | Sottoscrive `sharedPersonVM` via `useSyncExternalStore`, sincronizza lingua/connettività ed espone `personProfile`, `requestedPersonId`, `personError`, `isPersonLoading`, `loadPersonFilmography`, `getPersonPageData`. |
| `useCameoViewModel` | `PersonProfile` | Espone `extractActorCameos` per derivare sincronicamente i camei dal `Person` caricato senza chiamate HTTP. |
| `useState` | `PersonProfile`, `PersonBiography` | Stato UI strettamente locale: `revealedPersonId` (mantiene montata la pagina durante il cambio lingua) e `isBioExpanded` (espansione biografia). |
| `useEffect` | `PersonProfile` | Avvia `loadPersonFilmography` al mount e al cambio di `id` o `normalizedLang` (deduplicato dal Repository in StrictMode). |
| `useCallback` | `PersonProfile` | Stabilizza `handleRetryPerson` (invia `force: true` al clic su `Riprova` in `PageNotFound`). |
| `useMemo` | `PersonProfile` | Memoizza `extractActorCameos(activeProfile)` ricalcolandolo solo quando cambia il profilo caricato. |
| `useMovieImagesReady` | `PersonProfile` | Precarica solo il ritratto hero `h632` con timeout `1200ms` (`IMAGE_PRELOAD_TIMEOUT_MS`), evitando blocchi su carriere con centinaia di poster. |
| `useScrollToTop` | `PersonProfile` | Disabilita `scrollRestoration` del browser e riporta lo scroll a `(0, 0)` al cambio `id` non appena `isPageReady` diventa `true`. |
| `useGoBack` | `PersonProfile` | Torna alla schermata precedente nella history dell'app oppure al fallback `APP_ROUTES.movies` su accesso diretto. |
| `useId` | `PersonBiography` | Genera un `id` stabile per collegare `aria-controls` del pulsante `"Leggi tutto"` al paragrafo biografia. |
| `useCarouselNavigation` | `Carousel` (usato da `PersonFilmography` e `PersonCameos`) | Gestisce stato abilitato/disabilitato delle frecce, scorrimento per pagina e `ResizeObserver` sui caroselli orizzontali. |

---

### 2.3 Riferimento Componenti e Props

#### `PersonDetail` & `PersonProfile` ([PersonDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/PersonDetail.jsx))
- `PersonDetail`: componente route a zero prop; monta `<PersonProfile key={id ?? ''} id={id} />`.

| Prop (`PersonProfile`) | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `id` | `string` | `undefined` | Identificativo numerico della persona letto da `useParams()`. |

#### `PersonHeader` ([PersonHeader.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonHeader.jsx))

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `person` | `Person \| null` | — | Modello persona da cui legge `name`, `knownForDepartment` (localizzato sui 5 ruoli principali `Acting`/`Directing`/`Writing`/`Production`/`Creator`), `isAlive`, `deathday`, `popularity` (1 solo `<CountUp>`), `birthday`, `placeOfBirth`, `alsoKnownAs` (deduplicati, max 4) e `getProfileUrl(langKey, 'h632' / 'w185')`. |
| `onGoBack` | `() => void` | `undefined` | Callback del pulsante indietro; se omessa il pulsante non viene renderizzato. |
| `className` | `string` | `''` | Classi utility di spaziatura esterna (`mb-3 mb-md-4`). |

#### `PersonBiography` ([PersonBiography.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonBiography.jsx))

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `person` | `Person \| null` | — | Modello persona; se `biography` è assente mostra il fallback localizzato `detail.bioUnavailable`, se supera 120 caratteri abilita il pulsante espandi/comprimi con `aria-expanded` e `aria-controls`. |
| `className` | `string` | `''` | Classi utility di spaziatura esterna (`mb-4 mb-md-5`). |

#### `PersonFilmography` ([PersonFilmography.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonFilmography.jsx))

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `credits` | `Array<Object>` | `[]` | Crediti di recitazione o creativi (se vuoto il componente ritorna `null`); renderizza card `MediaCard` con `variant="filmography"` e chiavi di dominio stabili. |
| `title` | `string` | `undefined` | Titolo del carosello (`t('detail.filmography')` se omesso; `t('detail.directingAndWriting')` per la sezione creativa). |
| `rows` | `1 \| 2` | `2` | Layout del track: `2` righe a griglia per la recitazione, `1` riga singola flex per regia/sceneggiatura. |

#### `PersonCameos` ([PersonCameos.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonCameos.jsx))

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `cameos` | `Array<Cameo>` | `[]` | Lista di camei di carriera derivati via Opzione 1A (se vuota ritorna `null`); risolve il titolo tramite `cameo.getMediaTitle(langKey)` / `mediaTitles`, mostra la didascalia del ruolo e l'eventuale badge `uncredited`. |

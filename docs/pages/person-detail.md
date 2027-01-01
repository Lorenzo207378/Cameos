# Documentazione Pagina `PersonDetail.jsx`

Documentazione tecnica della pagina [PersonDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/PersonDetail.jsx), responsabile della scheda di dettaglio di un attore, regista, sceneggiatore o produttore (`/person/:id` e alias `/actor/:id`).

> **Nota di perimetro:** questa pagina non monta componenti dell'area Utente/Preferenze/Recensioni (`MediaPreferencesBar`, `ReviewSection`).

---

## Parte 1 — Fetch dei Dati (Architettura, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica rigorosamente l'architettura **MVVM unidirezionale** (`View -> ViewModel -> Repository -> Backend -> ApiService / IndexedDB -> Models`), allineata 1:1 a [MovieDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieDetail.jsx), [TVSeriesDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesDetail.jsx) e [TVSeriesEpisodeDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesEpisodeDetail.jsx): `PersonDetail.jsx` non importa né interroga mai Repository, Backend, `ApiService` o `IndexedDBService`.

```mermaid
flowchart LR
    View["PersonDetail.jsx (View)"] --> PVM["PersonViewModel\n(sharedPersonVM)"]
    PVM --> PF["personFilmography.js\n+ cameoClassification.js"]

    PVM --> PRepo["PersonRepository\n(STORES.PERSONS)"]

    PRepo <--> IDB[("IndexedDBService\nSTORES.PERSONS")]

    PRepo --> PBack["PersonBackend\n(getPersonProfile)"]

    PBack --> API["ApiService + ApiServiceHelpers\n(1 GET nella lingua attiva + append)"]
    API --> TMDB[("TMDB API v3\nGET /person/{id}")]
```

Al mount su `/person/:id` (o `/actor/:id`), `PersonDetail.jsx` esegue **un solo flusso di rete** tramite `PersonViewModel`:

1. **Profilo, filmografia e camei (`personProfile`, `cameos`, `credits`, `creativeCredits`)**: `PersonViewModel.loadPersonFilmography({ personId: id, language: normalizedLang })` chiama `PersonRepository.getPersonProfile` (**1 sola GET** verso `/person/{id}?append_to_response=tv_credits,movie_credits&language=<lang>` nella lingua attiva, salvata nel solo store `STORES.PERSONS`) e deriva una sola volta in memoria `{ cameos, credits, creativeCredits }` tramite `buildPersonFilmography(profile)` ([personFilmography.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/personFilmography.js)), che richiama internamente `extractAllActorCareerCameos` ([cameoClassification.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/cameoClassification.js)). Questo garantisce **0 GET extra** (`-67%` richieste rispetto alle 3 GET storiche), **0 store IndexedDB duplicati**, nessun ricalcolo durante i render e piena disponibilità offline non appena la persona nella lingua attiva è in cache.

---

### 1.2 Layer ViewModel (`PersonViewModel`, `BaseViewModel`)

- **Istanziazione e sottoscrizione**:
  - `usePersonViewModel({ language: normalizedLang })` sottoscrive il singleton di sessione `sharedPersonVM` ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js#L120-L126)) tramite `useSyncExternalStore`, eliminando flash di `<LoadingScreen />` al ritorno indietro da un film o una serie dell'attore.
  - `PersonViewModel.static stateSelectors = ['getPersonPageData', 'isPersonLoading']` assicura che React Compiler ricalcoli i selettori sincronizzati allo snapshot `state`, mantenendo stabile l'identità di `loadPersonFilmography`.
- **Pipeline difensiva a 5 stadi (`PersonViewModel.loadPersonFilmography`)** ([PersonViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/PersonViewModel.js#L71-L127)):

| Passo | Responsabilità | Implementazione in `PersonViewModel` | Problema prevenuto |
| :--- | :--- | :--- | :--- |
| **1. Normalizzazione argomenti** | Adattatore dual-signature | Supporta sia `{ personId, id, language, force }` sia `(personId, { language, force })`. | Uniformità con `MovieViewModel` / `SeriesViewModel` e supporto completo a `force: true` su retry. |
| **2. Validazione route (early exit)** | Guard numerico prima di ogni I/O | Verifica `personId === null \|\| personId === undefined \|\| !isValidNumericParam(personId)` ([BaseViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/BaseViewModel.js#L9-L16), intero positivo `> 0`); su `/person/abc` o `/actor/0` restituisce subito `null`. | **0 chiamate TMDB** per route malformate, nessuna chiave cache `personId=NaN`, nessun `<LoadingScreen />` infinito. |
| **3. Tracking richiesta & loading isolato** | Identità richiesta su singleton condiviso | Crea `requestToken = {}`, aggiorna `this._latestPersonRequest`, imposta `{ requestedPersonId, personError: null }`. `isPersonLoading(id)` delega a `BaseViewModel._isEntityDetailLoading`. | Elimina il flash di 404 prima del mount effect e isola lo stato della route corrente. |
| **4. Esecuzione protetta (`runAsync`)** | Concorrenza, immutabilità e non-throwing | Esegue `this.runAsync('loadPersonFilmography', ..., (data) => ({ personProfile: data?.profile \|\| null, cameos: data?.cameos \|\| [], credits: data?.credits \|\| [], creativeCredits: data?.creativeCredits \|\| [], personError: null }))`. | Risposte out-of-order scartate da `_requestCounters`; stato immutabile (`Object.freeze`); derivazione eseguita una sola volta per caricamento. |
| **5. Isolamento errore & guard anti-stale** | Commit condizionale di `personError` | Salva `personError: requestError` solo se `result === null && this._latestPersonRequest === requestToken && requestError !== null`. | Un fallimento lento sullo stesso `personId` non sovrascrive mai un retry riuscito e un vero not-found (`null`) resta distinto da un errore rete. |

- **Selezione dati pagina (`PersonViewModel.getPersonPageData`)** ([PersonViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/PersonViewModel.js#L57-L68)):
  - Verifica esclusivamente la corrispondenza `String(personProfile?.id) === String(personId)` restituendo `{ person, cameos, credits, creativeCredits }` già calcolati allo stato `O(1)`; in caso di mismatch restituisce `person: null` e array vuoti (impedendo flash di crediti/camei di una persona precedente).

---

### 1.3 Snodo Centrale: Layer Repository (`BaseRepository`, `PersonRepository`)

#### Profilo persona (`PersonRepository.getPersonProfile`)
[PersonRepository.getPersonProfile](../../src/repository/person/PersonRepository.js) conserva una sola voce `person:<id>:<lang>` in `STORES.PERSONS`.

- La pagina riusa i dati completi con `tvCredits` e `movieCredits` entro il TTL di 5 minuti. Una risposta leggera sostituisce voci parziali o scadute, ma non sovrascrive un dettaglio completo ancora fresco.
- Offline o su errore, anche con `force: true`, [BaseRepository](../../src/repository/base/BaseRepository.js) legge la chiave della lingua attiva. `PersonViewModel` ricava la filmografia dai dati disponibili. Se manca la copia locale, la pagina mostra `Riprova`. Vedi la [guida della cache](../repository-and-cache.md).

---

### 1.4 Layer Backend, Classificazione Camei & Sorgente Remota

- **`PersonBackend.getPersonProfile`** ([PersonBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/person/PersonBackend.js)):
  - Chiama [ApiService.getPersonDetails](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js#L392-L396) eseguendo **1 GET** `GET /person/{id}` con `append_to_response=tv_credits,movie_credits` nella lingua attiva e restituisce il modello `Person`.
  - `enrichWithImageUrls` ([ApiServiceHelpers.js](file:///C:/GitHub_Repositories/Cameos/src/service/ApiServiceHelpers.js)) converte ricorsivamente `profile_path` (`w185`), `poster_path` (`w500`) e `backdrop_path` (`w780`) in URL completi. Per i dettagli vedi [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md).
- **Derivazione filmografia in memoria (`buildPersonFilmography`)** ([personFilmography.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/personFilmography.js)):
  - Modulo puro in `src/utils/media/`: filtra i media esclusi una sola volta (`isExcludedMedia`: documentari, talk show, reality, news, video), proietta i crediti in formato uniforme (`mediaType`, `releaseDate`, `firstAirDate`, `voteAverage`, `voteCount`, `popularity`, `upcoming`), ordina per `popularity` decrescente (serie prima dei film a parità), richiama `extractAllActorCareerCameos(person)` e separa in un unico passaggio `{ cameos, credits, creativeCredits }` tramite helper privati (`selectActingCredits`, `selectCreativeCredits`).
- **Classificazione camei carriera (`extractAllActorCareerCameos`)** ([cameoClassification.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/cameoClassification.js)):
  - Legge `movieCredits`/`tvCredits` dal modello `Person` (conservando i campi TMDB sui singoli crediti come `episode_count`, `release_date`, `first_air_date`, `vote_average`, `genre_ids`).
  - Applica regole simmetriche rispetto alle schede Film/Serie: `MAIN_CAST_CUTOFF = 8` (film con `order >= 8`), `MAX_SERIES_CAMEO_EPISODES = 2` (serie con `1..2` episodi), `DEFAULT_CAMEO_MIN_POPULARITY = 2`, più bypass esplicito per ruoli `Self`/`Cameo`/`Uncredited`.
  - Combina film e serie TV, deduplica per `(mediaType, mediaId)` e ordina per popolarità decrescente.
- **Modello dominio `Person`** ([Person.js](file:///C:/GitHub_Repositories/Cameos/src/models/Person.js)):
  - Espone `getProfileUrl(size)` (supportando varianti TMDB come `'w185'` e `'h632'` con fallback al placeholder SVG) e `isAlive` (`this.deathday === null`).

---

### 1.5 Giustificazione dei parametri impiegati

| Parametro | Layer / Chiamata | Valore in `PersonDetail.jsx` | Motivazione tecnica |
| :--- | :--- | :--- | :--- |
| `personId` (`id`) | `useParams()` → `loadPersonFilmography` | `:id` da `/person/:id` o `/actor/:id` | Identifica univocamente la persona su TMDB, valida la route (`isValidNumericParam`), isola `isPersonLoading(id)` e compone le chiavi IndexedDB. |
| `language` / `normalizedLang` | Hook → VM → Repo → API | `'it-IT'` o `'en-US'` | Governa lingua di biografia e titoli filmografia/camei, partizionamento cache per lingua e ricaricamento live su cambio lingua. |
| `force` | `handleRetryPerson` → `loadPersonFilmography` | `true` (solo su Retry) | Su errore rete/offline, bypassa il TTL di 5 minuti se online preservando il fallback IndexedDB se offline. |
| `minPopularity` | `extractAllActorCareerCameos` (default `DEFAULT_CAMEO_MIN_POPULARITY`) | `2` (default interno) | Soglia unificata (`cameoClassification.js`) condivisa tra film, serie, episodi e pagina persona. |
| `size` | `person.getProfileUrl('h632')` / `'w185'` | `'h632'` (`src` + `421w`), `'w185'` (`185w`) | Garantisce ritratto nitido su schermi desktop/Retina (`.actor-header-portrait` fino a `192px` → `384px` a 2× DPR) tramite `src` e `srcSet` nativi. |
| `langKey` | `PersonHeader`, `PersonBiography`, `MediaCard` | `'it'` o `'en'` | Traduzione live di date (`formatDate`), badge dipartimento, etichette UI e stato anagrafico; i campi testuali del modello arrivano già nella lingua attiva. |

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e gestione degli stati (Loading, Errore, Not-Found, Cambio lingua)

La route `/person/:id` (e `/actor/:id`) in [App.jsx](file:///C:/GitHub_Repositories/Cameos/src/App.jsx#L57-L58) monta `<PersonDetail key={pathname} />`, che monta `<PersonProfile key={id ?? ''} id={id} />`: la `key` dipende solo da `id` (mai da `langKey`), così il cambio persona azzera lo stato espanso di `PersonBiography`, mentre il cambio lingua (`IT ↔ EN`) aggiorna la pagina dal vivo **senza unmount né `<LoadingScreen />`**.

La pagina rivela immediatamente il contenuto non appena il profilo è caricato (nessun gate bloccante di preload immagini); sia il ritratto hero sia i poster dei caroselli si affidano al caricamento nativo del browser (`srcSet` e `loading="lazy"`).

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
| `usePersonViewModel` | `PersonProfile` | Sottoscrive `sharedPersonVM` via `useSyncExternalStore`, sincronizza lingua ed espone `requestedPersonId`, `personError`, `isPersonLoading`, `loadPersonFilmography`, `getPersonPageData`. |
| `useState` | `PersonBiography` | Stato UI strettamente locale `isBioExpanded` (espansione biografia). |
| `useEffect` | `PersonProfile` | Avvia `loadPersonFilmography` al mount e al cambio di `id` o `normalizedLang` (deduplicato dal Repository in StrictMode). |
| `useCallback` | `PersonProfile` | Stabilizza `handleRetryPerson` (invia `force: true` al clic su `Riprova` in `PageNotFound`). |
| `useScrollToTop` | `PersonProfile` | Disabilita `scrollRestoration` del browser e riporta lo scroll a `(0, 0)` al cambio `id` non appena `person` è caricato. |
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
| `person` | `Person \| null` | — | Modello persona da cui legge `name`, `knownForDepartment` (localizzato sui 5 ruoli principali `Acting`/`Directing`/`Writing`/`Production`/`Creator`), `isAlive`, `deathday`, `popularity` (1 solo `<CountUp>`), `birthday`, `placeOfBirth`, `alsoKnownAs` (deduplicati, max 4) e `getProfileUrl('h632' / 'w185')`. |
| `onGoBack` | `() => void` *(req)* | — | Callback del pulsante indietro. |
| `className` | `string` | `''` | Classi spaziali esterne (`"w-100 mb-3 mb-md-4"` da `PersonDetail`). |

#### `PersonBiography` ([PersonBiography.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonBiography.jsx))

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `person` | `Person \| null` | — | Modello persona; se `biography` è assente mostra il fallback localizzato `detail.bioUnavailable`, se supera 120 caratteri abilita il pulsante espandi/comprimi con `aria-expanded` e `aria-controls` (altrimenti mostra il testo integrale senza troncamento). |
| `className` | `string` | `''` | Classi spaziali esterne (`"mb-4 mb-md-5"` da `PersonDetail`). |

#### `PersonFilmography` ([PersonFilmography.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonFilmography.jsx))

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `credits` | `Array<Object>` | `[]` | Crediti di recitazione o creativi (se vuoto il componente ritorna `null`); renderizza card `MediaCard` (modalità filmografia attivata automaticamente da `role`) e chiavi canoniche `getMediaTargetKey(item)`. |
| `title` | `string` | `undefined` | Titolo del carosello (`t('detail.filmography')` se omesso; `t('detail.directingAndWriting')` per la sezione creativa). |
| `rows` | `1 \| 2` | `2` | Layout del track: `2` righe a griglia per la recitazione, `1` riga singola flex per regia/sceneggiatura. |
| `className` | `string` | `''` | Classi spaziali esterne (`"mt-4 mt-md-5 mb-3 mb-md-4"` da `PersonDetail`). |

#### `PersonCameos` ([PersonCameos.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/person/PersonCameos.jsx))

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `cameos` | `Array<Cameo>` | `[]` | Lista di camei di carriera derivati via Opzione 1A (se vuota ritorna `null`); legge `cameo.mediaTitle`, mostra la didascalia del ruolo e l'eventuale badge `uncredited`. |
| `className` | `string` | `''` | Classi spaziali esterne (`"mt-2 mt-md-3 mb-3 mb-md-4"` da `PersonDetail`). |

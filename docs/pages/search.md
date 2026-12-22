# Documentazione Pagina `Search.jsx`

Documentazione tecnica della pagina [Search.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Search.jsx) e della barra di ricerca collegata [SearchBar.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/navbar/SearchBar.jsx), responsabili della ricerca unificata multi-sezione di film, serie TV, attori e registi (`/Cameos/search?q=<query>&filter=<filter>`).

---

## Parte 1 — Fetch dei Dati (Architettura, ViewModel, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica l'architettura **MVVM unidirezionale** (`View -> ViewModel -> Repository -> Backend -> ApiService / IndexedDB -> Models`): né `Search.jsx` né `SearchBar.jsx` importano Repository, Backend, `ApiService`, `IndexedDBService` o `catalogData.js`. Il modulo [search.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/search.js) svolge esclusivamente funzioni pure di supporto (`normalizeSearchRequest`, `normalizeSearchText`).

```mermaid
flowchart LR
    Bar["SearchBar.jsx\n(Navbar form + filtro)"] -->|"navigate /Cameos/search?q=&filter="| View["Search.jsx (View)"]
    View --> Hook["useSearchViewModel\n(sharedSearchVM)"]
    Hook --> VM["SearchViewModel\n(extends MediaCatalogViewModel\nsearchMedia / searchPeople / search)"]
    VM -->|"title"| MRepo["MovieRepository\n(router online/offline)"]
    VM -->|"title"| SRepo["SeriesRepository\n(router online/offline)"]
    VM -->|"actor & director"| PRepo["PersonRepository\n(router online/offline)"]
    MRepo <--> IDB[("IndexedDBService\nMOVIES / SERIES / PERSONS")]
    SRepo <--> IDB
    PRepo <--> IDB
    MRepo -->|"online"| MBack["MovieBackend\n(_searchMedia)"]
    SRepo -->|"online"| SBack["SeriesBackend\n(_searchMedia)"]
    PRepo -->|"online"| PBack["PersonBackend\n(searchPeople)"]
    MBack --> API["ApiService\n(TMDB API v3)"]
    SBack --> API
    PBack --> API
```

A seconda del filtro attivo (`all`, `title`, `actor`, `director`), la ricerca orchestra in parallelo due famiglie di sorgenti (1 pagina per richiesta, paginazione incrementale con `{ append: true }` sugli stessi metodi di categoria):

1. **Titoli (`all` / `title`)**: `MovieRepository.searchMovies` e `SeriesRepository.searchSeries` interrogano `/search/movie` e `/search/tv` online (oppure `STORES.MOVIES` / `STORES.SERIES` offline nella lingua attiva).
2. **Persone (`all` / `actor` / `director`)**: `PersonRepository.searchPeople` interroga `/search/person` online (oppure `STORES.PERSONS` offline nella lingua attiva). In modalità `all`, `SearchViewModel.search` avvia in parallelo `searchPeople('actor', params)` e `searchPeople('director', params)` tramite `loadPagination`, mentre `PersonRepository._dedupeRequest` deduplica automaticamente le chiamate in volo sulla stessa `(query, page, language)` in **1 sola GET** verso TMDB.

---

### 1.2 Layer ViewModel (`SearchViewModel`, `useSearchViewModel`, `MediaCatalogViewModel`)

- **Hook puro allineato agli altri ViewModel (`useSearchViewModel`)** ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js)):
  - Sottoscrive `sharedSearchVM` tramite `useSyncExternalStore` senza effetti collaterali nascosti nell'hook; il trigger `useEffect` vive direttamente in `Search.jsx`, coerente con tutte le altre pagine revisionate.
- **Ereditarietà e paginazione unificata (`SearchViewModel extends MediaCatalogViewModel`)** ([SearchViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/search/SearchViewModel.js), [pagination.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js)):
  - Dipendenze esplicite (`movieRepository`, `seriesRepository`, `personRepository`) e nessun metodo privato di supporto.
  - Stato allineato 1:1 a `MovieViewModel` e `SeriesViewModel`: `sections` contiene i soli metadati serializzabili delle sezioni (`id`, `kind`, `type`, `titleKey`), mentre gli item vivono in `categoryResults` e lo stato di paginazione/errore in `categoryPagination` (`page`, `totalPages`, `hasMore`, `loadingMore`, `loading`, `error`, `language`), gestiti direttamente da `this.loadPagination`.
  - Metodi pubblici (1:1 con `MovieViewModel` e `SeriesViewModel`, senza wrapper `loadMore`): `searchMedia(mediaType, params)` e `searchPeople(role, params)` restituiscono direttamente `this.loadPagination(...)` sia a pagina 1 sia con `{ append: true }` senza inoltrare `force` ai Repository (privi di cache TTL di ricerca); `search` funge da unico entry point orchestrando le sezioni filtrate da `STATIC_SECTIONS`, sincronizza la connettività (`updateConnectivity()`) prima di verificare `_lastSearchKey`, gestisce anche la query vuota dentro `runAsync` (`hasSearched: Boolean(query)`, invalidando ricerche precedenti senza accedere a `_pendingOperations`) e incrementa i contatori `searchPagination_*` al cambio ricerca; `retrySearch` rilancia `search` con `force: true`.
  - **Isolamento fallimenti e retry forzato**: gli errori per singola sezione restano isolati in `categoryPagination[id].error` senza bloccare le sezioni riuscite. `retrySearch()` rilancia `search({ ..., force: true })` aggirando `_lastSearchKey` e il guard in memoria di `loadCategoryPagination`.

---

### 1.3 Snodo Centrale: Layer Repository (`BaseRepository`, `MediaCatalogRepository`, `PersonRepository`)

I Repository fungono da **router trasparente Online / Offline** (dedup in-flight tramite `BaseRepository._dedupeRequest`):

| Metodo Repository | Comportamento Online | Comportamento Offline |
| :--- | :--- | :--- |
| `MovieRepository.searchMovies` → [MediaCatalogRepository._executeMediaSearch](file:///C:/GitHub_Repositories/Cameos/src/repository/MediaCatalogRepository.js) | Chiama `MovieBackend.searchMovies` (dedup in-flight) e salva i singoli `Movie` in `STORES.MOVIES` (`isComplete: false` solo se assenti); su errore di rete a `page === 1` ripiega sui match locali se presenti, mentre per `page > 1` propaga l'errore preservando `hasMore` | A `page === 1` interroga `STORES.MOVIES` tramite indice `language` (`getByIndex`) filtrando `!isExcludedMedia`; matcha per titolo normalizzato (`title` / `originalTitle`), deduplica per `id` (preferendo `isComplete: true`), ordina per `popularity` desc → `{ page: 1, total_pages: 1, results }`. Per `page > 1` non applica fallback locale |
| `SeriesRepository.searchSeries` → `_executeMediaSearch` | Come sopra su `SeriesBackend` e `STORES.SERIES` (riutilizzando `this.mediaType` dell'istanza) | Come sopra su `STORES.SERIES` (`name` / `originalName`) e modello `Series` |
| `PersonRepository.searchPeople` ([PersonRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/person/PersonRepository.js)) | Chiama `PersonBackend.searchPeople` (dedup in-flight) senza scrivere record parziali in `STORES.PERSONS`; su errore di rete a `page === 1` ripiega sui match locali se presenti, altrimenti propaga l'errore | A `page === 1` interroga `STORES.PERSONS` tramite indice `language` (`getByIndex`) con match normalizzato su `name`, ordina per `popularity` desc → `{ page: 1, total_pages: 1, results }`. Per `page > 1` non applica fallback locale |

---

### 1.4 Layer Backend & Sorgente Remota (`MediaCatalogBackend`, `PersonBackend`, `ApiService`)

- **`MediaCatalogBackend._searchMedia`** ([MediaCatalogBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/base/MediaCatalogBackend.js)): chiama `ApiService.searchMovie` / `ApiService.searchTv` per titolo, filtra `isExcludedMedia` e istanzia `Movie` / `Series`.
- **`PersonBackend.searchPeople`** ([PersonBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/person/PersonBackend.js)): chiama `ApiService.searchPeople` (`GET /search/person`) e mappa i risultati in `Person`.

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e responsabilità allineate alle altre pagine

`Search.jsx` segue lo stesso contratto delle altre pagine revisionate (`Movies.jsx`, `TVSeries.jsx`, `MovieCategory.jsx`, `TVSeriesCategory.jsx`): legge i parametri di route, legge `isOffline` da [NetworkContext.jsx](file:///C:/GitHub_Repositories/Cameos/src/contexts/NetworkContext.jsx) mostrando un banner `alert-warning` quando l'utente è offline, invoca `search` nel proprio `useEffect`, memoizza la mappa statica `loadMoreBySection` (`movie`, `tv`, `actor`, `director`) con `useMemo` invocando direttamente `searchMedia` / `searchPeople` con `{ query, append: true, language: normalizedLang }`, passa direttamente `retrySearch` al pulsante `Riprova` e renderizza ciascuna sezione direttamente nel `.map()` (pulsante `search.more` per sezioni vuote con `hasMore: true`, oppure `MediaCarousel` / `CastCarousel`).

### 2.2 Utilizzo degli Hooks

| Hook | Codice / Dipendenze | Motivazione |
| :--- | :--- | :--- |
| `useSearchParams()` | `const [params] = useSearchParams()` | Legge `?q=` e `?filter=` normalizzati con `normalizeSearchRequest` (`all`, `title`, `actor`, `director`). |
| `useTranslation()` | `{ t, normalizedLang }` | Traduce titoli statici (`section.titleKey`), UI e fornisce il tag lingua al ViewModel. |
| `useNetwork()` | `const { isOffline } = useNetwork()` | Legge lo stato di connettività da [NetworkContext.jsx](file:///C:/GitHub_Repositories/Cameos/src/contexts/NetworkContext.jsx) per mostrare il banner offline e aggiornare la ricerca sulle transizioni online/offline. |
| `useSearchViewModel({ language })` | Destrutturazione diretta di stato e azioni (`search`, `searchMedia`, `searchPeople`, `retrySearch`) | Sottoscrive `sharedSearchVM` via `useSyncExternalStore`. |
| `useEffect` | Deps: `[query, filter, normalizedLang, isOffline, search]` | Avvia la ricerca al cambio route, lingua o stato di connettività (idempotente su rivisita invariata). |
| `useMemo` (`loadMoreBySection`) | Deps: `[query, normalizedLang, searchMedia, searchPeople]` | Prepara handler stabili per `movie`, `tv`, `actor`, `director` fuori dal `.map()`, evitando re-render delle sezioni sorelle durante `loadMore`. |
| `useScrollToTop` / `useGoBack` | [domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/dom/domUtils.js) | Ripristina lo scroll a `(0, 0)` a ricerca pronta e gestisce il pulsante Indietro con fallback su `/Cameos/movies`. |

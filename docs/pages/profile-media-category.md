# Documentazione Pagina `ProfileMediaCategory.jsx`

Documentazione tecnica della pagina [ProfileMediaCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/ProfileMediaCategory.jsx), gemella di [MovieCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieCategory.jsx) e [TVSeriesCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesCategory.jsx), dedicata alla griglia completa e paginata di una collezione del profilo utente (`/Cameos/profile/collection/:collection` e `/Cameos/profile/:uid/collection/:collection`).

---

## Parte 1 — Fetch dei Dati (Architettura, ViewModel, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica l'architettura **MVVM unidirezionale** (`View -> Contexts / ViewModel -> Repository -> Backend -> Firestore / IndexedDB / TMDB -> Models`) e condivide con [Profile.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx) lo stesso layer dati tramite `useUserViewModel` e `useProfileMediaViewModel`.

```mermaid
flowchart LR
    Route["/profile/collection/:collection?type=...\n/profile/:uid/collection/:collection?type=..."] --> View["ProfileMediaCategory.jsx (View)"]
    View -->|"slug valido"| UVM["UserViewModel\n(shared proprio / locale visitatore)"]
    View -->|"slug valido"| PMVM["ProfileMediaViewModel\n(shared 'profileMedia' proprio / locale visitatore)"]
    UVM --> URepo["UserRepository\n(STORES.USERS)"]
    URepo <--> IDB[("IndexedDBService\nUSERS")]
    URepo --> UBack["UserBackend\n(Firestore users)"]
    PMVM --> MRepo["MovieRepository / SeriesRepository"]
    MRepo <--> IDB2[("IndexedDBService\nMOVIES / SERIES / SEASONS / EPISODES")]
    MRepo --> TMDB[("TMDB API v3 (Lingua attiva)")]
```

La pagina gestisce **quattro scenari operativi**:
1. **Ingresso da `Profile.jsx` (profilo proprio con stesso filtro, lingua, riferimenti e nessun errore)**: `UserViewModel` ha già `loadedUid === targetUid` e `ProfileMediaViewModel` (`sharedViewModels.get('profileMedia')`) ha già la chiave `profile:${targetUid}:${collection}:${filter}` nella lingua attiva. `ProfileMediaCategory.jsx` renderizza subito la griglia con **0 chiamate utente e 0 chiamate media**, ereditando `?type=` (omettendolo per `Tutti`).
2. **Ingresso diretto via URL su collezione valida** (`watchlist`, `favorites`, `watched`) **o visita profilo amico**: `UserViewModel.loadUser` recupera il profilo (Network-First + fallback IndexedDB per profilo proprio; online-only per visitatori) e `ProfileMediaViewModel.loadMediaFromRefs` risolve la pagina attiva da 20 card miste tramite `MovieRepository` e `SeriesRepository`.
3. **URL con `:collection` invalido** (es. `voted`, `favourites`, `constructor`): `PREFERENCE_FIELDS.includes(collection)` è `false`, entrambi gli effetti escono subito (**0 chiamate di rete**) e la View renderizza immediatamente [PageNotFound](file:///C:/GitHub_Repositories/Cameos/src/pages/PageNotFound.jsx).
4. **Cambio filtro locale e cambio lingua `IT <-> EN`**: `collectionRefs` legge direttamente la collezione standard di `activeUser`, mentre `filterByMediaType` filtra l'intera lista prima di paginarla in blocchi da 20. Durante l'attesa di un filtro non ancora in cache, `MediaCategoryLayout` resta montato mostrando lo spinner locale nella griglia senza perdere header o focus sul filtro. Al cambio lingua non viene rieseguito `loadUser`; le card nella lingua precedente vengono nascoste (`isWrongLanguage`) e si ricarica pagina 1 della sola selezione attiva.

---

### 1.2 Layer ViewModel (`UserViewModel`, `ProfileMediaViewModel`, `useViewModel`)

- **Validazione standard (`PREFERENCE_FIELDS`)** ([User.js](file:///C:/GitHub_Repositories/Cameos/src/models/User.js)): elenco congelato `['watchlist', 'favorites', 'watched']` controllato prima di qualsiasi caricamento.
- **Condivisione e isolamento ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js))**: sul profilo proprio riusa le istanze condivise `user` e `profileMedia`; sui profili visitati istanzia ViewModel locali (`shared: false`).
- **Paginazione mista (`ProfileMediaViewModel`)** ([ProfileMediaViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js)): pagine da 20 card (`loadMediaFromRefs`) direttamente sui riferimenti standard `MediaReference`, caricamento parallelo della serie padre per stagioni/episodi, preservazione di un eventuale append in corso al rientro su stessa chiave/firma/lingua e isolamento di `resolutionError` per singola card.
- **Retry separati (`handleRetryUser` / `handleRetryMedia`)**: se è fallito il caricamento del profilo (`vmError`), ritenta solo `loadUser(..., { isVisitor, force: true })`; se è fallito il caricamento delle card, forza solo `loadMediaFromRefs(..., { page: 1, language: normalizedLang, force: true })`.

---

### 1.3 Snodo Centrale: Layer Repository, Sorgente Remota e Limiti Offline

Identico al layer dati documentato in [profile.md](file:///C:/GitHub_Repositories/Cameos/docs/pages/profile.md), [repository-and-cache.md](file:///C:/GitHub_Repositories/Cameos/docs/repository-and-cache.md) e [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md):
- `UserRepository.getUser` usa Network-First + `STORES.USERS` come fallback offline per il proprio profilo; `UserRepository.getVisitorProfile` è solo online.
- `ProfileMediaViewModel` usa le sole chiamate leggere (`appendCredits: false` / `appendAggregateCredits: false`) su `MovieRepository` e `SeriesRepository` (zero letture Firestore community, TTL indipendente di 5 minuti per lingua, riuso dei dettagli completi freschi).
- **Limiti offline**: offline una card assente in IndexedDB nella lingua attiva restituisce `resolutionError` (senza fallback cross-lingua) e viene ritentata automaticamente al successivo caricamento online.
- **Limite della stagione 0**: la card stagione conserva `seasonNumber: 0` e punta alla serie base (`APP_ROUTES.seriesOf`); la card episodio speciale apre `/season/0/episode/1`.

---

### 1.4 Giustificazione dei parametri impiegati

| Parametro | Layer / Chiamata | Valore in `ProfileMediaCategory.jsx` | Motivazione tecnica |
| :--- | :--- | :--- | :--- |
| `collection` | `useParams().collection` | `'watchlist' \| 'favorites' \| 'watched'` | Validato contro `PREFERENCE_FIELDS` prima di qualsiasi effetto (`0` chiamate se invalido). |
| `uid` (`routeUid`) | `useParams().uid` | `undefined` (proprio) o UID visitatore | Determina `isVisitor`, `shared: !isVisitor` su entrambi i ViewModel e il fallback di `useGoBack`. |
| `type` (query string) | `useSearchParams().get('type')` | `'all' \| 'movie' \| 'tv' \| 'season' \| 'episode'` (opzionale) | Inizializza una sola volta lo stato locale `mediaTypeFilter`; se assente o sconosciuto usa `'all'`. Le modifiche locali non alterano l'URL né il filtro di `Profile.jsx`. |
| `normalizedLang` | `useTranslation()` -> `useProfileMediaViewModel` | `'it-IT'` o `'en-US'` | Ricarica pagina 1 della sola selezione attiva nella lingua corrente senza rileggere il profilo utente. |
| `loading` | `isCollectionLoading` -> `MediaCategoryLayout` | `boolean` | Mostra lo spinner locale dentro la griglia mantenendo montati header, Indietro e filtro durante il caricamento o il cambio filtro. |

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e gestione degli stati

Le route `/Cameos/profile/collection/:collection` e `/Cameos/profile/:uid/collection/:collection` in [App.jsx](file:///C:/GitHub_Repositories/Cameos/src/App.jsx) montano `<ProfileMediaCategory key={pathname} />` e condividono la shell [MediaCategoryLayout.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCategoryLayout.jsx) con `MovieCategory.jsx` e `TVSeriesCategory.jsx`.

```mermaid
flowchart TD
    Route["ProfileMediaCategory.jsx"]
    Route -->|"!collectionKey"| Invalid["PageNotFound (404 generica, 0 fetch)"]
    Route -->|"authLoading"| AuthLoad["LoadingScreen"]
    Route -->|"!user"| Guest["ProfileGuestCard (0 fetch)"]
    Route -->|"isUserLoading"| InitLoad["LoadingScreen"]
    Route -->|"isVisitor && !currentUser && !vmError"| Missing["PageNotFound (404 generica)"]
    Route -->|"profilo disponibile o errore"| Shell["MediaCategoryLayout (type='mixed', loading=isCollectionLoading)"]

    Shell --> Header["header.glass-header-fixed: Indietro + 'Profilo' + h1 collezione + ProfileMediaFilter + count-pill"]
    Shell --> Scroll["div.media-category-scroll-container"]
    Scroll -->|"items.length > 0"| Grid["div.media-category-grid (MediaCard[] showType=true, showRating=false)"]
    Scroll -->|"loading && items.length === 0"| InlineSpin["Spinner locale (role='status', common.loading)"]
    Scroll -->|"items.length === 0 && error"| Err["Stato errore/offline (role='alert' + Riprova)"]
    Scroll -->|"items.length === 0 && !error"| Empty["Stato vuoto (noFilteredMedia se normalizedRefs.length > 0, altrimenti noWatchlist/noFavorites/noWatched)"]
    Grid -->|"hasMore"| LoadMore["Pulsante Carica altri (pagine da 20)"]
    Grid -->|"!hasMore && !error"| End["Indicatore fine lista (common.noMoreItems)"]
```

#### Stati di visualizzazione
- **Ordine dei guard**: `!collectionKey` (`PageNotFound`, `0` fetch) -> `authLoading` (`LoadingScreen`) -> `!user` (`ProfileGuestCard`, `0` fetch) -> `isUserLoading` (`LoadingScreen`, saltato arrivando da `Profile.jsx` con `sharedUserVM` pronto) -> visitatore inesistente (`isVisitor && !currentUser && !vmError` -> `PageNotFound`).
- **Caricamento locale della griglia**: una volta disponibile il profilo, `MediaCategoryLayout` rimane sempre montato. Al cambio filtro verso una selezione non ancora in cache, `loading={isCollectionLoading}` mostra uno spinner centrato (`role="status"` + `t('common.loading')`) evitando stati vuoti transitori, card del filtro precedente e pulsanti di paginazione; header, pulsante Indietro e `ProfileMediaFilter` restano attivi e mantengono il focus.
- **Paginazione incrementale**: `hasMore` abilita il pulsante `Carica altri` (blocchi da 20 card); durante `isLoadingMore` le card già caricate restano visibili.
- **Errore / Offline**: gestito da `MediaCategoryLayout` con icona `bi-wifi-off` o `bi-exclamation-triangle`, messaggio `role="alert"` e `Riprova` instradato su `vmError ? handleRetryUser : handleRetryMedia`.

---

### 2.2 Utilizzo degli Hooks e motivazioni

| Hook | Codice / Dipendenze | Come funziona e perché viene usato |
| :--- | :--- | :--- |
| `useParams()` | `{ uid: routeUid, collection }` | Estrae UID opzionale e slug `:collection` per validazione e costruzione chiave. |
| `useSearchParams()` | `[searchParams]` | Legge `?type=` nell'inizializzatore lazy di `useState` (`VALID_MEDIA_FILTERS`, fallback `'all'`). |
| `useState` (`mediaTypeFilter`) | Default `'all'` o `?type=` valido | Mantiene il filtro locale alla sola permanenza sulla pagina senza alterare `Profile.jsx`. |
| `useAuth()`, `useNetwork()`, `useTranslation()` | Sessione, stato rete, traduzioni + `normalizedLang` | Verifica autenticazione, icona offline, etichette localizzate e lingua delle richieste media. |
| `useUserViewModel(...)` | `{ initialUser, shared: !isVisitor }` | Riusa `sharedUserVM` sul profilo proprio (`0` chiamate utente da `Profile.jsx`) e isola i visitatori. |
| `useProfileMediaViewModel(...)` | `{ language: normalizedLang, shared: !isVisitor }` | Riusa la cache `profileMedia` sul profilo proprio (`0` chiamate media con stessa selezione) e isola i visitatori. |
| `useMemo` (`normalizedRefs`, `filteredTargets`) | `[activeUser, collectionKey]` e `[normalizedRefs, mediaTypeFilter]` | Normalizza/deduplica una sola volta per collezione e filtra al cambio filtro prima di paginare. |
| `useGoBack(...)`, `useScrollToTop(...)` | `APP_ROUTES.profileOf(...)` e `!authLoading && !isUserLoading` | Navigazione indietro coerente e reset scroll al completamento dell'attesa utente. |

---

### 2.3 Componenti e Parametri (Props)

#### 1. `MediaCategoryLayout` ([MediaCategoryLayout.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCategoryLayout.jsx))
Shell condivisa con [MovieCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieCategory.jsx) e [TVSeriesCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesCategory.jsx), estesa con la prop facoltativa `loading = false` (che lascia invariati i chiamanti Film e Serie TV).

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `title` | `string` *(req)* | — | Nome localizzato della collezione (`Watchlist`, `Preferiti`/`Favorites`, `Watched`) |
| `subtitle` | `string` | `''` | Etichetta superiore `t('profile.title')` (`Profilo` / `Profile`) |
| `items` | `Array<Object>` *(req)* | — | Card risolte nella lingua attiva (o `[]` durante attesa/lingua errata) |
| `type` | `'movie' \| 'tv' \| 'mixed'` *(req)* | — | Valore `'mixed'`: icona `bi-collection`, `showType={true}`, `showRating={false}` |
| `loading` | `boolean` | `false` | Se `true` con `items.length === 0`, mostra spinner locale (`role="status"`, `t('common.loading')`) nascondendo stato vuoto e pulsanti di paginazione |
| `hasMore` / `isLoadingMore` | `boolean` | `false` | Gestisce il pulsante `Carica altri` (20 card per pagina) o l'indicatore `common.noMoreItems` |
| `error` / `isOffline` | `Error\|string\|Object\|null` / `boolean` | `null` / `false` | Stato errore/offline centrato (`role="alert"`) o avviso sotto la griglia se esistono già card |
| `emptyMessage` | `string` | `t('common.noResults')` | `profile.noFilteredMedia` quando `collectionRefs.length > 0 && filteredTargets.length === 0`, altrimenti messaggio della collezione |
| `headerActions` | `ReactNode` | `undefined` | Slot nell'header fisso che ospita `<ProfileMediaFilter />` |
| `onBack` / `onLoadMore` / `onRetry` | `() => void` | req / `undefined` / `undefined` | Azioni di navigazione, caricamento pagina successiva e retry separato (`handleRetryUser` / `handleRetryMedia`) |

#### 2. Componenti condivisi usati dalla pagina
- **`ProfileMediaFilter`** ([ProfileMediaFilter.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileMediaFilter.jsx)): dropdown a 5 opzioni alimentato da `useDropdownMenu`.
- **`MediaCard`** ([MediaCard.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCard.jsx)): renderizzata da `MediaCategoryLayout` con `showType={true}`, `showRating={false}` e chiave standard `getMediaTargetKey(item)`.
- **`PageNotFound`** ([PageNotFound.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/PageNotFound.jsx)), **`ProfileGuestCard`** ([ProfileGuestCard.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileGuestCard.jsx)) e **`LoadingScreen`** ([LoadingScreen.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/LoadingScreen.jsx)): stati 404, ospite e caricamento iniziale auth/profilo.

# Documentazione Pagina `Profile.jsx`

Documentazione tecnica della pagina [Profile.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx), responsabile del profilo personale (`/Cameos/profile`) e della vista visitatore in sola lettura (`/Cameos/profile/:uid`), con caroselli misti paginati (`Watchlist`, `Preferiti`, `Watched`), filtro a cinque opzioni su desktop e mobile (`Tutti`, `Film`, `Serie TV`, `Stagioni`, `Episodi`) e colonna laterale recensioni collassabile.

---

## Parte 1 — Fetch dei Dati (Architettura, ViewModel, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica l'architettura **MVVM unidirezionale** (`View -> Contexts / ViewModel -> Repository -> Backend -> Firestore / IndexedDB / TMDB -> Models`): `Profile.jsx` non importa mai `UserRepository`, `UserBackend`, `ApiService` o `IndexedDBService`.

```mermaid
flowchart LR
    View["Profile.jsx (View)"] --> Auth["AuthContext\n(sessione + profilo + lingua)"]
    View --> UVM["UserViewModel\n(shared proprio / locale visitatore)"]
    View --> PMVM["ProfileMediaViewModel\n(shared 'profileMedia' proprio / locale visitatore)"]
    UVM --> URepo["UserRepository\n(STORES.USERS)"]
    URepo <--> IDB[("IndexedDBService\nUSERS")]
    URepo --> UBack["UserBackend\n(Firestore users)"]
    PMVM --> MRepo["MovieRepository / SeriesRepository"]
    MRepo <--> IDB2[("IndexedDBService\nMOVIES / SERIES / SEASONS / EPISODES")]
    MRepo --> TMDB[("TMDB API v3 (Lingua attiva)")]
```

La pagina separa nettamente la gestione dell'utente dalla risoluzione delle card:
1. **Profilo utente (`UserViewModel`)**: sul profilo proprio (`/Cameos/profile`) usa l'istanza condivisa (`shared: true`), mentre sul profilo visitatore (`/Cameos/profile/:uid`) istanzia un `UserViewModel` locale (`shared: false`) per non sovrascrivere lo stato personale. Ad ogni ingresso `loadUser(targetUid, { isVisitor, force: true })` sincronizza il documento utente (`UserRepository.getUser` con fallback IndexedDB per il profilo proprio; `UserRepository.getVisitorProfile` online-only per i visitatori).
2. **Card miste (`ProfileMediaViewModel`)**: sul profilo proprio condivide l'istanza registrata come `profileMedia` in `sharedViewModels` (`shared: true`) con `ProfileMediaCategory.jsx`; sui profili visitati usa un'istanza locale (`shared: false`).
3. **Caricamento della sola selezione attiva**: le liste `watchlist`, `favorites` e `watched` di `activeUser` arrivano da Firestore già nel formato standard unico (`MediaReference`: `{ targetKey, id, mediaType, mediaId, seasonNumber, episodeNumber }`) senza alcuna normalizzazione in lettura. Al cambio filtro `filterByMediaType` filtra l'intera collezione prima di paginarla in blocchi da 20 card (`MEDIA_REFS_PAGE_SIZE = 20`). I contatori dei tre tab riflettono il filtro sull'intera collezione, mentre `loadMediaFromRefs` risolve i dettagli **solo per la tab attiva**.
4. **Cambio lingua (`IT / EN`)**: passa esclusivamente da `LanguageContext.setLanguage(nextLang)`. Non riesegue `loadUser` su Firestore; `ProfileMediaViewModel` ricarica pagina 1 della sola selezione attiva nella nuova lingua, nascondendo le card nella lingua precedente (`isWrongLanguage`) e bloccando eventuali append cross-lingua fino al completamento.

---

### 1.2 Layer ViewModel (`UserViewModel`, `ProfileMediaViewModel`, `useViewModel`)

- **`UserViewModel` ([UserViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/user/UserViewModel.js))**:
  - Gestisce `currentUser`, `loadedUid`, `error`, `loadUser`, `syncFromUser` e `togglePreference` con protezione anti-stale (`BaseViewModel.runAsync`) e guardia recency `isOlderSnapshot`.
  - Al cambio utente o logout `_invalidateAndReset` invalida le operazioni in volo.
- **`ProfileMediaViewModel` ([ProfileMediaViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js))**:
  - Estende `MediaCatalogViewModel` (riutilizzando `loadPagination` in [pagination.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js)) e inietta `MovieRepository` e `SeriesRepository` (stesso pattern di `SearchViewModel`).
  - Consuma direttamente riferimenti media standard `MediaReference` (mantenendo distinti `movie:42` e `tv:42`).
  - `loadMediaFromRefs(categoryKey, targets, { page, append, language, force })`:
    - Chiave isolata `profile:${targetUid}:${activeSection}:${mediaTypeFilter}`.
    - Nel ramo non-append calcola la firma `_loadedRefKeys` solo se serve: se una pagina successiva (`loadingMore`) è già in volo per stessa chiave, firma e lingua (e `!force`), restituisce i risultati correnti lasciando terminare l'append senza perdere i progressi.
    - Nel ramo `append: true` salta del tutto calcolo firma e scansione errori.
    - Rileva variazioni alla lista (`!sameSignature`) o errori risolvibili al ritorno online (`hasFailedItems && isNetworkOnline()`), ricomponendo pagina 1 senza forzare la rete (`forceRemote: false`, rispettando il TTL dei Repository).
  - `_loadMediaSummary`: interroga solo le varianti leggere (`appendCredits: false` / `appendAggregateCredits: false`). Per stagioni ed episodi avvia **in parallelo** la richiesta dell'elemento e quella leggera della serie padre, completando nome e immagine mancanti su una copia superficiale senza mutare la cache; se fallisce la sola serie padre la card resta comunque disponibile.
  - `_resolveMediaRef`: isola gli errori sul singolo elemento restituendo un fallback con `resolutionError` (senza compromettere le altre card).
- **Hook React ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js))**:
  - `useUserViewModel({ initialUser, shared })` e `useProfileMediaViewModel({ language, repositories, shared })` collegano i ViewModel tramite `useSyncExternalStore`.

---

### 1.3 Snodo Centrale: Layer Repository, Sorgente Remota e Limiti Offline

| Flusso | Store IndexedDB | Strategia | Note e limiti offline |
| :--- | :--- | :--- | :--- |
| `UserRepository.getUser(uid)` | `STORES.USERS` (`user:<uid>`, `session:current_user`) | Network-First + fallback locale | Il profilo proprio resta leggibile offline se già in cache. |
| `UserRepository.getVisitorProfile(uid)` | Nessuno (solo online) | Chiamata diretta a `UserBackend.getUserById(uid)` | Nessuna cache locale di utenti terzi; offline lancia errore controllato. |
| `MovieRepository.getMovieDetails` (`appendCredits: false`) | `STORES.MOVIES` | TTL 5 min per lingua + fallback offline nella sola lingua attiva | Nessuna chiamata Firestore community; riusa eventuali dettagli completi freschi. |
| `SeriesRepository.getSeriesDetails` / `getSeasonDetails` / `getEpisodeDetails` (`appendAggregateCredits: false` / `appendCredits: false`) | `STORES.SERIES`, `STORES.SEASONS`, `STORES.EPISODES` | TTL 5 min per lingua + fallback offline nella sola lingua attiva | Offline, una card assente nella lingua attiva produce `resolutionError` (senza fallback cross-lingua) e si auto-ripristina al successivo caricamento online. |

- **Costo di rete stimato**: fino a 20 card per pagina; a cache fredda una pagina di 20 film/serie effettua al più 20 GET TMDB, mentre 20 stagioni/episodi di serie distinte possono arrivare fino a 40 GET (elemento più serie padre, al netto di deduplicazione in-flight e cache TTL di 5 minuti).
- **Limite della stagione 0**: `season:1418:0` resta valido nel modello e nella card, ma `APP_ROUTES.seriesOf` apre la serie con stagione 1 predefinita; `episode:1418:0:1` conserva invece `/season/0/episode/1`.

---

### 1.4 Giustificazione dei parametri impiegati

| Parametro | Layer / Chiamata | Valore in `Profile.jsx` | Motivazione tecnica |
| :--- | :--- | :--- | :--- |
| `routeUid` | `useParams().uid` | `undefined` (proprio) o UID stringa | Determina `isVisitor` e imposta `shared: !isVisitor` sia su `useUserViewModel` sia su `useProfileMediaViewModel`. |
| `activeUser` | `currentUser?.uid === targetUid ? currentUser : null` | Utente validato per la route corrente | Alimenta `filteredCollections` e `loadMediaFromRefs`: se il caricamento termina senza utente, i contatori tornano a zero ed evitano spinner bloccati su vecchi dati di sessione. |
| `mediaTypeFilter` | Stato locale (`'all' \| 'movie' \| 'tv' \| 'season' \| 'episode'`) | Default `'all'` | Applicato via `filterByMediaType` direttamente sulle liste di `activeUser` su tutti i tab e passato a `APP_ROUTES.profileCollectionOf` (omettendo `?type=` per `'all'`). |
| `normalizedLang` | `useTranslation()` -> `useProfileMediaViewModel` | `'it-IT'` o `'en-US'` | Guida il caricamento della sola selezione attiva nella lingua corrente senza rileggere il profilo da Firestore. |
| `handleRetryUser` / `handleRetryMedia` | Retry separati | `force: true` sul solo layer fallito | `PageNotFound` e `ProfileReviewsList` ritentano solo `loadUser`; `ProfileMediaGrid` usa `vmError ? handleRetryUser : handleRetryMedia`, evitando doppi caricamenti e uso di snapshot superati. |

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e gestione degli stati

Le route `/Cameos/profile` e `/Cameos/profile/:uid` in [App.jsx](file:///C:/GitHub_Repositories/Cameos/src/App.jsx) montano `<Profile key={pathname} />`, resettando scheda, filtro (`Tutti`) e collasso recensioni al cambio profilo.

```mermaid
flowchart TD
    Route["Profile.jsx (/profile | /profile/:uid)"]
    Route -->|"authLoading"| Loader["LoadingScreen"]
    Route -->|"!user"| Guest["ProfileGuestCard"]
    Route -->|"isVisitor && !isUserLoading && !profileData"| VisState["PageNotFound (404 o errore + handleRetryUser)"]
    Route -->|"autenticato"| Split["profile-split-layout"]

    Split --> Main["profile-main-column (scroll indipendente su desktop/tablet)"]
    Split -->|"!isMobile && !isVisitor"| RevCol["profile-reviews-column (collassabile con aria-hidden + inert)"]

    Main --> TopBar["profile-top-bar: back-btn + CTA recensioni mobile / expand-btn desktop"]
    Main --> Header["ProfileHeader (avatar, nome/email, stat Amici, lingua IT/EN, logout)"]
    Main --> Toolbar["profile-tabs-toolbar: ProfileTabs + ProfileMediaFilter (desktop e mobile)"]
    Main --> Panel["div#profile-collection-tabpanel (role='tabpanel'): ProfileMediaGrid"]
    RevCol --> RevList["ProfileReviewsList"]
```

#### Stati di visualizzazione
- **Auth loading / Ospite**: `authLoading` mostra `<LoadingScreen />`; `!user` mostra `<ProfileGuestCard onBack={goBack} />` con `0` richieste di profilo o media.
- **Visitatore non trovato vs Errore/Offline**: delega a [PageNotFound](file:///C:/GitHub_Repositories/Cameos/src/pages/PageNotFound.jsx) passando `onRetry={vmError ? handleRetryUser : undefined}`.
- **Collezioni (`ProfileMediaGrid`)**: gestisce caricamento (`role="status"` + `loadingLabel`), errore (`role="alert"` + icona offline/errore + `Riprova`, anche quando ci sono già card visibili), stato vuoto (`profile.noFilteredMedia` solo quando `activeTotalValid > 0 && activeTargets.length === 0`, altrimenti messaggio della collezione) e carosello `MediaCarousel` a 2 righe `type="mixed"` con paginazione incrementale (`onLoadMore`).
- **Split-view desktop/tablet**: `.profile-main-column` scorre indipendentemente dalla colonna recensioni (`height: calc(100dvh - var(--profile-navbar-offset))`); al collasso della colonna recensioni il focus si sposta sul pulsante di espansione (`expandReviewsBtnRef`). In modalità visitatore la colonna recensioni e tutti i controlli correlati sono omessi.

---

### 2.2 Utilizzo degli Hooks e motivazioni

| Hook | Codice / Dipendenze | Come funziona e perché viene usato |
| :--- | :--- | :--- |
| `useAuth()` | `{ user, userProfile, loading, logout }` | Stato sessione Firebase, profilo cached e azione logout. |
| `useDevice()` | `{ isMobile }` | Governa lo split-view desktop/tablet e la CTA Recensioni mobile. |
| `useNetwork()` | `{ isOffline }` | Propaga lo stato di connettività a `ProfileMediaGrid` per l'icona offline. |
| `useTranslation()` | `{ t, normalizedLang, setLanguage }` | Traduzioni live e unico punto di aggiornamento della lingua utente (`setLanguage`). |
| `useReducedMotion()` | `motion/react` | Disattiva le transizioni del pulsante di espansione recensioni con `prefers-reduced-motion`. |
| `useUserViewModel(...)` | `{ initialUser, shared: !isVisitor }` | Carica e osserva il profilo target (`sharedUserVM` sul profilo proprio, isolato per visitatori). |
| `useProfileMediaViewModel(...)` | `{ language: normalizedLang, shared: !isVisitor }` | Carica e pagina le card miste della sola collezione/filtro attivi (`profileMedia` condiviso sul profilo proprio, isolato per visitatori). |
| `useMemo` (`normalizedCollections`, `filteredCollections`) | `[activeUser]` e `[normalizedCollections, mediaTypeFilter]` | Separa la normalizzazione/deduplica (eseguita solo al cambio utente) dal filtro (eseguito al cambio filtro) mantenendo stabile `activeTargets` per gli effetti. |
| `useGoBack(...)`, `useScrollToTop(...)`, `useElementOuterHeight(...)` | [domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/dom/domUtils.js) | Navigazione indietro coerente, reset scroll e misura live della navbar per lo split-view. |
| `useCallback` (`handleLoadMore`, `handleRetryUser`, `handleRetryMedia`, `handleSelectSection`, `handleLanguageChange`, `handleLogout`) | Deps minime | Mantiene stabili le callback passate ai componenti figli. |

---

### 2.3 Componenti e Parametri (Props)

#### 1. `ProfileHeader` ([ProfileHeader.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileHeader.jsx))
| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `avatarUrl` | `string \| null` | `undefined` | URL immagine per `FriendAvatar` |
| `displayName` | `string` *(req)* | — | Username principale (`<h1>`) |
| `displayEmail` | `string` | `''` | Indirizzo email sottostante |
| `friendsCount` | `number` | `0` | Contatore amici su due righe (link a `/friends` sul profilo proprio, statico per visitatore) |
| `isVisitor` | `boolean` | `false` | Nasconde selettore lingua e logout, rende non cliccabile il contatore amici |
| `onLanguageChange` | `(lang: string) => void \| Promise<void>` | `undefined` | Callback cambio lingua `IT / EN` |
| `onLogout` | `() => void \| Promise<void>` | `undefined` | Callback disconnessione |
| `className` | `string` | `''` | Classi spaziali esterne (`"mb-3 mb-md-4"` in `Profile.jsx`) |

#### 2. `ProfileTabs` ([ProfileTabs.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileTabs.jsx))
| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `activeSection` | `'watchlist' \| 'favorites' \| 'watched'` *(req)* | — | Tab attiva (`aria-selected`, collegata via `aria-controls="profile-collection-tabpanel"`) |
| `onSelectSection` | `(section) => void` *(req)* | — | Selezione collezione attiva |
| `counts` | `{ watchlist?: number, favorites?: number, watched?: number }` *(req)* | — | Conteggi filtrati mostrati accanto a ciascuna tab |
| `className` | `string` | `''` | Classi spaziali/allineamento esterne (`"justify-content-center"` in `Profile.jsx`) |

#### 3. `ProfileMediaFilter` ([ProfileMediaFilter.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileMediaFilter.jsx))
Espone sempre le 5 opzioni (`Tutti`, `Film`, `Serie TV`, `Stagioni`, `Episodi`) tramite `useDropdownMenu` ([domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/dom/domUtils.js)).

| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `value` | `'all' \| 'movie' \| 'tv' \| 'season' \| 'episode'` *(req)* | — | Filtro tipo media selezionato |
| `onChange` | `(nextValue) => void` *(req)* | — | Aggiorna lo stato locale del filtro solo se il valore cambia |
| `className` | `string` | `''` | Classi spaziali esterne (es. `"flex-shrink-0"` in `ProfileReviewsList`) |

#### 4. `ProfileMediaGrid` ([ProfileMediaGrid.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileMediaGrid.jsx))
| Prop | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `title` / `titleLink` | `string` | `''` / `undefined` | Titolo carosello e link verso `ProfileMediaCategory` (senza `?type=` per `'all'`) |
| `items` | `Array<Object>` | `[]` | Modelli `Movie`/`Series`/`Season`/`Episode` (o fallback `resolutionError`) passati a `MediaCarousel` (`type="mixed"`, `rows={2}`, `showRating={false}`) |
| `loading` / `error` / `isOffline` | `boolean` / `Error\|string\|Object\|null` / `boolean` | `false` / `null` / `false` | Stati di caricamento, errore (anche in coda con card già visibili) e icona offline |
| `loadingLabel` / `errorLabel` / `emptyLabel` | `string` | `''` | Messaggi localizzati per ciascuno stato |
| `hasMore` / `isLoadingMore` / `onLoadMore` | `boolean` / `boolean` / `() => void` | `false` / `false` / `undefined` | Controllo paginazione incrementale a 20 card per pagina |
| `onRetry` | `() => void` | `undefined` | Retry isolato (`handleRetryUser` se `vmError`, altrimenti `handleRetryMedia`) |
| `className` | `string` | `''` | Classi spaziali esterne inoltrate al carosello o al box di stato |

#### 5. Componenti di supporto e sezioni fuori perimetro
- **`ProfileGuestCard`** ([ProfileGuestCard.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileGuestCard.jsx)): card di invito al login quando `!user` (`onBack`, `className="flex-grow-1"`).
- **`ProfileReviewsList`** ([ProfileReviewsList.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/profile/ProfileReviewsList.jsx)): colonna laterale recensioni del profilo proprio con `onCollapse`, `onRetry={handleRetryUser}` e `className="w-100 h-100"` (`"w-100"` in `ProfileReviews`); opera sui record `Review` già in `users/{uid}.reviews` con `0` chiamate TMDB.

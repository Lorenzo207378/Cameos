# Paginazione Catalogo — `../../src/viewmodel/base/pagination.js`

Documentazione tecnica del modulo di paginazione condiviso da catalogo, ricerca e liste del profilo in **Cameos** ([pagination.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js)).

---

## 1. Ruolo e principi progettuali

`pagination.js` centralizza la logica di caricamento paginato per catalogo, ricerca e collezioni profilo (`MovieViewModel`, `SeriesViewModel`, `SearchViewModel` e `ProfileMediaViewModel`), invocata tramite [MediaCatalogViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/MediaCatalogViewModel.js).

Principi chiave del modulo:

- **Una sola pagina per chiamata**: ogni invocazione scarica esattamente 1 pagina (`page: 1` su caricamento iniziale, cambio lingua o retry; `current.page + 1` in append).
- **Stato isolato per categoria**: lista e metadati sono indicizzati per `categoryKey` (`categoryMovies[key]`, `categorySeries[key]`, `categoryResults[key]`, `categoryMedia[key]` e `categoryPagination[key]`), permettendo caricamenti paralleli senza interferenze.
- **Nessun uso di `vm.runAsync`**: errori e stati di caricamento di una categoria non sovrascrivono mai i flag globali del ViewModel (`vm.state.loading` e `vm.state.error`, usati ad esempio dallo slider Trending).
- **Nessuna cancellazione via `AbortController`**: la protezione contro risposte obsolete è affidata a un token numerico sequenziale (`vm._requestCounters`), mantenendo compatibilità piena con la deduplicazione in-flight di `ApiService`/`BaseRepository`, la cache IndexedDB e React `StrictMode`.

---

## 2. Flusso di esecuzione

```mermaid
flowchart TD
    Start["loadCategoryPagination(vm, options)"] --> Normalize["Normalizza language e legge stato current"]
    Normalize --> CheckAppend{"isAppend?"}

    CheckAppend -- "Si" --> GuardAppend{"!current o page < 1 o loading o loadingMore o !hasMore o language != current.language?"}
    GuardAppend -- "Si" --> ReturnCurrent1["Esce: ritorna currentItems senza fetch"]
    GuardAppend -- "No" --> TargetPage["Calcola targetPage"]

    CheckAppend -- "No" --> GuardReuse{"!force e page > 0 e stessa language e non in loading e !error?"}
    GuardReuse -- "Si" --> ReturnCurrent2["Esce: riusa dati in memoria (0 fetch)"]
    GuardReuse -- "No" --> TargetPage

    TargetPage --> Token["Aggiorna token sequenziale in vm._requestCounters"]
    Token --> PreFetch["updateCategoryPagination: loading / loadingMore, error = null"]
    PreFetch --> Fetch["await fetchPage(targetPage)"]

    Fetch -- "Successo" --> StaleOk{"isCurrentRequest()?"}
    StaleOk -- "No" --> ReturnStale["Scarta risposta obsoleta"]
    StaleOk -- "Si" --> Merge["mergePage(response, targetPage, existing, fallbackTotal)"]
    Merge --> Commit["vm.setState atomico: lista + categoryPagination"]

    Fetch -- "Errore" --> LogErr["console.error"]
    LogErr --> StaleErr{"isCurrentRequest()?"}
    StaleErr -- "No" --> ReturnFinal["Ignora errore obsoleto"]
    StaleErr -- "Si" --> CommitErr["updateCategoryPagination: loading = false, loadingMore = false, error = message"]

    Commit --> ReturnFinal["Ritorna vm.state[listMapProp][categoryKey]"]
    CommitErr --> ReturnFinal
```

---

## 3. Tipi, parametri e struttura dello stato

### 3.1 Stato di categoria — `CategoryPaginationState` ([L1–L10](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L1-L10))

| Campo | Tipo | Valore a freddo | Quando cambia | Ruolo nella UI |
| :--- | :--- | :--- | :--- | :--- |
| `page` | `number` | `0` | Su risposta valida (`targetPage`) | Ultima pagina caricata con successo (`0` indica nessun caricamento riuscito) |
| `totalPages` | `number` | `0` | Su risposta valida (`response.total_pages`) | Totale pagine disponibili secondo TMDB |
| `hasMore` | `boolean` | `false` | Su risposta valida (`page < totalPages`) | Abilita pulsante "Carica altri" / fetch successivo del carosello |
| `loadingMore` | `boolean` | `false` | `true` durante `append`, `false` al termine | Mostra spinner compatto di append senza nascondere gli elementi visibili |
| `loading` | `boolean` | `false` | `true` durante caricamento non-append, `false` al termine | Mostra `LoadingScreen` o placeholder di sezione |
| `error` | `string \| null` | `null` | Azzerato a pre-fetch/successo, valorizzato nel `catch` | Mostra banner/alert di errore con CTA "Riprova" |
| `language` | `string \| undefined` | `undefined` | Solo al commit di una risposta valida | Lingua effettiva dei dati in memoria (es. `'it-IT'`, `'en-US'`) |

### 3.2 Opzioni di `loadCategoryPagination(vm, options)` ([L63–L79](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L63-L79))

| Parametro | Tipo | Default | Ruolo |
| :--- | :--- | :--- | :--- |
| `vm` | `PaginatedViewModel` | — | Istanza ViewModel (`MovieViewModel`, `SeriesViewModel`, `SearchViewModel` o `ProfileMediaViewModel`) con `state`, `setState`, `language`, `normalizeLanguage`, `_requestCounters` |
| `options.categoryKey` | `string` | — | Chiave categoria (es. `'upcoming'`, `'action'`, `'movie'`, `'profile:<uid>:<collection>:<filter>'`) |
| `options.listMapProp` | `string` | — | Proprietà dello stato che contiene la mappa liste (`'categoryMovies'`, `'categorySeries'`, `'categoryResults'` o `'categoryMedia'`) |
| `options.asyncKey` | `string` | `` `loadPagination_${categoryKey}` `` | Chiave usata in `vm._requestCounters` per isolare il token sequenziale |
| `options.fetchPage` | `(page: number) => Promise<{ results?, total_pages? }>` | — | Callback che interroga il Repository per una singola pagina |
| `options.params` | `PaginationParams` | `{}` | Opzioni della richiesta corrente (vedi tabella 3.3) |

### 3.3 Parametri di chiamata — `PaginationParams` ([L24–L30](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L24-L30))

| Campo | Tipo | Default | Effetto |
| :--- | :--- | :--- | :--- |
| `page` | `number` | `1` (refresh) / `(current.page \|\| 0) + 1` (append) | Pagina esplicita da richiedere |
| `append` | `boolean` | `false` | Se `true`, accoda la pagina successiva agli elementi esistenti |
| `language` | `string` | `vm.language` | Lingua richiesta, normalizzata tramite `vm.normalizeLanguage(...)` (`'it'` → `'it-IT'`) |
| `force` | `boolean` | `false` | Se `true`, bypassa il riuso in memoria e forza un nuovo fetch (usato da "Riprova") |

---

## 4. Helper interno `mergePage` ([L39–L60](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L39-L60))

Funzione pura che unisce la nuova pagina agli elementi già presenti e calcola i metadati risultanti:

| Passo | Implementazione | Motivo |
| :--- | :--- | :--- |
| Deduplicazione ordinata | Inserisce prima `existingItems` e poi `response?.results` in una `Map` indicizzata per `item.id ?? title/name` | Preserva l'ordine già mostrato all'utente ed elimina duplicati tra pagine TMDB adiacenti (aggiornando in-place eventuali elementi ripetuti) |
| Calcolo `totalPages` | `response?.total_pages ?? fallbackTotalPages` | Evita `NaN` o reset errati se un payload parziale o mock omette `total_pages` |
| Calcolo `hasMore` | `page < totalPages` | Ferma la paginazione all'ultima pagina reale |
| Reset append | `loadingMore: false` | Chiude il flag di append dentro lo stesso oggetto metadati |

---

## 5. Ciclo di vita dettagliato di `loadCategoryPagination`

### 5.1 Guard di ingresso e calcolo pagina ([L80–L95](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L80-L95))

Prima di toccare lo stato o avviare chiamate asincrone, la funzione valuta due guard esclusivi:

| Modalità | Condizione di uscita anticipata | Motivo |
| :--- | :--- | :--- |
| **Append** (`isAppend === true`) | `!current \|\| current.page < 1 \|\| current.loading \|\| current.loadingMore \|\| !current.hasMore \|\| current.language !== language` | Impedisce di accodare prima di pagina 1, evita richieste duplicate mentre un caricamento è in corso, blocca fetch oltre l'ultima pagina ed evita di mescolare lingue diverse nella stessa lista |
| **Refresh / Iniziale** (`isAppend === false`) | `!params.force && current && current.page > 0 && current.language === language && !current.loading && !current.loadingMore && !current.error` | Su back-navigation nella stessa lingua riusa i dati già in memoria con `0` fetch e `0` flash di caricamento; ricarica invece su prima visita, cambio lingua, errore attivo o `force: true` |

Se nessuno dei guard scatta, `targetPage` vale:
- `params.page || (current?.page || 0) + 1` in modalità append;
- `params.page || 1` in modalità iniziale/refresh.

### 5.2 Token sequenziale anti-stale ([L111–L117](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L111-L117))

| Operazione | Effetto su `vm._requestCounters` | `requestSeq` salvato | Cosa invalida |
| :--- | :--- | :--- | :--- |
| **Refresh / Iniziale / Retry** (`!isAppend`) | Incrementa `prevSeq + 1` e aggiorna la `Map` | `prevSeq + 1` | Tutti i refresh e gli append precedenti ancora in volo per la stessa `asyncKey` |
| **Append** (`isAppend`) | Nessun incremento | `prevSeq` (stessa generazione) | Nulla (due append paralleli sono già bloccati da `current.loadingMore` a [L87](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L87)) |

Dopo l'`await`, `isCurrentRequest()` verifica `(vm._requestCounters.get(asyncKey) || 0) === requestSeq`.

**Perché resta utile anche se il cambio lingua avviene solo da `Profile.jsx`:**
- `MovieViewModel` e `SeriesViewModel` sono **singleton condivisi** tra le route e le fetch in corso non vengono annullate all'unmount.
- Su rete lenta, una richiesta partita su `Movies`/`MovieCategory` può restare aperta mentre l'utente cambia lingua in `Profile.jsx` e torna indietro, oppure durante la transizione rapida `Movies` → `MovieCategory` (o doppio mount `StrictMode`).
- Costa 6 righe e non introduce la complessità di propagare `AbortSignal` / filtrare `AbortError` attraverso tutti i 5 layer MVVM.

### 5.3 Stato di caricamento pre-fetch ([L119–L127](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L119-L127))

Aggiorna solo `categoryPagination[categoryKey]` tramite `updateCategoryPagination((prev) => ...)` in forma funzionale (sicuro in caso di categorie caricate in parallelo):

| Campo scritto | Valore | Motivo |
| :--- | :--- | :--- |
| `page` / `totalPages` / `hasMore` | `prev?.<campo> ?? 0` (o `false`) | A freddo inizializza a `0 / 0 / false`; su append o retry mantiene visibili i metadati correnti fino alla risposta |
| `language` | `...(prev?.language ? { language: prev.language } : {})` | Non dichiara la nuova lingua prima che la fetch riesca: se un cambio lingua fallisce offline, `language` continua a corrispondere ai titoli effettivamente mostrati |
| `loading` | `!isAppend` | Attiva il loader pieno solo su caricamento iniziale/refresh |
| `loadingMore` | `isAppend` | Attiva il loader di append solo su "Carica altri" / scorrimento carosello |
| `error` | `null` | Rimuove subito l'alert di un errore precedente quando parte un nuovo tentativo |

### 5.4 Fetch, merge e commit atomico ([L129–L149](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L129-L149))

| Riga | Azione | Dettaglio |
| :--- | :--- | :--- |
| [L130](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L130) | `await fetchPage(targetPage)` | Chiama il Repository (Network-First + cache TTL 5 min + fallback IndexedDB nella sola lingua richiesta) |
| [L131–L133](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L131-L133) | `if (!isCurrentRequest()) return ...` | Scarta la risposta se superata da un refresh più recente |
| [L135](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L135) | Calcolo `existing` | In append rilegge la lista aggiornata in `vm.state` *dopo* l'`await`; in refresh parte da `[]` per sostituirla |
| [L136](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L136) | Calcolo `fallbackTotal` | In append usa `current?.totalPages \|\| 1`; in refresh usa `1` |
| [L137](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L137) | `mergePage(...)` | Produce `{ items, pagination }` deduplicati |
| [L139–L149](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L139-L149) | `vm.setState((prev) => ...)` | Aggiorna **in modo atomico** sia `[listMapProp][categoryKey]` sia `categoryPagination[categoryKey]` (`...pagination, language, loading: false, error: null`), producendo 1 solo render React |

### 5.5 Gestione errore ([L150–L164](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L150-L164))

| Aspetto | Comportamento | Effetto pratico |
| :--- | :--- | :--- |
| Logging | `console.error(...)` sempre eseguito | Visibilità diagnostica anche se la richiesta è obsoleta |
| Guard anti-stale | `if (isCurrentRequest())` | Un fallimento tardivo di una vecchia richiesta non sovrascrive uno stato più recente riuscito |
| Normalizzazione messaggio | `error instanceof Error ? error.message : String(error)` | Garantisce una stringa pulita per gli alert UI |
| Conservazione stato | Spegne `loading: false` e `loadingMore: false`, salva `error`, preserva `page`, `totalPages`, `hasMore`, `language` e lista esistente | Su fallimento a freddo restano `page: 0, hasMore: false` (impedendo ad eventuali append di saltare pagina 1); su append o refresh fallito gli elementi già caricati restano visibili |

---

## 6. Matrice degli scenari operativi

| Scenario | Parametri in ingresso | Fetch eseguite | Stato finale `categoryPagination[key]` | Comportamento UI |
| :--- | :--- | :---: | :--- | :--- |
| Prima apertura categoria | `{ page: 1, language }` | `1` (pag. 1) | `page: 1, hasMore, language, loading: false, error: null` | Mostra griglia/carosello con pagina 1 |
| Back-navigation stessa lingua | `{ page: 1, language }` | `0` | Invariato (mantiene le pagine già caricate) | Ritorno immediato senza spinner/flash |
| "Carica altri" / fine carosello | `{ append: true, language }` | `1` (pag. `N+1`) | `page: N+1, loadingMore: false, error: null` | Accoda i nuovi elementi deduplicati |
| Cambio lingua da Profilo | `{ page: 1, language: nuova }` | `1` (pag. 1 nuova lingua) | Lista sostituita, `page: 1, language: nuova` | Ricarica pagina 1 nella nuova lingua |
| Click "Riprova" | `{ page: 1, language, force: true }` | `1` (pag. 1) | `page: 1, error: null` | Recupera da errore o forza refresh |
| Fallimento a freddo (offline senza cache) | `{ page: 1, language }` | `1` (fallita) | `page: 0, totalPages: 0, hasMore: false, error` | Mostra errore + CTA "Riprova"; append bloccato |
| Fallimento in append | `{ append: true, language }` | `1` (fallita) | `page: N` invariata, `loadingMore: false, error` | Elementi già visibili restano intatti + alert errore |
| Fallimento cambio lingua offline | `{ page: 1, language: nuova }` | `1` (fallita) | `language` resta la vecchia, `error` valorizzato | Lista vecchia resta visibile; `isWrongLanguage` in Category forza retry su pag. 1 |
| Risposta/errore obsoleto in volo | Richiesta con `requestSeq` vecchio | Già in corso | Nessuna modifica allo stato | Scartato silenziosamente |

---

## 7. Chiamanti e copertura test

### 7.1 Chiamanti nel codice sorgente

| Layer | File | Metodo / Punto d'ingresso |
| :--- | :--- | :--- |
| Base ViewModel | [MediaCatalogViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/MediaCatalogViewModel.js) | `loadPagination(options)` |
| ViewModel Film | [MovieViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/movies/MovieViewModel.js) | `loadUpcomingMovies`, `loadMoviesFromCategory` (e `loadFilmsFeed`) |
| ViewModel Serie | [SeriesViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/series/SeriesViewModel.js) | `loadUpcomingSeries`, `loadSeriesFromCategory` (e `loadSeriesFeed`) |
| ViewModel Ricerca | [SearchViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/search/SearchViewModel.js) | `searchMedia`, `searchPeople` (e `search`) |
| ViewModel Liste Profilo | [ProfileMediaViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js) | `loadMediaFromRefs` (blocchi da 20 card miste; preserva un eventuale `loadingMore` in volo al rientro su stessa chiave, firma e lingua senza modificare `pagination.js`) |
| Pagine Catalogo | [Movies.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Movies.jsx), [TVSeries.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeries.jsx) | Caricamento feed iniziale, append caroselli, retry per categoria |
| Pagine Categoria | [MovieCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieCategory.jsx), [TVSeriesCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesCategory.jsx) | Caricamento categoria, "Carica altri", retry e `isWrongLanguage` |
| Pagine Ricerca e Profilo | [Search.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Search.jsx), [Profile.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx), [ProfileMediaCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/ProfileMediaCategory.jsx) | Caricamento pagina 1, append incrementale, cambio lingua e retry |

### 7.2 Suite di test di regressione

| Suite | Copertura principale su `pagination.js` |
| :--- | :--- |
| [test-pagination-state.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-pagination-state.mjs) | Scarto append obsoleto dopo refresh, blocco append durante initial load, recovery da errore, fallimento a freddo (`page: 0, hasMore: false`), rifiuto append cross-lingua e normalizzazione tag brevi (`'it'` → `'it-IT'`) |
| [test-architecture.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-architecture.mjs) | Deduplicazione in-place su `mergePage`, arresto a `total_pages`, paginazione concorrente tra categorie diverse |
| [test-catalog-cache.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-catalog-cache.mjs) | Riuso in memoria nella stessa sessione e refresh singolo con `force: true` |
| [test-movies-edge-cases.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-movies-edge-cases.mjs), [test-tvseries-edge-cases.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-tvseries-edge-cases.mjs) | Append, rivisita senza flash, errore su refresh forzato senza perdita di dati |
| [test-carousel-loading.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-carousel-loading.mjs) | Test end-to-end in Chrome reale: 1 pagina per click, cambio lingua live, recovery da alert di append, guard categoria invalida |

# Cameos — Project Agent Guidelines

Guida operativa persistente per il repository **Cameos** (React 19 + JS/JSX con JSDoc + Vite + Bootstrap 5 + Firebase 13 + IndexedDB, architettura MVVM).

## 1. Workflow di revisione pagina-per-pagina

Quando l'utente chiede di revisionare una pagina (`src/pages/<Page>.jsx`), caricare sempre insieme le skill globali:
- `review` (workflow completo: inventario vertical slice, audit dati/architettura/ViewModel, audit React/lifecycle, audit UI, report con tabella approvazione in modalità **report-only** di default, test limite, verification gate, documentazione finale in 2 parti in `docs/pages/<page-slug>.md`).
- `mvvm`, `react`, `cleancode` (gerarchia: `mvvm` per confini tra layer, `react` per lifecycle/hooks/PropTypes/styling, `cleancode` per diff chirurgici e verification gate).
- **Controllo di coerenza cross-slice (parità tra pagine sorelle)**: ogni volta che una revisione introduce un nuovo guard difensivo su un pattern ricorrente (es. validazione parametri route, isolamento errori su singleton, token anti-stale), verificare prima della chiusura anche i loader/pagine sorelle già marcate `Completata` e segnalare nel report eventuali disallineamenti da riallineare.
- **Checkpoint utente prima dei test (editing massivo)**: nei lavori di editing massivo (modifiche multi-file, refactor UI/layout o interventi estesi), al termine della fase di modifica al codice e **prima** di scrivere, aggiornare o eseguire i test, fermarsi e chiedere all'utente se è soddisfatto del lavoro o se vuole sistemare qualcosa.

Aggiornare la tabella di avanzamento in fondo a questo file al completamento di ogni pagina.

## 2. Architettura e convenzioni consolidate

- **MVVM unidirezionale rigoroso**: `View -> ViewModel -> Repository -> Backend -> ApiService / IndexedDB -> Models`. Nessun import inverso, nessun ciclo (`import-x/no-cycle` deve restare a `0`), nessun accesso diretto di View/Context a Repository, Backend, `ApiService`, `IndexedDBService` o `data/`.
- **Gerarchia classi base (SRP)**:
  - `src/viewmodel/BaseViewModel.js` (stato osservabile `useSyncExternalStore`, `runAsync`, lingua, connettività) → ViewModel trasversali (`CameoViewModel`, `PersonViewModel`, `SearchViewModel`, ecc.) e `src/viewmodel/MediaCatalogViewModel.js` (paginazione unificata `loadPagination`, feed/categorie, `isValidNumericParam`, `mapPaginatedResult`, `_isRouteEntityLoading`) → ViewModel di catalogo (`MovieViewModel`, `SeriesViewModel`). Adapter React separati in `src/viewmodel/useViewModel.js` (registro condiviso `sharedViewModels`) e `src/viewmodel/useProfileLoader.js`.
  - `src/repository/BaseRepository.js` (dedup in-flight, TTL 5 min, Network-First + fallback offline, `_cacheEntitiesFromList`, `_executeEntityDetails`) → Repository trasversali (`CameoRepository`, `PersonRepository`, ecc.) e `src/repository/MediaCatalogRepository.js` (paginazione catalogo, generi, ricerca) → Repository di catalogo (`MovieRepository`, `SeriesRepository`).
  - `src/backend/MediaCatalogBackend.js` (paginazione TMDB, dettagli con `append_to_response`, ricerca) → Backend di catalogo (`MovieBackend`, `SeriesBackend`); backend non-catalogo (`CameoBackend`, `PersonBackend`, `UserBackend`, ecc.) restano classi standalone senza `BaseBackend`.
- **Standard componenti e consumo ViewModel nelle View**:
  - Dichiarare sempre i componenti React come `export default function ComponentName(...)` (niente wrapper manuali `export default memo(...)`: la memoizzazione automatica è affidata a **React Compiler**).
  - Usare sempre gli hook dedicati (`use*ViewModel`) e destrutturare solo slice e azioni effettivamente usati (mai passare l'intero oggetto ViewModel nelle dipendenze di `useEffect`/`useMemo`/`useCallback`).
  - Ogni metodo sincrono di un ViewModel che legge `this.state` e viene invocato durante il render **deve** essere elencato in `static stateSelectors` della classe ViewModel, così `useViewModel` lo ri-associa ad ogni snapshot `state` (compatibilità React Compiler) mantenendo stabili le azioni asincrone.
  - Preferire firme ad oggetto opzioni (`{ initialPages, limit, append, language, force }`) e stati `loading` / `error` / `onRetry` uniformi tra sezioni.
  - Per mappe di callback per categoria fuori da `.map()`, usare `useMemo`; per singole callback, `useCallback`.
- **Moduli di supporto**:
  - Configurazione categorie TMDB separata dalla presentazione UI: `src/utils/media/mediaCategoryConfig.js` (Backend/VM) vs `src/utils/media/mediaCategoryPresentation.js` (View). `src/utils/media/mediaCategories.js` è solo barrel di compatibilità.
  - Classificazione pura camei estratta in `src/backend/cameos/cameoClassification.js` (nessun coupling tra `SeriesBackend` e singleton `cameoBackend`).
  - I modelli in `src/models/*.js` importano sempre dai moduli foglia (`./utils/modelUtils.js`, `./utils/mediaLabels.js`), mai dal barrel `./utils/index.js`.

## 3. Esclusioni fisse (fuori perimetro)

- **Area Utente, Amici, Preferenze e Recensioni** (sviluppate su branch separato, verifica rinviata a un secondo momento): non modificare né segnalare come bloccanti `src/components/ReviewSection.jsx`, `src/components/media/MediaPreferencesBar.jsx`, `src/viewmodel/reviews/*`, `src/repository/reviews/*`, `src/backend/reviews/*`, `src/viewmodel/user/*`, `src/repository/user/*`, `src/backend/user/*`, `src/viewmodel/social/*`, `src/repository/social/*`, `src/backend/social/*`, `src/pages/Authentication.jsx`, `src/pages/Profile*.jsx`, `src/pages/Friends.jsx`, né i 4 import di `src/data/catalogData.js` (`Movies.jsx`, `TVSeries.jsx`, `MovieDetail.jsx`, `TVSeriesDetail.jsx`).
- **Script di test**: ignorare eventuali warning lint dentro `scripts/test-*.mjs`.
- **Report storici in `docs/` fuori da `docs/pages/`**: non modificare né allineare i file di analisi puntuale in `docs/` esterni alle guide architetturali e alle schede pagina (es. `home-fetch-audit.md`, `media-search.md`, `non-social-audit.md`, `non-social-audit-inventory.json`, `code-cleanup-audit.md`, `kiss-review.md`). Mantenere aggiornate le guide architetturali `docs/repository-and-cache.md`, `docs/service-and-tmdb-source.md`, `docs/react-compiler.md` e la documentazione per pagina dentro `docs/pages/`.

## 4. Decisioni progettuali già approvate

- **Persistenza liste in IndexedDB non distruttiva (isolata per lingua)**: `_cacheEntitiesFromList` inserisce record `isComplete: false` **solo se assenti** per la specifica chiave `<entity>:<id>:<lang>` (`{ shouldReplace: (existing) => !existing }`), senza mai sovrascrivere record già presenti, dettagli completi (`isComplete: true`) o copie in altre lingue.
- **Fetch TMDB monolingua nella lingua attiva (`1 GET` per risorsa)**: eliminato il fetch bilingue parallelo (`IT+EN`) e la logica di merging tra lingue. `ApiService` invia una sola richiesta nella lingua selezionata dall'utente (`normalizeLanguage`), arricchisce i dettagli con `append_to_response`, `include_image_language: "<langKey>,null"` e `include_video_language: "<langKey>,en,null"` (o `'en,null'`), e converte i percorsi immagine in URL completi tramite `enrichWithImageUrls`. Documentato in `docs/service-and-tmdb-source.md`.
- **Cache per lingua con TTL indipendenti e isolamento offline rigoroso (Opzione B)**: ogni copia linguistica (`<entity>:<id>:<lang>` e `STORES.QUERIES` con `language=<lang>`) mantiene il proprio TTL indipendente di 5 minuti (`CATALOG_CACHE_TTL_MS = 300_000 ms`). Offline o su errore di rete (`_getLocalEntity` / `_searchLocalEntities`), il Repository consulta esclusivamente la lingua richiesta e **non applica alcun fallback cross-lingua** (restituisce errore offline controllato se la lingua attiva non è in cache). Documentato in `docs/repository-and-cache.md`.
- **Semplicità e trasparenza in `src/service` e `src/backend` (P1–P5)**: nessun worker pool duplicato nel Backend (`_enrichWithConcurrency` rimosso, concorrenza limitata centralmente dalla coda FIFO max 10 di `ApiService`), nessun loop N+1 in `MovieBackend.getUpcomingMovies` e `NotificationBackend.markAllNotificationsAsRead`, euristiche camei interamente confinate in `src/backend/cameos/cameoClassification.js`, query Firestore unificate in `firestoreAdapter.queryByField`.
- **Offline a freddo con cache vuota**: accettato che l'app sia una WebApp online-first in cui la cache supporta una navigazione offline limitata ai contenuti già visitati nella lingua attiva; la gestione dedicata di `trendingState` per `TrendingMediaCardSlider` resta sospesa.
- **Pagine gemelle `Movies.jsx` e `TVSeries.jsx`**: mantenute intenzionalmente come file separati (1:1 speculari oggi, libere di divergere in futuro); paginazione iniziale caroselli fissata a `initialPages: 1`.
- **`src/utils/formatters.js` e `src/models/utils/modelUtils.js`**: lasciati nella struttura attuale (formattatori comuni di progetto vs builder dei model), segnati per eventuale revisione futura.
- **Derivazione camei in memoria (Opzione 1A — Film & Serie TV)**: `MovieDetail.jsx` e `TVSeriesDetail.jsx` non lanciano chiamate di rete duplicate per i camei (`loadMovieCameos` / `loadSeriesCameos`); derivano i camei in modo sincrono dal modello già caricato tramite `CameoViewModel.extractMovieCameos` / `extractSeriesCameos` → `CameoRepository` → `CameoBackend` → `cameoClassification.js` (`MAIN_CAST_CUTOFF = 8`, `MAX_SERIES_CAMEO_EPISODES = 2`, `DEFAULT_CAMEO_MIN_POPULARITY = 2`, `extractCameosFromMovieCast`, `extractCameosFromSeriesCast`), mantenendo `Movie` e `Series` leggeri e separati dall'euristica camei.
- **Loader di dettaglio isolati per entità (pattern a 5 stadi non centralizzato)**: `loadMovieDetails`, `loadSeriesDetails`, `loadSeasonDetails` e `loadEpisodeDetails` restano intenzionalmente metodi separati (niente wrapper generico che accoppi entità diverse), ma condividono parità rigorosa sui 5 stadi: dual-signature + `force`, guard numerico `isValidNumericParam`, tracking richiesta/token (`requested*` + `_latest*Request`), `BaseViewModel.runAsync`, isolamento errore per entità (`movieError`, `seriesError`, `requestedSeason.error`, `requestedEpisode.error`) filtrato per route nelle View.
- **React Compiler attivo a build-time (`babel-plugin-react-compiler`)**: configurato in `vite.config.js` tramite `@rolldown/plugin-babel` + `reactCompilerPreset()` di `@vitejs/plugin-react` v6. Tutti i componenti mantengono lo stile uniforme `export default function ComponentName(...)` senza `React.memo` manuali, isolando automaticamente i render (es. `loadMore` di un carosello in `Movies.jsx` / `TVSeries.jsx` → `0` re-render dei caroselli fratelli, delle loro card e dello slider Hero). I selettori ViewModel che leggono `this.state` durante il render vanno dichiarati in `static stateSelectors` (gestito da `useViewModel.js`). Documentato in `docs/react-compiler.md`.
- **Convenzione Bootstrap (Opzione A)**: `index.html` imposta globalmente `data-bs-theme="dark"` (con `--bs-body-bg: var(--app-background-color)` scoping su `:root, [data-bs-theme="dark"]` in `src/css/common/theme.css`). Nelle View si usano elementi HTML nativi con classi CSS di Bootstrap (`<nav className="navbar ...">`, `<div className="container-fluid ...">`, `<button type="button" className="btn ...">`, `.card` per pannelli UI standard, `.badge`, `.spinner-border`, `.alert`); `react-bootstrap` resta riservato esclusivamente ai componenti che richiedono comportamento JS accessibile (es. `Dropdown` con posizionamento Popper in `SearchBar.jsx`, `Modal`). Le card grafiche/poster/ticket custom (`MediaCard`, `PersonCard`, `TVEpisodeCard`, `TrendingMediaCard*`, `FriendCard`) restano su CSS custom + utility Bootstrap senza forzare `.card`.

## 5. Verification Gate (ambiente Windows / PowerShell)

In PowerShell usare `npm.cmd` (non `npm`) e `;` al posto di `&&`. Prima di chiudere ogni pagina verificare:
1. **Type/JSDoc check** (`npx.cmd --yes --package=typescript@5.9.3 -- tsc --allowJs --checkJs --strictNullChecks --noEmit` su `src/**/*.js` e `src/**/*.jsx`): `0` errori fuori dai 4 file Review esclusi (usare `typescript@5.9.3` per compatibilità con la sintassi JSDoc Closure `function(new:T, Object)`).
2. **Lint progetto**: `npm.cmd run lint` → `0` errori `import-x/no-cycle`, `0` warning (ammessi solo i 4 errori `catalogData.js` esclusi).
3. **Audit stretto sui file toccati**: `node "C:\Users\loren\.gemini\config\skills\cleancode\scripts\eslint-advanced-audit.mjs" --max-warnings=0 <files...>` → `0` errori, `0` warning.
4. **Build di produzione**: `npm.cmd run build` → verde.
5. **Suite completa test (inclusi test limite)**: `node scripts/run-tests.mjs` → `0` suite fallite.

## 6. Stato avanzamento revisione pagine

| Pagina | Stato | Documentazione | Note |
| :--- | :--- | :--- | :--- |
| `src/pages/Movies.jsx` | Completata | `docs/pages/movies.md` | Standard di riferimento per pagine catalogo; fetch monolingua per lingua attiva |
| `src/pages/TVSeries.jsx` | Completata | `docs/pages/tv-series.md` | Allineata 1:1 a `Movies.jsx`, categoria `kids` integrata, `upcoming` su coda `ApiService` |
| `src/pages/MovieCategory.jsx` | Completata | `docs/pages/movie-category.md` | Guard categoria (`Object.hasOwn`), `requestError` isolato in `loadPagination`, cambio lingua per-language preservando pagine, alert append |
| `src/pages/TVSeriesCategory.jsx` | Completata | `docs/pages/tv-series-category.md` | Allineata 1:1 a `MovieCategory.jsx`; guard categoria (`Object.hasOwn`), cambio lingua per-language preservando pagine, retry `force: true` |
| `src/pages/MovieDetail.jsx` | Completata | `docs/pages/movie-detail.md` | Standard pagine dettaglio; 1 GET lingua attiva, derivazione camei locale (1A), `movieError` isolato, guard route e isolamento offline per lingua |
| `src/pages/TVSeriesDetail.jsx` | Completata | `docs/pages/tv-series-detail.md` | Allineata 1:1 a `MovieDetail.jsx`; 1 GET per entità, camei locali (1A), `seriesError`/`season` isolati, guard route |
| `src/pages/TVSeriesEpisodeDetail.jsx` | Completata | `docs/pages/tv-series-episode-detail.md` | Allineata a `MovieDetail`/`TVSeriesDetail`; `requestedEpisode.error`, guard route, `CrewCredits`, 1 GET lingua attiva |
| `src/pages/PersonDetail.jsx` | Da revisionare | — | — |
| `src/pages/Search.jsx` | Completata | `docs/pages/search.md` | `sharedSearchVM` (stato paginazione conservato su back-nav stessa lingua, ricarica su cambio lingua), `titleKey`, eviction promise rifiutate in `_peopleSections`, retry `force: true`, `useScrollToTop`, nessuna `<section>` annidata, spinner `CastCarousel` |
| `src/pages/Authentication.jsx` | Da revisionare | — | — |
| `src/pages/Profile.jsx` | Completata | `docs/pages/profile.md` | `sharedUserVM` proprio / isolato visitatore, `loadProfile` + `loadedUid`/`loadedLanguage` (cambio lingua re-idrata solo media con 0 letture Firestore), `useDropdownMenu` in `domUtils.js`, `Riprova`, ARIA `tabpanel`, pulizia file/CSS morti |
| `src/pages/ProfileMediaCategory.jsx` | Completata | `docs/pages/profile-media-category.md` | Allineata a `MovieCategory`/`TVSeriesCategory` su `MediaCategoryLayout` (`type="mixed"`), guard `:collection` (`0` fetch), filtro iniziale `?type=` + filtro locale effimero |
| `src/pages/ProfileReviews.jsx` | Fuori scope / Da verificare | — | Verificare dipendenza da branch Recensioni |
| `src/pages/Friends.jsx` | Da revisionare | — | — |

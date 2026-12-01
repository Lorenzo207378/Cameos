# Documentazione Pagina `TVSeriesEpisodeDetail.jsx`

Documentazione tecnica della pagina [TVSeriesEpisodeDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesEpisodeDetail.jsx), responsabile della scheda di dettaglio di un singolo episodio di una serie TV (`/series/:id/season/:seasonNumber/episode/:episodeNumber`).

> **Nota di perimetro:** la barra preferenze utente ([MediaPreferencesBar.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaPreferencesBar.jsx)) è sviluppata su un branch separato ed è documentata qui solo come segnaposto strutturale.

---

## Parte 1 — Fetch dei Dati (Architettura, Repository, Backend e Parametri)

### 1.1 Architettura e interazione tra i layer

La pagina applica rigorosamente l'architettura **MVVM unidirezionale** (`View -> ViewModel -> Repository -> Backend -> ApiService / IndexedDB -> Models`), allineata a [MovieDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/MovieDetail.jsx) e [TVSeriesDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesDetail.jsx): `TVSeriesEpisodeDetail.jsx` non importa né interroga mai Repository, Backend, `ApiService` o `IndexedDBService`.

```mermaid
flowchart LR
    View["TVSeriesEpisodeDetail.jsx (View)"] --> SVM["SeriesViewModel\n(sharedSeriesVM)"]
    SVM --> SRepo["SeriesRepository\n(STORES.EPISODES, TTL 5m)"]
    SRepo <--> IDB[("IndexedDBService\nSTORES.EPISODES")]
    SRepo --> SBack["SeriesBackend\n(extends BaseBackend)"]
    SBack --> Class["cameoClassification.js\n(extractCameosFromGuestStars)"]
    SBack --> API["ApiService + ApiServiceHelpers\n(1 GET nella lingua attiva + append)"]
    API --> TMDB[("TMDB API v3\n/tv/{id}/season/{n}/episode/{e}")]
```

Al mount su `/series/:id/season/:seasonNumber/episode/:episodeNumber`, `TVSeriesEpisodeDetail.jsx` esegue un **unico flusso di rete** (`SeriesViewModel.loadEpisodeDetails`):

1. **Dettagli completi dell'episodio (`selectedEpisode`)**: invoca `loadEpisodeDetails({ seriesId: id, seasonNumber, episodeNumber, appendCredits: true, language: normalizedLang })`. Se la route è valida, `SeriesBackend.getEpisodeDetails` esegue **1 GET** verso `/tv/{id}/season/{n}/episode/{e}?append_to_response=credits,videos&include_video_language=<lang>,en,null` nella lingua attiva (`normalizedLang`) e costruisce un modello [Episode](file:///C:/GitHub_Repositories/Cameos/src/models/Episode.js).
2. **Cast, Crew, Camei e Trailer nello stesso payload**: il modello `Episode` espone in memoria senza ulteriori richieste HTTP:
   - `episode.cameos`: guest star evidenziate come cameo (`isCameoHighlight`), classificate da `extractCameosFromGuestStars` nel Backend;
   - `episode.cast`: cast regolare + guest star non cameo, deduplicati per `id`;
   - `episode.getDirectors()` / `episode.getWriters()`: regia e sceneggiatura estratte da `episode.crew` tramite `selectCrewByRole`;
   - `episode.trailers` / `episode.getTrailer(langKey)`: eventuali trailer o teaser YouTube/Vimeo nella lingua richiesta (con fallback inglese lato TMDB tramite `include_video_language`).

---

### 1.2 Layer ViewModel (`SeriesViewModel`, `BaseViewModel`)

- **Istanziazione e sottoscrizione**: `useSeriesViewModel({ language: normalizedLang })` sottoscrive il singleton di sessione `sharedSeriesVM` ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js#L54-L94)) tramite `useSyncExternalStore`. La pagina destruttura solo `requestedEpisode`, `isEpisodeLoading`, `loadEpisodeDetails` e `getEpisodeForRoute`.
- **Validazione parametri numerici di route (`isValidNumericParam`, `isValidEpisodeRoute`)** ([BaseViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/BaseViewModel.js#L10-L17), [SeriesViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/series/SeriesViewModel.js#L15-L30)):
  - `seriesId` deve essere un intero positivo (`> 0`).
  - `seasonNumber` e `episodeNumber` devono essere interi non negativi (`>= 0`, così da supportare gli *Specials* TMDB su stagione `0`).
  - Route malformate (es. `/series/888/season/abc/episode/1`) sono bloccate all'ingresso di `loadEpisodeDetails`, `isEpisodeLoading` e `getEpisodeForRoute`: restituiscono `null`/`false` con **0 chiamate al Repository** e impediscono il loop infinito di `<LoadingScreen />` dovuto al confronto `NaN !== NaN`.
- **Caricamento episodio (`SeriesViewModel.loadEpisodeDetails`)** ([SeriesViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/series/SeriesViewModel.js#L386-L458)):
  - Segue la stessa pipeline in 5 stadi di `loadSeriesDetails` e `loadSeasonDetails` rimanendo un'operazione isolata (vedi tabella comparativa passo-per-passo in [tv-series-detail.md §1.2](file:///C:/GitHub_Repositories/Cameos/docs/pages/tv-series-detail.md#L50-L64)).
  - Accetta sia l'oggetto opzioni `{ seriesId, id, seasonNumber, episodeNumber, appendCredits, language, force }` sia gli argomenti posizionali legacy.
  - Cattura l'errore della singola richiesta in un `try/catch` locale (`requestError`) e lo salva in `requestedEpisode.error` solo se `episode === null && this.state.requestedEpisode === request && requestError !== null`: richieste parallele che azzerano il generico `state.error` non sovrascrivono l'errore dell'episodio, eventuali errori obsoleti vengono scartati e un vero not-found (`null`) lascia `error: null`.
- **Isolamento loading e risoluzione per route**:
  - `isEpisodeLoading(id, seasonNumber, episodeNumber)` ([SeriesViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/series/SeriesViewModel.js#L473-L482)) isola lo stato di caricamento alla sola tripla `(seriesId, seasonNumber, episodeNumber)` corrente.
  - `getEpisodeForRoute(id, seasonNumber, episodeNumber)` ([SeriesViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/series/SeriesViewModel.js#L485-L493)) restituisce `selectedEpisode` solo se coincide con la tripla richiesta, evitando flash dell'episodio precedente durante le transizioni tra episodi.

---

### 1.3 Snodo Centrale: Layer Repository (`BaseRepository`, `SeriesRepository`)

`SeriesRepository.getEpisodeDetails` ([SeriesRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/series/SeriesRepository.js#L295-L316)) delega integralmente a [BaseRepository._executeEntityDetails](file:///C:/GitHub_Repositories/Cameos/src/repository/BaseRepository.js#L343-L382) su `cameos_pwa_db` v3 ([IndexedDBService.js](file:///C:/GitHub_Repositories/Cameos/src/storage/IndexedDBService.js)):

| Store | Chiave completa (`isComplete: true`) | Chiave sommario (`isComplete: false`) | Indice fallback offline | TTL / Dedup |
| :--- | :--- | :--- | :--- | :--- |
| `STORES.EPISODES` | `episode:<seriesId>:<seasonNumber>:<episodeNumber>:<lang>` (`:basic` se `appendCredits: false`) | `episode:<seriesId>:<seasonNumber>:<episodeNumber>:<lang>:summary` (scritta da `getSeasonDetails`) | `episodeKey` `[seriesId, seasonNumber, episodeNumber]` | 5 min + dedup in-flight |

- **Coabitazione non distruttiva con i sommari di stagione**: `getSeasonDetails` ([SeriesRepository.js](file:///C:/GitHub_Repositories/Cameos/src/repository/series/SeriesRepository.js)) salva gli episodi della stagione con suffisso `:summary` (`isComplete: false`) per ciascuna lingua, lasciando intatti i record completi (`isComplete: true`) comprensivi di `crew`, `cast`, `cameos` e `trailers`.
- **Network-First + Fallback offline isolato per lingua (`_getLocalEntity`)**: anche su retry (`force: true`), in assenza di rete legge da `STORES.EPISODES` filtrando strettamente `record.language === lang` (preferendo `isComplete: true` rispetto a `:summary` nella stessa lingua) e re-idratando `new Episode(record.data)` (`Cameo`, `Trailer`, `crew`). Non esiste alcun fallback cross-lingua: se offline manca la copia nella lingua attiva lancia un errore gestito dalla UI tramite `DetailNotFound` con pulsante `Riprova`. Per il flusso completo vedi [repository-and-cache.md](file:///C:/GitHub_Repositories/Cameos/docs/repository-and-cache.md).

---

### 1.4 Layer Backend, Classificazione Camei & Sorgente Remota

- **`SeriesBackend.getEpisodeDetails`** ([SeriesBackend.js](file:///C:/GitHub_Repositories/Cameos/src/backend/series/SeriesBackend.js)):
  - Chiama [ApiService.getEpisodeDetails](file:///C:/GitHub_Repositories/Cameos/src/service/ApiService.js) → `_fetchDetail` eseguendo **1 GET** `GET /tv/{id}/season/{n}/episode/{e}` nella lingua attiva con `append_to_response=credits,videos` (quando `appendCredits !== false`) e `include_video_language=<langKey>,en,null`.
  - `enrichWithImageUrls` risolve `stillUrl` per la lingua attiva e rimuove i campi `*_path` grezzi. Per i dettagli completi di `ApiService` vedi [service-and-tmdb-source.md](file:///C:/GitHub_Repositories/Cameos/docs/service-and-tmdb-source.md).
- **Classificazione camei episodio (`extractCameosFromGuestStars`)** ([cameoClassification.js](file:///C:/GitHub_Repositories/Cameos/src/backend/cameos/cameoClassification.js)):
  - Deduplica `guest_stars` tramite `dedupeCast`, li analizza con `analyzeCameoRole` (ruoli `Self`, `Cameo`, `Uncredited`, `Voice`) e applica la soglia unificata `minPopularity = DEFAULT_CAMEO_MIN_POPULARITY` (`2`).
  - Costruisce istanze `Cameo` ordinate per popolarità decrescente, assegnando `cameoBadge` (`Cameo (Se stesso)`, `Cameo`, `Special Guest Star`), e filtra `star.isCameoHighlight`.
- **Modello dominio `Episode`** ([Episode.js](file:///C:/GitHub_Repositories/Cameos/src/models/Episode.js)):
  - Normalizza testi (`getName`, `getOverview`), fotogramma ridimensionabile (`getStillUrl(langKey, 'w1280')`), durata localizzata (`getRuntime(langKey)`), cast deduplicato ed epurato dai camei tramite `excludeCameosFromCast(dedupeCast(...), this.cameos)` ([formatters.js](file:///C:/GitHub_Repositories/Cameos/src/utils/formatters.js)), `getDirectors()` / `getWriters()` ([Episode.js](file:///C:/GitHub_Repositories/Cameos/src/models/Episode.js)) via `selectCrewByRole`, e `getTrailer(langKey)`.

---

### 1.5 Giustificazione dei parametri impiegati

| Parametro | Layer / Chiamata | Valore in `TVSeriesEpisodeDetail.jsx` | Motivazione tecnica |
| :--- | :--- | :--- | :--- |
| `seriesId` (`id`) | `useParams()` → `loadEpisodeDetails` | `:id` dalla route | Identifica la serie padre su TMDB, partiziona `STORES.EPISODES` e definisce il fallback di `useGoBack(APP_ROUTES.seriesOf(id))`. |
| `seasonNumber` | `useParams()` → `loadEpisodeDetails` | `:seasonNumber` (accetta `0`) | Identifica la stagione (inclusi gli Specials `0`); validato come intero non negativo prima di qualunque fetch. |
| `episodeNumber` | `useParams()` → `loadEpisodeDetails` | `:episodeNumber` (accetta `0`) | Identifica l'episodio nella stagione; validato come intero non negativo insieme a `seriesId` e `seasonNumber`. |
| `appendCredits` | `loadEpisodeDetails` | `true` | Scarica `credits,videos` nella stessa **1 GET** nella lingua attiva e marca il record IndexedDB come `isComplete: true`. |
| `language` / `normalizedLang` | `useSeriesViewModel`, `loadEpisodeDetails` | `'it-IT'` o `'en-US'` | Chiave primaria di cache per lingua e lingua del fetch TMDB; al cambio lingua `useEffect` richiama `loadEpisodeDetails` (TTL hit locale immediato se la copia è fresca, altrimenti 1 GET nella nuova lingua). |
| `force` | `handleRetryEpisode` | `true` (solo su Retry) | Su errore di rete forza il bypass del TTL di 5 minuti se online, preservando il fallback IndexedDB se offline. |
| `size` | `episode.getStillUrl(langKey, getDetailBackdropSize(isMobile))` | `'w780'` (mobile) / `'w1280'` (desktop) | Richiede direttamente al modello la variante del fotogramma still adeguata al viewport per `DetailBackdrop`, riutilizzata identica da `MediaTrailerCard`. |
| `langKey` | Getter di `Episode` e componenti figli | `'it'` o `'en'` | Traduzione live e coerente di titolo, trama, durata, badge `"Stagione X • Episodio Y"`, voti e trailer. |
| `minPopularity` | `extractCameosFromGuestStars` (Backend) | `2` (default `DEFAULT_CAMEO_MIN_POPULARITY`) | Distingue le guest star di rilievo dalle comparse episodiche con la stessa soglia unificata usata su film, serie e pagina persona. |

---

## Parte 2 — Visualizzazione (Struttura, Componenti, Hooks e Props)

### 2.1 Struttura della pagina e gestione degli stati (Loading, Errore, Not-Found, Cambio lingua)

La route `/series/:id/season/:seasonNumber/episode/:episodeNumber` in [App.jsx](file:///C:/GitHub_Repositories/Cameos/src/App.jsx#L51) monta `<TVSeriesEpisodeDetail key={pathname} />`, che a sua volta monta `<TVSeriesEpisodeDetailContent key={`${id ?? ''}:${seasonNumber ?? ''}:${episodeNumber ?? ''}`} />` ([TVSeriesEpisodeDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesEpisodeDetail.jsx#L23-L34)) per azzerare in modo deterministico lo stato locale `revealedEpisodeKey` al cambio episodio.

```mermaid
flowchart TD
    Route["TVSeriesEpisodeDetail.jsx (/series/:id/season/:s/episode/:e)"]
    Route -->|"!loading && !episode && episodeError"| Err["DetailNotFound (role='alert' + Riprova + Indietro)"]
    Route -->|"!loading && !episode && !episodeError\n(incluse route malformate)"| NF["DetailNotFound ('Episodio non trovato' + Indietro)"]
    Route -->|"!isPageReady || !episode"| Loader["LoadingScreen"]
    Route -->|"isPageReady && episode"| Page["div.film-detail-page.episode-detail-page"]

    Page --> Bg["DetailBackdrop (still w780 mobile / w1280 desktop)"]
    Page --> Content["div.carousel-page-padding.carousel-page-padding-compact"]
    Content --> TopBar["Top Bar: Pulsante Indietro + MediaTrailerCard"]
    Content --> Heading["Hero: h1 episodeTitle"]
    Content --> Grid["section.row (col-lg-8 + col-lg-4)"]
    Grid --> Left["col-lg-8: MediaOverview (type='episode') + MediaPreferencesBar (fuori scope)"]
    Grid --> Right["col-lg-4: MediaDetail (type='episode')"]
    Content --> Cast["CastCarousel (episode.cast)"]
    Content --> Crew["CrewCredits (directors, writers)"]
    Content --> Cameos["CameoCarousel (episode.cameos)"]
```

#### Stati di visualizzazione
- **Loading iniziale**: mostra [LoadingScreen](file:///C:/GitHub_Repositories/Cameos/src/components/LoadingScreen.jsx) finché `episode` non corrisponde alla tripla di route, `!loading` è vero e `useMovieImagesReady(episodeId, backdropSrc)` ha decodificato lo still del backdrop (`1200 ms` timeout).
- **Rivelazione sticky al cambio lingua (`revealedEpisodeKey`)**: una volta rivelata la pagina per `routeKey`, cambiare lingua `IT <-> EN` mantiene montata la pagina senza mostrare `<LoadingScreen />` mentre `loadEpisodeDetails` risolve la copia nella nuova lingua tramite `SeriesRepository` (TTL hit locale o 1 GET remoto), aggiornando titolo, trama, badge stagione/episodio, scheda tecnica, durata e trailer.
- **Errore di rete vs Episodio non trovato**: con `!loading && !episode`, se `episodeError` è valorizzato renderizza [DetailNotFound](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaDetailLayout.jsx#L39-L86) con `role="alert"`, titolo `t('common.error')` e pulsante `Riprova` (`handleRetryEpisode` con `force: true`); altrimenti mostra `t('detail.episodeNotFound')` con solo il pulsante indietro.
- **Route malformate non numeriche**: grazie a `isValidEpisodeRoute`, URL come `/series/888/season/abc/episode/1` hanno immediatamente `loading === false`, `episode === null` ed `episodeError === null`, approdando subito allo stato `Episodio non trovato` con 0 chiamate di rete.

---

### 2.2 Utilizzo degli Hooks e motivazioni

| Hook | Codice / Dipendenze | Come funziona e perché viene usato |
| :--- | :--- | :--- |
| `useParams()` | `{ id, seasonNumber, episodeNumber }` | Estrae la tripla identificativa dell'episodio dalla URL e costruisce la `key` di `TVSeriesEpisodeDetailContent`. |
| `useTranslation()` | `{ t, langKey, normalizedLang }` | Fornisce dizionario, chiave corta (`'it'`/`'en'`) per i getter di `Episode` e tag esteso per `useSeriesViewModel` / `loadEpisodeDetails`. |
| `useDevice()` | `{ isMobile }` | Adatta il margine inferiore del wrapper di `MediaOverview` (`mb-1` mobile vs `mb-3` desktop). |
| `useSeriesViewModel({ language })` | Destrutturati `requestedEpisode`, `isEpisodeLoading`, `loadEpisodeDetails`, `getEpisodeForRoute` | Sottoscrive `sharedSeriesVM` in modo tearing-safe destrutturando solo slice e azioni usati dalla pagina. |
| `useState` | `revealedEpisodeKey` (`string \| null`) | Traccia se la route corrente è già stata rivelata, impedendo ritorni a `<LoadingScreen />` durante il cambio lingua live. |
| `useEffect` | Deps: `[id, seasonNumber, episodeNumber, normalizedLang, loadEpisodeDetails]` | Avvia il caricamento dell'episodio al mount, al cambio di uno dei tre parametri di route e al cambio lingua (delegando a `SeriesRepository` il lookup TTL per lingua). |
| `useCallback` (`handleRetryEpisode`) | Deps: `[id, seasonNumber, episodeNumber, normalizedLang, loadEpisodeDetails]` | Callback stabile passata a `DetailNotFound.onRetry` per forzare un nuovo tentativo con `force: true`. |
| `useMovieImagesReady(episodeId, backdropSrc)` | [imageUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/imageUtils.js) | Precarica e decodifica lo still backdrop (`w780`/`w1280`) prima della rivelazione iniziale (timeout 1200 ms). |
| `useScrollToTop(routeKey, isPageReady)` | [domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L71-L86) | Imposta `scrollRestoration = 'manual'` e riporta lo scroll a `(0, 0)` a pagina pronta. |
| `useGoBack(id ? APP_ROUTES.seriesOf(id) : APP_ROUTES.series)` | [domUtils.js](file:///C:/GitHub_Repositories/Cameos/src/utils/domUtils.js#L55-L60) | Torna indietro nella history interna o ripiega sulla scheda della serie madre (o su `/series`) in caso di accesso diretto. |

---

### 2.3 Componenti e Parametri (Props)

> Per la specifica completa di tutti i componenti condivisi (`DetailBackdrop`, `DetailNotFound`, `MediaTrailerCard`, `MediaOverview`, `MediaDetail`, `CastCarousel`, `CrewCredits`, `CameoCarousel`) vale [movie-detail.md §2.3](file:///C:/GitHub_Repositories/Cameos/docs/pages/movie-detail.md#L179-L235). Di seguito il riepilogo delle prop effettivamente passate in modalità episodio da [TVSeriesEpisodeDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeriesEpisodeDetail.jsx#L108-L180):

| Componente | File | Props passate in `TVSeriesEpisodeDetail.jsx` | Comportamento specifico episodio |
| :--- | :--- | :--- | :--- |
| `DetailBackdrop` | [MediaDetailLayout.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaDetailLayout.jsx) | `src={backdropSrc}` (`episode.getStillUrl(langKey, getDetailBackdropSize(isMobile))`) | Usa il fotogramma still dell'episodio (`w780` mobile / `w1280` desktop) come sfondo hero con sfumatura scura. |
| `DetailNotFound` | [MediaDetailLayout.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaDetailLayout.jsx) | `icon="bi-tv"`, `title`, `onBack={goBack}`, `onRetry={episodeError ? handleRetryEpisode : undefined}` | Distingue errore di rete (`role="alert"` + pulsante `Riprova`) da episodio assente o route malformata (`Episodio non trovato`). |
| `MediaTrailerCard` | [MediaTrailerCard.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaTrailerCard.jsx) | `media={episode}` | Mostra l'anteprima video dell'episodio se `episode.getTrailer(langKey)` è presente; altrimenti non renderizza nulla. |
| `MediaOverview` | [MediaOverview.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaOverview.jsx) | `media={episode}`, `type="episode"` | Mostra trama localizzata, pillola `Stagione X • Episodio Y` / `Season X • Episode Y` e le due pillole di valutazione (TMDb e Cameos via `MediaRatingPill`). |
| `MediaDetail` | [MediaDetail.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaDetail.jsx) | `media={episode}`, `type="episode"` | Scheda tecnica con miniatura still (`getStillUrl`), numero stagione, numero episodio, data di messa in onda e durata localizzata. |
| `CastCarousel` | [CastCarousel.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/CastCarousel.jsx) | `cast={cast}`, `title={t('cast.titleSimple')}` | Carosello orizzontale del cast regolare e guest star non cameo; si nasconde se vuoto. |
| `CrewCredits` | [CrewCredits.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/CrewCredits.jsx) | `directors={directors}`, `writers={writers}`, `className="mb-4 mb-md-5"` | Renderizza i chip cliccabili di regia e sceneggiatura estratti da `episode.getDirectors()` / `episode.getWriters()`; si nasconde se entrambi vuoti. |
| `CameoCarousel` | [CameoCarousel.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/cameo/CameoCarousel.jsx) | `cameos={cameos}`, `title={t('cameos.title')}` | Mostra i camei e le special guest star classificate da `extractCameosFromGuestStars`; si nasconde se vuoto. |
| `MediaPreferencesBar` *(fuori scope)* | [MediaPreferencesBar.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaPreferencesBar.jsx) | `target={episode}` | Segnaposto preferenze utente (branch separato, fuori perimetro di questa revisione). |

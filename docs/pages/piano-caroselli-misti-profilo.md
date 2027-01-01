# Piano di intervento per i caroselli misti del profilo

**Proposta.** Usare un unico `ProfileMediaViewModel` per il carosello del profilo e la griglia completa della stessa collezione. L'implementazione resta da eseguire.

## 1. Comportamento atteso

Watchlist, Preferiti e Watched mantengono le tre schede attuali. Il filtro offre **Tutti, Film, Serie TV, Stagioni ed Episodi** su desktop e mobile, anche nei profili visitati.

| Azione | Risultato atteso |
| --- | --- |
| Apertura del profilo | Watchlist con Tutti selezionato. Le card seguono l'ordine dei riferimenti salvati. |
| Cambio filtro | Il carosello e i tre contatori riflettono il filtro. Ogni contatore considera tutti i riferimenti validi e distinti della propria lista. |
| Cambio scheda | Il filtro resta attivo. Si carica solo la collezione selezionata. |
| Apertura della griglia | La griglia eredita il filtro. Il link omette `?type=` per Tutti. |
| Cambio filtro nella griglia | Titolo, pulsante Indietro e filtro restano disponibili durante il caricamento. La scelta resta locale alla griglia. Al nuovo ingresso nel profilo torna Tutti. |
| Apertura di una card | Film e serie aprono il proprio dettaglio. Le stagioni dalla 1 in poi e gli episodi conservano i numeri nella route. |

**Regola centrale.** Normalizzare, deduplicare e filtrare l'intera collezione prima di dividerla in pagine da 20. Risolvere solo i riferimenti della pagina richiesta. Se il primo film occupa la posizione 21, il filtro Film lo mostra subito.

**Limite della stagione 0.** Conservare `season:1418:0` nel modello e nella card. Il link della stagione apre la serie con la stagione 1 predefinita. Il link di `episode:1418:0:1` conserva invece `/season/0/episode/1`. Mantenere questo comportamento per il presente intervento. Il supporto completo agli speciali richiede di allineare [seriesOf](../../src/utils/appRoutes.js), [parseSeasonParam](../../src/pages/TVSeriesDetail.jsx) e i selettori [desktop](../../src/components/tv/TVSeasonSelection.jsx) e [mobile](../../src/components/tv/SeasonSelectionDropDown.jsx).

## 2. Perimetro

Mantenere la variante MVVM già adottata in Cameos, con classi JavaScript, JSDoc, Repository iniettati e `useSyncExternalStore`. `UserViewModel` continua a gestire utente, preferenze e riferimenti. Il nuovo `ProfileMediaViewModel` gestisce le card e la loro paginazione.

Per l'implementazione si propone una deroga all'esclusione `Profile*.jsx` di [AGENTS.md](../../AGENTS.md), limitata a `Profile.jsx` e `ProfileMediaCategory.jsx`. Restano esclusi autenticazione, amici, recensioni e scrittura delle preferenze.

Nessuna migrazione Firestore. Restano invariati modelli, Repository, Backend, ApiService, IndexedDB, TTL di 5 minuti e isolamento per lingua. Conservare le modifiche locali preesistenti.

## 3. Sequenza di implementazione

### 3.1 Creare `src/viewmodel/profile/ProfileMediaViewModel.js`

1. Estendere `MediaCatalogViewModel`. Iniettare `movies` e `series` come in [SearchViewModel.js](../../src/viewmodel/search/SearchViewModel.js).
2. Esporre `categoryMedia`, `categoryPagination` e una sola azione di caricamento `loadMediaFromRefs(categoryKey, targets, { page, append, language, force })`. L'azione riceve i riferimenti preparati come descritto sotto.
3. Trasferire da [MediaCatalogViewModel.js](../../src/viewmodel/base/MediaCatalogViewModel.js) i metodi `_loadMediaRefsPage` e `_resolveMediaRef`, la mappa `_loadedRefKeys`, la costante `MEDIA_REFS_PAGE_SIZE` e i relativi import. Il profilo diventa l'unico consumatore. Mantenere nella base `loadPagination` e lasciare invariata la logica condivisa in [pagination.js](../../src/viewmodel/base/pagination.js).
4. Spostare `_loadMovieSummary` e `_loadSeriesMediaSummary` dai rispettivi ViewModel. Selezionare il metodo per singolo riferimento in `_loadMediaSummary`. Rimuovere i parametri interni `loadItem` e `listMapProp` dove ora sono costanti. Passare `listMapProp: 'categoryMedia'` a `loadPagination`.

#### Preparazione dei riferimenti

Usare una sola funzione pura nel modulo del nuovo ViewModel per preparare ciascuna collezione. Nelle View mantenere stabile il risultato con `useMemo` finché lista e filtro restano invariati. In questo modo gli aggiornamenti di caricamento non riattivano l'effetto che carica le card. Usare la stessa funzione sui riferimenti aggiornati da `Riprova`.

1. Normalizzare ogni voce con `normalizeMediaReference`. Scartare singolarmente le voci invalide.
2. Usare un `Set` di `targetKey` per conservare la prima occorrenza in ordine di salvataggio. Limitare la deduplicazione alla singola collezione. `movie:42` e `tv:42` restano distinti.
3. Conservare il numero di riferimenti validi unici prima del filtro. Applicare `filterByMediaType` e restituire `{ totalValid, targets }`. Derivare i contatori delle schede da `targets.length`. Risolvere i dettagli solo per la scheda attiva.
4. In `_loadMediaRefsPage` usare gli stessi `targets` per la firma ordinata in `_loadedRefKeys`, il calcolo di `total_pages` e lo `slice` da 20. La deduplicazione di `mergePage` avviene dopo le richieste e da sola lascerebbe pagine incomplete.

#### Risoluzione delle card

| Tipo | Metodo del Repository | Opzione per la card |
| --- | --- | --- |
| `movie` | `getMovieDetails` | `appendCredits: false` |
| `tv` | `getSeriesDetails` | `appendAggregateCredits: false` |
| `season` | `getSeasonDetails` | `appendAggregateCredits: false` |
| `episode` | `getEpisodeDetails` | `appendCredits: false` |

Per stagioni ed episodi, avviare insieme la richiesta dell'elemento e quella leggera della serie padre. Eliminare l'attuale `await` anticipato. Usare nome e poster della serie solo per i campi mancanti, senza mutare la cache. Se fallisce la sola serie padre, mantenere la card disponibile.

### 3.2 Collegare React

In [useViewModel.js](../../src/viewmodel/useViewModel.js) aggiungere `useProfileMediaViewModel({ language, repositories, shared })`. Usare il registro `sharedViewModels` con chiave `profileMedia` per condividere i risultati tra profilo proprio e griglia. Usare istanze locali per visite ad altri utenti e test con Repository iniettati.

Separare le pagine con `profile:${targetUid}:${collection}:${filter}`. La paginazione conserva già la lingua. Mantenere azioni stabili e destrutturare solo i dati consumati. Registrare in `static stateSelectors` eventuali selettori sincroni che leggono lo stato durante il render.

### 3.3 Semplificare le due View

| File | Modifica |
| --- | --- |
| [Profile.jsx](../../src/pages/Profile.jsx) | Mantenere `useUserViewModel`. Sostituire gli hook Film e Serie con il nuovo hook. Abilitare `showAll`, inizializzare `all` e riusare i riferimenti preparati per contatori e carosello. |
| [ProfileMediaCategory.jsx](../../src/pages/ProfileMediaCategory.jsx) | Usare lo stesso hook, la stessa preparazione dei riferimenti, la stessa chiave e `showAll`. Accettare i quattro tipi e `all`. Usare `all` anche per parametro assente o sconosciuto. Conservare il controllo su `:collection` prima dei caricamenti. |

Rimuovere i rami `isMovieFilter`, le due mappe di risultati e la doppia paginazione dalle View. Conservare `type="mixed"`, le due righe del carosello, i badge tipo e `showRating={false}`. Riutilizzare `ProfileMediaFilter`, `ProfileMediaGrid`, `MediaCard`, traduzioni e `APP_ROUTES.profileCollectionOf` esistenti.

**Stati vuoti.** In `activeEmptyLabel` e `emptyMessage` usare `profile.noFilteredMedia` solo se `mediaTypeFilter !== 'all' && totalValid > 0 && targets.length === 0`. Se la lista è vuota o contiene solo riferimenti invalidi, mostrare il messaggio della collezione. Un riferimento valido con errore di rete conserva la propria card.

**Caricamento locale della griglia.** Riservare `LoadingScreen` all'attesa iniziale di autenticazione e profilo. Appena il profilo è disponibile, mantenere montato [MediaCategoryLayout.jsx](../../src/components/media/MediaCategoryLayout.jsx). Aggiungere una prop facoltativa `loading` con valore predefinito `false`, JSDoc e PropTypes. Lasciare invariati i chiamanti Film e Serie TV.

Con riferimenti da caricare e nessun risultato utilizzabile, mostrare nella griglia un indicatore con `role="status"` e `t('common.loading')`. Coprire anche il primo render senza paginazione. Mantenere il filtro utilizzabile e il focus sul controllo. Evitare messaggi di lista vuota, card del filtro precedente e pulsanti di paginazione durante questa attesa. In caso di errore mostrare `Riprova`. Durante `isLoadingMore` mantenere visibili le card già caricate.

### 3.4 Gestire caricamento, lingua ed errori

- **Ingresso.** Avviare il caricamento solo con utente autenticato, UID corrispondente e collezione valida. Conservare il caricamento del profilo tramite `loadUser`.
- **Cambio filtro o scheda.** Riutilizzare le pagine della stessa chiave se lingua e riferimenti coincidono. Aggiunte, rimozioni o riordini ricompongono pagina 1 senza forzare la rete.
- **Cambio lingua.** Ricaricare pagina 1 della selezione attiva. Evitare risultati misti e bloccare l'aggiunta di pagine nella lingua precedente. Il salvataggio della lingua resta separato dal caricamento delle card.
- **Errori.** Conservare `resolutionError` sul singolo elemento. Distinguere lista vuota, filtro senza risultati ed errore generale. Mantenere `Riprova` con `force: true` e riferimenti aggiornati.
- **Offline.** Per il profilo proprio usare la cache solo nella lingua attiva. I profili visitati restano disponibili solo online. Al successivo caricamento online ritentare le card fallite.
- **Uscita e richieste concorrenti.** Lasciare a `useSyncExternalStore` la disiscrizione. Verificare che i token esistenti impediscano alle risposte tardive di sostituire i risultati correnti, anche in StrictMode.

### 3.5 Rimuovere i vecchi ingressi

Dopo la conversione delle due View, rimuovere `loadMoviesFromRefs` da `MovieViewModel.js` e `loadSeriesMediaFromRefs` da `SeriesViewModel.js`. Ripulire solo gli import diventati inutili. Controllare che in `src/` non restino chiamanti. Lasciare invariati i caricamenti di catalogo e dettaglio.

## 4. Checkpoint prima dei test

Al termine delle modifiche al codice, mostrare il riepilogo all'utente e attendere conferma o correzioni. Come previsto da [AGENTS.md](../../AGENTS.md), questo passaggio precede la scrittura, l'aggiornamento e l'esecuzione dei test.

## 5. Verifica e criteri di accettazione

Aggiornare le suite esistenti dopo il checkpoint.

| Suite in `scripts/` | Cosa verificare |
| --- | --- |
| `test-viewmodel.mjs` | Nuova azione, instradamento dei quattro tipi, ordine originale anche con risposte fuori ordine. Verificare che i ViewModel di catalogo e ricerca non istanzino più `_loadedRefKeys`. |
| `test-repository.mjs` | Opzioni leggere, riuso della cache, serie padre assente, errore parziale e isolamento delle lingue. |
| `test-profile-pages-edge-cases.mjs` | Liste da 0, 20, 21 e 25 elementi, ID uguali tra tipi diversi, filtri, duplicati, riferimenti invalidi, cambio UID, richieste tardive e recupero online. Verificare lo zero nel modello della stagione e nella route dell'episodio speciale. |
| `test-carousel-loading.mjs` | Cinque opzioni, conteggi, badge, link, griglia, filtri locali, italiano e inglese, tastiera, desktop, mobile e profilo visitato. Selezionare le opzioni per nome per evitare dipendenze dalla posizione. |

Usare la watchlist già presente nel test del browser. Deve mostrare **8 card con Tutti, 3 film, 2 serie, 1 stagione e 2 episodi**. L'ordine iniziale deve essere episodio, film, serie, stagione, film, film, serie, episodio.

Verificare i casi limite con dati controllati.

| Caso | Risultato atteso |
| --- | --- |
| 20 film distinti e un duplicato nelle prime 20 posizioni | 20 card in una pagina, contatore 20, una risoluzione per film e `hasMore: false`. |
| 21 film distinti e un duplicato a cavallo della pagina | 20 card iniziali e una aggiuntiva. Nessun doppione. Aggiungere un duplicato in coda lascia invariata la firma. |
| Primo film in posizione 21 | Il filtro Film lo mostra a pagina 1 senza risolvere i primi 20 elementi degli altri tipi. |
| Tutti con soli riferimenti invalidi | Contatore zero, nessuna richiesta media e messaggio della collezione sia nel profilo sia nella griglia. |
| Lista di sole serie con filtro Film | Contatore zero e `profile.noFilteredMedia`. Tornare a Tutti ripristina le serie. |
| Filtro senza cache con risposta ritardata | Header e filtro restano montati. Nessun messaggio vuoto transitorio. Cambiando di nuovo filtro prevale l'ultima scelta. |
| Stagione 0 ed episodio speciale | La card stagione conserva lo zero e il link punta alla serie. La card episodio apre `/season/0/episode/1` per l'episodio 1. |

Verificare che le griglie di `MovieCategory` e `TVSeriesCategory` mantengano caricamento, stati vuoti e paginazione con la nuova prop omessa.

Controllare anche il costo di rete.

- Collezione non valida o sessione ospite. Nessuna richiesta del profilo o dei media da parte della pagina.
- Dal profilo proprio alla griglia già caricata, con stessi riferimenti, filtro, lingua e nessun errore. Nessuna nuova chiamata per utente o dettagli.
- Cambio lingua. Nessun nuovo `loadUser` per risolvere i media. Verificare titoli e immagini con dati localizzati diversi.
- Cache fredda e calda. Distinguere le chiamate ai Repository dalle GET remote. A parità di riferimenti evitare richieste aggiuntive per comporre la lista mista. Il limite di 20 riguarda le card, poiché stagioni ed episodi possono richiedere anche la serie padre.

Completare i cinque controlli di [AGENTS.md](../../AGENTS.md), sezione 5. Eseguire il controllo JSDoc con TypeScript 5.9.3, `npm.cmd run lint`, audit ESLint stretto sui file toccati, `npm.cmd run build` e `node scripts/run-tests.mjs`. Richiedere zero cicli, build riuscita e zero suite fallite. Applicare solo le esclusioni documentate.

## 6. Chiusura

Aggiornare [profile.md](profile.md), [profile-media-category.md](profile-media-category.md), [pagination.md](pagination.md) e le note pertinenti in [AGENTS.md](../../AGENTS.md). Correggere i riferimenti superati a `useProfileLoader` e `loadProfile`. Documentare il caricamento della sola selezione attiva e i limiti offline.

Tenere fuori da questo intervento gli snapshot bilingui, nuovi TTL e il raggruppamento degli episodi per stagione. Valutare ulteriori ottimizzazioni solo dopo aver misurato i caricamenti reali.

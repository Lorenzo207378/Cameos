# Revisione dei caroselli misti del profilo

## Verifica delle correzioni del 1° gennaio 2027

**I rilievi 1–5 sono stati recepiti.** Manterrei l'architettura attuale. Correggerei un caso limite nel profilo personale prima della verifica funzionale. La prima revisione è conservata più sotto per confronto.

| # | Esito della lettura del codice |
| --- | --- |
| 1 | [ProfileMediaViewModel.js, righe 124–132](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js#L124) conserva l'aggiunta in corso a parità di chiave, riferimenti e lingua. Il refresh esplicito mantiene la precedenza. |
| 2 | [Profile.jsx, righe 128–136](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx#L128) e [ProfileMediaCategory.jsx, righe 109–117](file:///C:/GitHub_Repositories/Cameos/src/pages/ProfileMediaCategory.jsx#L109) separano i tentativi per profilo e media. Le View non risolvono più le card dalla risposta grezza di `loadUser`. |
| 3 | Firma e ricerca di `resolutionError` restano fuori da `append`. [mergePage](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L47) continua a scorrere le card già caricate per unirle alla nuova pagina. |
| 4 | Il cambio filtro riutilizza le liste normalizzate. Le dipendenze sono [l'intero profilo](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx#L104) e [l'utente con la collezione attiva](file:///C:/GitHub_Repositories/Cameos/src/pages/ProfileMediaCategory.jsx#L68). Una nuova istanza utente può ancora far ripetere il lavoro. |
| 5 | Le pagine hanno eliminato i controlli ridondanti individuati. Il filtro offre sempre le cinque opzioni e non richiede più `showAll`. La prop `counts` mantiene esplicito il contratto delle schede. |
| 6 | Verifica funzionale ancora aperta. Restano 21 chiamate ai metodi rimossi in tre suite. Il test del browser attende ancora Film e quattro opzioni. |

### Caso da correggere nel profilo personale

**File** · [Profile.jsx, righe 93–121](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx#L93) e [stato di caricamento, righe 150–158](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx#L150).

**Scenario** · La sessione conserva una watchlist popolata. Il documento utente non esiste più e [loadUser](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/user/UserViewModel.js#L122) conclude con `loadedUid === targetUid` e `currentUser === null`. È un risultato ammesso da [getUserById](file:///C:/GitHub_Repositories/Cameos/src/backend/user/UserBackend.js#L34).

**Effetto** · `profileData` recupera gli elementi di `userProfile`. L'effetto si ferma perché manca `activeUser`. Con riferimenti disponibili e paginazione assente, `isCollectionLoading` resta vero. È un rischio già presente nella prima versione, rilevato per lettura del codice.

**Correzione minima** · Derivare le tre liste da `activeUser`, come nella griglia. Riservare il profilo provvisorio all'intestazione. Quando il caricamento termina senza utente, mostrare uno stato conclusivo coerente anche se la sessione conserva dati precedenti.

### Limiti e controlli da mantenere

- **Errori delle card.** [La risoluzione di ogni elemento](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js#L99) converte il fallimento in una card con avviso. Anche se falliscono tutte, la paginazione può concludersi senza errore. In questo caso manca un pulsante di recupero immediato. Il successivo caricamento ordinario online ritenta la risoluzione. Valutare un'azione dedicata solo se serve il recupero immediato.
- **Costo.** Le due scansioni eliminate riducono il lavoro per pagina. Il costo di unione cresce ancora con le card visibili. Manterrei la paginazione comune e i due passaggi distinti di normalizzazione e filtro.
- **Ciclo di vita.** Il montaggio sottoscrive gli store. Il cambio filtro aggiorna i riferimenti selezionati. Lo smontaggio rimuove le sottoscrizioni. Restano da verificare in StrictMode i cambi rapidi di filtro e lingua e il rientro durante la terza pagina.

| Intervento residuo | Priorità | Criterio di verifica |
| --- | --- | --- |
| Usare la stessa sorgente per dati e caricamento | Media | Con profilo assente e lista precedente popolata, niente attesa indefinita o card obsolete. |
| Riallineare le suite dopo il checkpoint | Alta prima della consegna | Verificare anche la conservazione delle 40 card durante il caricamento della terza pagina e i due retry separati. |
| Recupero immediato se tutte le card falliscono | Facoltativa | Le card valide restano disponibili e il recupero dei media non rilegge l'utente. |

**Verifiche statiche.** ESLint e audit stretto superati su 12 file. TypeScript 5.9.3 non segnala errori in `src/`. Il comando di progetto termina con 16 errori in `node_modules/punycode/punycode.js`. Nessun test eseguito o modificato. Build non eseguita. Il nuovo ViewModel è ancora da aggiungere a Git.

---

## Prima revisione del 31 dicembre 2026

Le sezioni successive si riferiscono alla versione precedente alle correzioni 1–5.

**Manterrei il nuovo ViewModel.** La separazione delle responsabilità è riuscita. Prima di chiudere l'intervento correggerei due rischi di concorrenza e ridurrei il lavoro ripetuto nelle due pagine.

- Un unico caricamento gestisce i quattro tipi. Film, Serie TV e Ricerca non ereditano più lo stato delle liste del profilo.
- La deduplicazione per `targetKey` precede la paginazione. Conserva l'ordine e distingue film e serie con lo stesso ID.
- Il caricamento parallelo della serie padre e la gestione degli errori per card sono appropriati.
- Il caricamento locale della griglia mantiene disponibili il titolo e il filtro.

Il bilancio di **−7 righe** è corretto. Le due View insieme perdono 10 righe. Buona parte delle 174 righe rimosse dai tre ViewModel esistenti confluisce nelle 146 righe del nuovo modulo. Il vantaggio principale è sapere dove intervenire.

| # | Area | Priorità | Rilievo |
| --- | --- | --- | --- |
| 1 | Paginazione | Alta | Il rientro su un filtro può annullare una pagina in caricamento. |
| 2 | React | Alta | «Riprova» può avviare due caricamenti e usare un profilo superato. |
| 3 | ViewModel | Media | Ogni aggiunta di pagina ricalcola una firma che poi ignora. |
| 4 | Preparazione | Media | Ogni cambio filtro normalizza nuovamente tutti i riferimenti. |
| 5 | View | Bassa | Alcune variabili e condizioni esprimono informazioni già disponibili. |
| 6 | Verifica | Alta prima della consegna | Tre suite chiamano metodi rimossi. Una quarta presuppone il filtro precedente. |

Valutazione statica sul codice di lavoro rispetto a `90e2f80`. I casi 1 e 2 derivano da logiche già presenti prima del refactor. Sono percorsi individuati nel codice, ancora da riprodurre nel browser.

## Flusso dei dati

```mermaid
flowchart LR
  V[Profilo e griglia] --> U[UserViewModel]
  U --> R[UserRepository]
  R --> F[Firestore]
  R --> I[IndexedDB]
  U --> P[prepareMediaRefs]
  P --> M[ProfileMediaViewModel]
  M --> A[MovieRepository]
  M --> B[SeriesRepository]
  A --> I
  B --> I
  A --> C[Backend e ApiService]
  B --> C
  C --> T[TMDB]
  M --> G[Carosello e griglia]
```

1. Le View ottengono il profilo tramite `loadUser`. Il profilo proprio ha una copia locale. Il profilo visitato richiede la rete.
2. Le View applicano `prepareMediaRefs` ai riferimenti. I contatori comprendono l'intera lista filtrata. Solo la pagina attiva richiede i dettagli.
3. I Repository riutilizzano la cache per lingua e le richieste già in corso. Per 20 card sono possibili fino a 40 richieste di dettaglio prima di cache e deduplicazione, escluse le ripetizioni per errori.

## Dati e paginazione

### 1. Rientrare su un filtro può cancellare i progressi

**File** · [ProfileMediaViewModel.js, righe 121–144](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js#L121) e [pagination.js, righe 93–145](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/pagination.js#L93).

**Situazione attuale** · Con 40 card visibili parte pagina 3. L'utente passa da Tutti a Film e torna a Tutti prima della risposta. L'effetto richiede pagina 1. La paginazione non riutilizza lo stato con `loadingMore: true`, incrementa il token e ignora pagina 3.

**Effetto** · La lista può tornare da 40 card a 20. Si ripete il lavoro della prima pagina.

**Correzione minima** · In `loadMediaFromRefs`, riutilizzare i risultati correnti durante un'aggiunta se chiave, firma e lingua coincidono. Lasciare terminare l'aggiunta. Conservare il refresh esplicito, il cambio di lingua e quello dei riferimenti. Evitare modifiche globali a `pagination.js` senza verificare anche catalogo e ricerca.

### 2. «Riprova» ha due percorsi di caricamento

**File** · [Profile.jsx, righe 96–113](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx#L96) e [ProfileMediaCategory.jsx, righe 77–110](file:///C:/GitHub_Repositories/Cameos/src/pages/ProfileMediaCategory.jsx#L77).

**Situazione attuale** · `handleRetry` attende `loadUser`, prepara i riferimenti e forza i dettagli. Se cambia `currentUser`, anche l'effetto ricarica i dettagli. Inoltre [runAsync](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/base/BaseViewModel.js#L160) restituisce al chiamante anche un risultato scartato dallo stato. [loadUser](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/user/UserViewModel.js#L114) protegge separatamente lo stato dagli snapshot più vecchi.

**Effetto** · Il gestore può caricare card da riferimenti superati. Due chiamate al ViewModel non implicano necessariamente due GET, grazie alla deduplicazione dei Repository.

**Correzione minima** · Separare il recupero del profilo da quello delle card. Per un errore utente ritentare `loadUser` e lasciare all'effetto il caricamento dallo stato accettato. Per un errore dei media forzare solo la pagina con i riferimenti correnti. Verificare anche il caso in cui il profilo accettato resti identico. Il pulsante della colonna recensioni non deve forzare i dettagli dei media.

### 3. Firma e ricerca degli errori sono inutili durante l'aggiunta

**File** · [ProfileMediaViewModel.js, righe 121–130](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js#L121).

**Situazione attuale** · `map().join('|')` scorre tutti i riferimenti. `some()` scorre le card caricate fino al primo errore. Con `append: true` i risultati di entrambe le operazioni vengono ignorati.

**Effetto** · Con 1.000 riferimenti e 50 pagine, i 49 caricamenti successivi elaborano 49.000 chiavi per la sola firma. Il calcolo descrive il numero di operazioni. I tempi effettivi restano da misurare.

**Correzione minima** · Calcolare e aggiornare la firma solo dentro `if (!params.append)`. Cercare gli errori solo se la firma coincide e la rete è disponibile. Mantenere separati `forceRemote` e `shouldRefresh`. Ricomporre la pagina dopo un riordino deve poter riutilizzare IndexedDB.

### 4. Il filtro ripete la normalizzazione

**File** · [Profile.jsx, righe 88–94](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx#L88), [ProfileMediaCategory.jsx, righe 65–70](file:///C:/GitHub_Repositories/Cameos/src/pages/ProfileMediaCategory.jsx#L65) e [prepareMediaRefs](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/profile/ProfileMediaViewModel.js#L25).

**Situazione attuale** · Il filtro invalida il `useMemo` che normalizza e deduplica i riferimenti. Nel profilo coinvolge tutte e tre le liste, anche se cambia solo il tipo selezionato.

**Effetto** · Il costo resta lineare nel numero di riferimenti. A ogni filtro si ricreano oggetti e insiemi. Le schede inattive non generano richieste di dettaglio.

**Correzione minima** · Separare la preparazione dei riferimenti unici dal filtro. Memorizzare la prima sulle liste sorgenti e riusare `filterByMediaType` al cambio filtro. Mantenere stabile l'array usato dall'effetto. Evitare una nuova cache permanente o cinque copie per lista. Su liste brevi questa ottimizzazione è facoltativa.

## React e interfaccia

### 5. Pulizia mirata delle condizioni

**File** · [Profile.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Profile.jsx#L127), [ProfileMediaCategory.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/ProfileMediaCategory.jsx#L82) e [MediaCategoryLayout.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCategoryLayout.jsx#L59).

**Situazione attuale** · Alcuni passaggi aggiungono nomi e condizioni senza introdurre nuove informazioni.

**Effetto** · Il costo principale è la lettura del codice. Le due pagine ripetono regole che possono divergere nel tempo.

**Correzioni minime**

| Punto | Semplificazione |
| --- | --- |
| `Profile.jsx` 127–131 e 285–287 | Eliminare `collectionCounts`. Passare direttamente `preparedCollections.watchlist.targets.length` e gli altri due valori ai tab. |
| `ProfileMediaCategory.jsx` 128–129 | `profileData` è letto solo con `isVisitor` vero. Usare `if (isVisitor && !currentUser && !vmError)`. Il fallback su `userProfile` qui è irraggiungibile. |
| `ProfileMediaCategory.jsx` 99–102 | `hasMore` presuppone già una paginazione con utente attivo e chiave valida. Bastano `if (!hasMore \|\| isLoadingMore) return` e il ritorno diretto della Promise. |
| Entrambe le View, chiamate a `prepareMediaRefs` | Rimuovere i fallback `\|\| EMPTY_LIST` sugli argomenti opzionali. La funzione gestisce già input assente o non array. Mantenere una lista stabile come fallback delle card renderizzate. |
| Entrambe le View, messaggio vuoto | Con `all`, `targets.length` coincide con `totalValid`. Basta `totalValid > 0 && targets.length === 0`. La condizione esplicita sul filtro è ridondante. |
| `MediaCategoryLayout.jsx` 59 | Con la prop booleana predefinita, `loading && items.length === 0` restituisce già un booleano. |

Una volta ridotti i due gestori di retry, rivalutare la duplicazione della logica di caricamento. Eviterei un altro hook finché la parte comune resta limitata a poche condizioni.

### Ciclo di vita

- **Montaggio.** Gli hook sottoscrivono gli store tramite `useSyncExternalStore`. Il profilo proprio condivide le istanze con la griglia. Il visitatore usa istanze locali.
- **Aggiornamento.** Cambi di UID, lista, filtro e lingua selezionano la pagina da risolvere. `isWrongLanguage` impedisce di mostrare card nella lingua precedente durante la transizione.
- **Smontaggio.** React rimuove le sottoscrizioni. I caricamenti avviati possono terminare sul ViewModel condiviso. I token proteggono solo le operazioni già avviate.
- **StrictMode.** Il doppio avvio degli effetti può ripetere il lavoro del ViewModel. La deduplicazione di rete opera a un livello diverso. Verificare le chiamate separatamente.

### Controlli da mantenere

- Conservare il controllo della route, l'UID attivo, `loadedUid`, `isWrongLanguage` e la distinzione tra caricamento iniziale e aggiunta di pagina.
- Conservare `isSameMediaTarget` e l'isolamento di `resolutionError`. La validità del riferimento in ingresso non garantisce la correttezza della risposta.
- Conservare `seasonNumber ?? undefined` ed `episodeNumber ?? undefined` con i tipi attuali. Il contratto dei Repository esclude `null` e lo zero è valido.
- Conservare il controllo sul fallimento della serie padre. Una risposta parziale può ancora produrre una card utile.

## Verifica

### 6. Le suite usano ancora il contratto precedente

**File** · [test-viewmodel.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-viewmodel.mjs#L186), [test-repository.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-repository.mjs#L473), [test-profile-pages-edge-cases.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-profile-pages-edge-cases.mjs#L208) e [test-carousel-loading.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-carousel-loading.mjs#L3160).

**Situazione attuale** · Le prime tre suite contengono 21 chiamate a metodi rimossi. La quarta attende Film, tre card e quattro opzioni.

**Effetto** · Le aspettative sono incompatibili con il nuovo contratto. Nessuna suite è stata eseguita durante la revisione.

**Correzione minima** · Dopo il checkpoint previsto da `AGENTS.md`, migrare le chiamate al nuovo ViewModel. Verificare le otto card miste, i cinque filtri, l'aggiunta interrotta da un cambio filtro e un retry superato da dati più recenti. Contare separatamente caricamenti logici e GET.

**Controlli eseguiti.** ESLint sui file modificati, audit stretto sugli otto file e lint di progetto riusciti. TypeScript 5.9.3 con `--checkJs --strictNullChecks --noEmit` non segnala errori in `src/`. Il comando di progetto termina con 16 errori in `node_modules/punycode/punycode.js`. Build e test non eseguiti. Il nuovo ViewModel risulta ancora non tracciato da Git.

**Fuori perimetro.** Nessuna modifica applicativa, ai test, ai dati, alla gestione delle preferenze o alle recensioni. Il limite di navigazione della stagione 0 resta quello documentato nel [piano](piano-caroselli-misti-profilo.md).

## Interventi proposti

| # | Intervento | Priorità | Beneficio principale |
| --- | --- | --- | --- |
| 1 | Salvaguardare la pagina in caricamento | Alta | Conservare i progressi |
| 2 | Separare i retry | Alta | Eliminare il doppio percorso e le risposte superate |
| 3 | Spostare firma ed errori nel ramo di refresh | Media | Evitare scansioni a ogni pagina |
| 4 | Separare normalizzazione e filtro | Media, se le liste crescono | Ridurre le allocazioni |
| 5 | Rimuovere le ridondanze locali | Bassa | Rendere le View più leggibili |
| 6 | Riallineare e completare le verifiche dopo il checkpoint | Alta | Dimostrare il comportamento effettivo |

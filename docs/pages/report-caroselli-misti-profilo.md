# Caroselli misti del profilo

Report del 1° gennaio 2027 · Modifiche locali rispetto a `90e2f80` · Branch `final_rev_lore`

**Watchlist, Preferiti e Watched mostrano insieme film, serie TV, stagioni ed episodi.** Il filtro iniziale è **Tutti**. Restano disponibili i quattro filtri per tipo, sia nel profilo sia nella pagina della raccolta.

## Esperienza utente

- Il carosello mostra due righe. I contatori delle tre schede seguono il filtro selezionato. Solo la scheda attiva richiede i dettagli delle card.
- La pagina della raccolta legge il filtro iniziale da `?type=`. Se il parametro manca o è sconosciuto, seleziona **Tutti**. Durante il caricamento delle card restano visibili intestazione e filtro.
- La UI distingue una lista vuota da un filtro senza risultati. Al cambio lingua nasconde le card nella lingua precedente.
- Il pulsante **Riprova** distingue gli errori del profilo da quelli della raccolta. Un errore su una singola card lascia disponibili le altre.

## Modifiche al codice

| Area | Modifica |
| --- | --- |
| [ProfileMediaViewModel.js](../../src/viewmodel/profile/ProfileMediaViewModel.js) | Centralizza la risoluzione dei quattro tipi tramite i repository esistenti. Normalizza i riferimenti, scarta quelli invalidi e conserva la prima occorrenza di ogni `targetKey` nell'ordine originale. |
| [useViewModel.js](../../src/viewmodel/useViewModel.js) | Espone `useProfileMediaViewModel`. Il profilo personale condivide l'istanza. I profili visitati usano istanze locali. |
| [MediaCatalogViewModel.js](../../src/viewmodel/base/MediaCatalogViewModel.js), [MovieViewModel.js](../../src/viewmodel/movies/MovieViewModel.js), [SeriesViewModel.js](../../src/viewmodel/series/SeriesViewModel.js) | Rimossi lo stato e i metodi dedicati ai riferimenti del profilo. Resta la paginazione comune. |
| [Profile.jsx](../../src/pages/Profile.jsx) e [ProfileMediaCategory.jsx](../../src/pages/ProfileMediaCategory.jsx) | Le pagine usano `UserViewModel` per l'utente e `ProfileMediaViewModel` per le card. Riutilizzano i riferimenti normalizzati al cambio filtro e filtrano prima di paginare. |
| [ProfileMediaFilter.jsx](../../src/components/profile/ProfileMediaFilter.jsx), [ProfileTabs.jsx](../../src/components/profile/ProfileTabs.jsx) e [ProfileMediaGrid.jsx](../../src/components/profile/ProfileMediaGrid.jsx) | Cinque opzioni di filtro, contatori coerenti, navigazione da tastiera e gestione degli errori anche con card già visibili. |
| [MediaCategoryLayout.jsx](../../src/components/media/MediaCategoryLayout.jsx) | Mostra l'indicatore di caricamento nella griglia quando mancano le card. |

## Ultima correzione in Profile.jsx

Se il caricamento terminava senza un utente, la sessione poteva ancora contenere una vecchia watchlist. La pagina contava quei riferimenti, ma il caricamento dei media richiedeva un utente attivo. L'indicatore poteva restare visibile indefinitamente.

**Quattro righe sostituite.** Le tre liste e la dipendenza di `useMemo` usano ora `activeUser`. Se manca l'utente al termine del caricamento, i contatori tornano a zero e la raccolta mostra lo stato vuoto. Nessun nuovo stato o controllo.

## Complessità e costo

- **Solo strato ViewModel, incluso l'hook React** · 174 righe rimosse dai tre ViewModel esistenti, 154 nel nuovo file e 20 nell'hook. Saldo di **0 righe**. Le pagine hanno un unico percorso di caricamento per tutti i tipi.
- **Paginazione** · Fino a 20 card totali per pagina. Il caricamento della pagina successiva evita di ricalcolare la firma dell'elenco e di cercare errori precedenti. Rientrare sullo stesso filtro, nella stessa lingua e con gli stessi riferimenti preserva il caricamento già in corso.
- **Rete** · Per stagioni ed episodi, le richieste per la card e la serie padre partono in parallelo. Se manca la serie padre, i dettagli disponibili restano utilizzabili. Con cache fredda, 20 episodi di serie diverse possono richiedere 40 GET TMDB prima di eventuali tentativi successivi. È una stima, non una misura.
- **Persistenza** · Nessuna migrazione Firestore o modifica alla scrittura delle preferenze. Restano i riferimenti e la cache IndexedDB per lingua. Offline, una card assente nella lingua attiva può restituire `resolutionError`. Il successivo caricamento ordinario online ritenta la risoluzione.

## Verifiche

| Controllo | Esito |
| --- | --- |
| [Test mirati del profilo](../../scripts/test-profile-pages-edge-cases.mjs) | **12 superati su 12**. Coprono anche ordine misto, duplicati, paginazione, risposte obsolete, recupero online e caricamenti concorrenti. |
| Ultima correzione | Rendering React con dati simulati verificato per profilo assente, profilo valido, attesa ed errore. |
| Controlli statici precedenti | ESLint e audit stretto superati. TypeScript 5.9.3 senza errori nei sorgenti con `--maxNodeModuleJsDepth 0`. La verifica estesa aveva segnalato 16 errori in `node_modules/punycode/punycode.js`. |
| Altri test aggiornati | [Caroselli](../../scripts/test-carousel-loading.mjs), [repository](../../scripts/test-repository.mjs) e [ViewModel](../../scripts/test-viewmodel.mjs) recepiscono la nuova API o il filtro iniziale. Nessun richiamo ai due metodi rimossi in `src/` e `scripts/`. |

La verifica per questo report ha incluso la suite mirata e `git diff --check` sui file tracciati selezionati. Build, test browser e suite completa non eseguiti per questo report.

**Stato Git al rilevamento** · `src/viewmodel/profile/ProfileMediaViewModel.js` risulta ancora non tracciato. Il commit dell'intervento dovrà includerlo.

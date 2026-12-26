# Audit completo di `src/repository/`

Analisi in sola lettura eseguita su tutti gli **11 file** di `src/repository/` (3 moduli alla radice e 8 package interni) per individuare bug latenti, codice morto, duplicazioni e semplificazioni coerenti con le classi base già presenti nel progetto.

> [!NOTE]
> `eslint-advanced-audit.mjs` (modalità informativa) su tutti gli 11 file: **0 errori, 0 warning**.
> Nessun file sorgente è stato modificato: questo documento serve come riferimento operativo per applicare gli interventi in momenti successivi.
> Secondo `AGENTS.md`, `user/`, `social/` e `reviews/` (e `notifications/` su richiesta utente) sono aree rinviabili: coordinare gli interventi su quei package con l'allineamento dei rispettivi branch.

---

## 1. File fuori dai package

### 1.1 `../src/repository/base/catalogCache.js` (7 righe)
- **Stato:** essenziale e pulito. Nessun taglio necessario.
- **Nota:** `isCatalogCacheFresh(updatedAt)` controlla `age >= 0 && age < CATALOG_CACHE_TTL_MS` (300 000 ms), invalidando prudentemente la cache se l'orologio di sistema arretra.

### 1.2 `../src/repository/base/BaseRepository.js` (415 righe)
- **Punti solidi:** centralizza correttamente `executeWithFallback`, `_dedupeRequest`, `executeCatalogQuery`, `_executeEntityDetails`, `_getLocalEntity` e `_cacheEntitiesFromList`. Non toccare `_getLocalEntity` (righe 201–215): la logica per preferire record `isComplete: true` nella stessa lingua è corretta.
- **Interventi individuati:**
  1. **Parametro morto `cache = true` in `_executePaginatedQuery` (righe 231, 252–261):** nessun chiamante passa `cache: false`. Rimuoverlo elimina il ramo morto `: this.executeWithFallback(...)`.
  2. **Getter inutilizzato `static getGlobalOnlineOverride()` (righe 61–63):** nessun chiamante in `src/` né in `scripts/`.
  3. **Mancanza di `_requireOnline(action)` condiviso:** `SocialRepository` ne possiede una copia locale, mentre `NotificationRepository` (4 volte), `ReviewRepository` (4 volte) e `UserRepository` (2 volte) ripetono `if (!this.isOnline()) throw new Error(...)`. Promuovere `_requireOnline(message)` su `BaseRepository` elimina **11 guard identici**.
  4. **Incoerenza `cachedAt` vs `updatedAt` in `executeCatalogQuery` (riga 322 vs riga 392):** `_executePaginatedQuery` non scrive `cachedAt` (si affida a `updatedAt` impostato da `IndexedDBService.put`), mentre `_executeEntityDetails` esige `Boolean(record?.cachedAt)`. Scrivere `cachedAt: Date.now()` anche in `_executePaginatedQuery` permette di leggere solo `record?.cachedAt`.
  5. **Plumbing di debug verboso (righe 312–349):** `ageMs`/`ageSec`/`remainingSec` e `_cacheReason` aggiungono ~20 righe usate solo per `console.info`. Riducibile, ma non prioritario.

### 1.3 `../src/repository/base/MediaCatalogRepository.js` (115 righe)
- **Interventi individuati:**
  1. **Parametro morto `cache = true` in `_executeMediaCatalogPage` (righe 32, 42, 50):** da rimuovere in coppia con `BaseRepository._executePaginatedQuery`.
  2. **Filtro `isExcludedMedia` duplicato online (riga 78):** `MediaCatalogBackend._searchMedia` filtra già `isExcludedMedia` due volte (payload grezzo e modello istanziato, righe 136–138). Online viene eseguito 3 volte. Verificare eventuali mock di test non filtrati prima di rimuovere il filtro nel Repository.
  3. **Tipizzazione `this.backend` come `any` (righe 18–19):** forza la ripetizione di `/** @type {...} */ this.backend = backend;` in `MovieRepository` e `SeriesRepository`. Accettabile in JS/JSDoc senza generics TS.
- **Da non fare:** non introdurre una nuova classe base per unificare `_searchLocalMedia` e `PersonRepository._searchLocalPeople` (guadagno marginale rispetto alla complessità aggiunta).

---

## 2. Package interni

### 2.1 `movies/` — `src/repository/movies/MovieRepository.js` (154 righe)
- **Stato:** pulito e allineato a `MediaCatalogRepository` (già rimosso `mediaType` ridondante in `searchMovies`).
- **Intervento minore:** il filtro `isMediaUpcoming` in `getUpcomingMovies` (righe 59–63) duplica `MediaCatalogBackend._getUpcomingMedia`. Serve solo a filtrare una pagina in `STORES.QUERIES` rimasta in cache offline oltre la mezzanotte; altrimenti è sostituibile con `return this._executeMediaCatalogPage(...)`.

### 2.2 `series/` — `src/repository/series/SeriesRepository.js` (260 righe)
- **Stato:** pulito e coerente su `searchSeries`, `getSeriesDetails`, `getSeasonDetails` e `getEpisodeDetails`.
- **Interventi minori:**
  1. **Filtro `isMediaUpcoming` duplicato in `getUpcomingSeries` (righe 82–86):** già applicato dal Backend (`_getNewUpcomingSeries` e `findUpcomingSeason`). Valgono le stesse considerazioni di `MovieRepository`.
  2. **Scritture ridondanti su record `:summary` in `getSeasonDetails` (`onSave`, riga 219):** `putMany(STORES.EPISODES, episodeRecords)` senza `shouldReplace` riscrive i summary ad ogni refresh stagione. Non corrompe i dettagli completi (chiave priva di suffisso e `_getLocalEntity` preferisce `isComplete: true`). Aggiungere `{ shouldReplace: (existing) => !existing }` solo se non serve aggiornare i metadati dei summary quando cambia la stagione.

### 2.3 `person/` — `src/repository/person/PersonRepository.js` (108 righe)
- **Stato:** molto pulito e minimo. Nessun taglio necessario.
- **Nota:** `saveLocal: async () => {}` (riga 41) è intenzionale per evitare che risultati parziali di ricerca sovrascrivano profili completi in `STORES.PERSONS`.

### 2.4 `auth/` — `src/repository/auth/AuthRepository.js` (269 righe)
- **Stato:** non estende `BaseRepository` (scelta corretta: coordina Firebase Auth e `UserRepository`, senza store IndexedDB proprio).
- **Da non rimuovere:** i 10 wrapper 1-riga (righe 42–115) mantengono il confine MVVM tra `AuthViewModel`/`useAuthLogin` e i collaboratori interni.
- **Interventi individuati:**
  1. **`catch` duplicato in `login` e `consumeRedirectLogin` (righe 164–170, 187–194):** estraibile in un helper `_loginError(error)` (~6 righe risparmiate).
  2. **Cache di errore in `consumeRedirectLogin` (righe 178–197):** se `resolveRedirectAuth()` restituisce `status: 'error'` senza lanciare eccezione, `_redirectResultPromise` resta memorizzata per tutta la vita dell'istanza anziché essere azzerata come nel `.catch`. Azzerarla se si vuole consentire un nuovo tentativo.
  3. **Guard `typeof ... === 'function'` (righe 123, 135, 260):** `getCachedAvatar` e `cacheUserAvatar` servono a proteggere il mock parziale in `scripts/fixtures/auth-session.js`; `ensureRecentAuth` è sempre presente in `authBackend`. Verificare tutti i mock prima di rimuovere i guard.

### 2.5 `notifications/` — `src/repository/notifications/NotificationRepository.js` (129 righe)
- **Interventi individuati:**
  1. **4 guard `if (!this.isOnline()) throw` (righe 42, 88, 105, 120):** sostituibili con `this._requireOnline(...)` in `BaseRepository`.
  2. **Convenzione visibilità (`notificationRecords`, riga 28):** chiamato solo internamente (4 chiamate interne, 0 esterne). Da rinominare `_notificationRecords` secondo `AGENTS.md`.
  3. **Delete N+1 su IndexedDB (`getUserNotifications`, righe 66–69):** con `!unreadOnly`, esegue `Promise.all(stale.map((r) => this.storage.delete(...)))`, aprendo una transazione `readwrite` per ciascuna notifica. Accettabile con poche notifiche; evitare di estendere `IndexedDBService` con `deleteMany` finché i volumi restano bassi.

### 2.6 `social/` — `src/repository/social/SocialRepository.js` (245 righe)
- **Stato:** ben strutturato attorno a `_runOnline` e `_requireOnline`.
- **Interventi individuati:**
  1. **`_requireOnline` locale (riga 31):** da spostare in `BaseRepository` e riusare in `SocialRepository`, `NotificationRepository`, `ReviewRepository` e `UserRepository`.
  2. **Duplicazione `SESSION_USER_KEY` + `userKey(uid)` + patch di `STORES.USERS` (righe 7–8, 62–82):** duplicata con `UserRepository.js` (righe 12–13, 69–74) e assente in `ReviewRepository.js`.
  3. **Overlap `getUserProfile` (righe 214–222) vs `UserRepository.getVisitorProfile` (righe 599–605):** fanno la stessa chiamata online a `getUserById(uid)`. Inoltre `SocialRepository.getUserProfile` non ha chiamanti in `src/` (solo `scripts/test-architecture.mjs:503`).
  4. **Guard `if (!uid)` / `if (!requestId)` mancanti** in `acceptFriendRequest` e `removeFriend`, presenti invece sugli altri metodi di lettura.
- **Da non toccare:** `getFriendsProfiles` usa correttamente `Promise.allSettled` per tollerare fallimenti parziali senza perdere l'intera lista amici.

### 2.7 `reviews/` — `src/repository/reviews/ReviewRepository.js` (238 righe)
- **BUG di potenziale perdita dati (priorità critica):**
  1. **`saveReview` (righe 79–91) e `removeReview` (righe 110–120):** se il record `localUser?.data` non è presente in `STORES.USERS` (es. nuovo dispositivo o cache svuotata), `saveReview` inizializza `updatedReviews = [reviewRef]` e `removeReview` inizializza `updatedReviews = []`, inviando poi `this.userBackend.updateUser(uid, { reviews: updatedReviews })`. Questo **sovrascrive e cancella le altre recensioni dell'utente su Firestore**. Occorre leggere prima lo stato remoto dell'utente (o aggiornare in modo atomico con `arrayUnion`/`arrayRemove` nel Backend).
  2. **`SESSION_USER_KEY` non aggiornato:** sia `saveReview` sia `removeReview` aggiornano `user:${uid}` in IndexedDB ma non `session:current_user`, lasciando la sessione locale disallineata.
- **Altri bug/disallineamenti:**
  3. **Errore JSDoc/TS preesistente (riga 231):** `syncMediaPreference` restituisce `null` quando offline ma dichiara `@returns {Promise<MediaStats>}` anziché `Promise<MediaStats|null>`.
  4. **Fallback silenzioso in `getMediaStats` (righe 215–218):** offline senza record in cache restituisce `new MediaStats(target)` con contatori a `0` invece di segnalare assenza cache. Confermare se sia il comportamento voluto dalla UI.
- **Semplificazioni e convenzioni:**
  5. **4 guard `if (!this.isOnline()) throw` (righe 65, 102, 178, 194):** sostituibili con `this._requireOnline(...)` in `BaseRepository`.
  6. **Duplicazione `saveReview`/`removeReview`:** il blocco di aggiornamento `reviews` su `localUser` + `userBackend.updateUser` è ripetuto; estraibile in un helper privato.
  7. **Pattern `stale -> delete -> putMany -> sort` ripetuto:** identico tra `getMediaReviews` (righe 136–144), `getUserReviews` (righe 159–167) e `NotificationRepository.getUserNotifications` (righe 65–78). Un piccolo helper privato in `ReviewRepository` elimina la duplicazione interna senza appesantire `BaseRepository`.
  8. **Convenzione visibilità:** `cacheStats` (riga 35) e `reviewRecords` (riga 49) sono usati solo internamente (`0` chiamanti esterni). Da rinominare `_cacheStats` e `_reviewRecords` secondo `AGENTS.md`.

### 2.8 `user/` — `src/repository/user/UserRepository.js` (664 righe)
- **Interventi individuati:**
  1. **13 deleghe di retrocompatibilità senza chiamanti in `src/` (righe 560–661):** su 20 deleghe totali verso `socialRepository`, `notificationRepository` e `reviewRepository`, solo 7 sono usate da `UserViewModel` (`sendFriendRequest`, `acceptFriendRequest`, `getIncomingFriendRequests`, `getOutgoingFriendRequests`, `getUserNotifications`, `saveReview`, `removeReview`). Le altre 13 sono usate solo in `scripts/test-repository.mjs`: `rejectFriendRequest`, `removeFriend`, `getFriendsProfiles`, `searchUsersByUsername`, `sendNotification`, `markNotificationAsRead`, `markAllNotificationsAsRead`, `deleteNotification`, `getMediaReviews`, `getUserReviews`, `toggleReviewLike`, `toggleMediaLike`, `getMediaStats`. Eliminarle taglia ~60 righe e riduce l'accoppiamento.
  2. **Duplicazione `_resolveSeasonWithSeries` e `_resolveEpisodeWithSeries` (righe 428–483):** struttura quasi identica; unificabili in un solo `_resolveChildWithSeries` (~25 righe risparmiate).
  3. **3 `const forceOpt = force ? { force: true } : {};` ridondanti (righe 430, 463, 497):** passare direttamente `force` (ha già default `false`).
  4. **Duplicazione `saveUser` vs `updateUser` (righe 132–192):** stesso flusso online (`syncPendingChanges` → backend → `saveUserLocal`) e fallback offline con `pendingSync: true`. Estraibile in un helper interno (~25 righe risparmiate).
  5. **Controllo avatar Data URL ripetuto 4 volte (righe 266, 296, 302, 308):** estraibile in `isImageDataUrl(value)`.
  6. **Parametro `force = false` in `getUser` (riga 107):** passato da `UserViewModel.js:227`, ma `getUser` usa `executeWithFallback` (sempre network-first online, nessun TTL) e usa `force` solo nel log `_cacheReason`. Rimuoverlo o chiarire in JSDoc.
  7. **Convenzione visibilità (`saveUserLocal`, riga 57):** in `src/` è usato solo internamente (`scripts/test-architecture.mjs:429` lo chiama nei test). Valutare se rinominarlo `_saveUserLocal`.
  8. **2 guard `if (!this.isOnline()) throw` (righe 336, 601):** sostituibili con `this._requireOnline(...)` in `BaseRepository`.
  9. **Rischio di sovrascrittura in `syncPendingChanges` (riga 92):** invia l'intero documento `local.data` su Firestore invece dei soli campi modificati offline, rischiando di sovrascrivere aggiornamenti remoti avvenuti nel frattempo.

---

## 3. Problemi trasversali tra i package

1. **Guard di connettività duplicato 11 volte:** `SocialRepository._requireOnline` (1) + `NotificationRepository` (4) + `ReviewRepository` (4) + `UserRepository` (2). Centralizzarlo in `BaseRepository._requireOnline(message)` semplifica 4 classi in una sola mossa.
2. **Convenzione prefisso `_` per metodi interni (`AGENTS.md`):** violata da `NotificationRepository.notificationRecords`, `ReviewRepository.cacheStats`, `ReviewRepository.reviewRecords` e (fuori dai test) `UserRepository.saveUserLocal`.
3. **Sync record `STORES.USERS` (`user:${uid}` + `session:current_user`):** implementato in `UserRepository.saveUserLocal`, duplicato in `SocialRepository._syncLocalSelfFriends` e dimenticato in `ReviewRepository`.
4. **Cancellazione record stantii uno a uno su IndexedDB:** pattern `stale -> Promise.all(delete) -> putMany` ripetuto in `NotificationRepository.getUserNotifications`, `ReviewRepository.getMediaReviews` e `ReviewRepository.getUserReviews`.

---

## 4. Tabella decisionale prioritizzata

| # | Intervento | File coinvolti | Priorità | Beneficio / Impatto |
|---:|---|---|---|---|
| 1 | Fix perdita dati `reviews` quando `localUser` manca in cache + sync `session:current_user` | `ReviewRepository.js` | Critica | Evita sovrascrittura/cancellazione delle recensioni utente su Firestore |
| 2 | Centralizzare `_requireOnline(message)` in `BaseRepository` e riusarlo ovunque | `BaseRepository.js`, `SocialRepository.js`, `NotificationRepository.js`, `ReviewRepository.js`, `UserRepository.js` | Alta | Elimina 11 guard identici |
| 3 | Rimuovere le 13 deleghe inutilizzate in `src/` (aggiornando `test-repository.mjs`) | `UserRepository.js` | Alta | -60 righe, meno accoppiamento |
| 4 | Unificare `_resolveSeasonWithSeries`/`_resolveEpisodeWithSeries` ed eliminare i 3 `forceOpt` | `UserRepository.js` | Alta | -30 righe, elimina codice speculare |
| 5 | Estrarre helper comune `saveUser`/`updateUser` e `isImageDataUrl` | `UserRepository.js` | Media | -30 righe, toglie logica duplicata |
| 6 | Estrarre helper per aggiornamento `reviews` su utente + helper `stale/putMany/sort` | `ReviewRepository.js` | Media | -35 righe, meno duplicazione interna |
| 7 | Rimuovere parametro morto `cache = true` e `getGlobalOnlineOverride()` | `BaseRepository.js`, `MediaCatalogRepository.js` | Media | Toglie ramo morto e getter inutilizzato |
| 8 | Correggere tipo di ritorno `syncMediaPreference` (`MediaStats\|null`) e verificare fallback `getMediaStats` | `ReviewRepository.js` | Media | Risolve 1 errore `tsc --checkJs` preesistente |
| 9 | Rimuovere o documentare `force` in `UserRepository.getUser` | `UserRepository.js`, `UserViewModel.js` | Bassa | Firma coerente col comportamento reale |
| 10 | Riallineare convenzione `_` sui metodi interni | `NotificationRepository.js`, `ReviewRepository.js`, `UserRepository.js` | Bassa | Parità convenzione `AGENTS.md` |
| 11 | Rimuovere `SocialRepository.getUserProfile` duplicato (previo update `test-architecture.mjs`) e uniformare guard `!uid`/`!requestId` | `SocialRepository.js` | Bassa | Toglie doppione di `getVisitorProfile` |
| 12 | Rimuovere filtri duplicati (`isExcludedMedia` / `isMediaUpcoming`) dopo check mock | `MediaCatalogRepository.js`, `MovieRepository.js`, `SeriesRepository.js` | Bassa | Meno passaggi ridondanti |
| 13 | Estrarre `_loginError` e valutare reset `_redirectResultPromise` su `status: 'error'` | `AuthRepository.js` | Bassa | -6 righe, retry coerente |
| 14 | Uniformare `cachedAt` in `executeCatalogQuery` e valutare `shouldReplace` su `:summary` | `BaseRepository.js`, `SeriesRepository.js` | Bassa | Schema cache uniforme |
| 15 | Valutare invio patch parziale in `syncPendingChanges` (evita overwrite di campi remoti concorrenti) | `UserRepository.js` | Bassa | Maggiore sicurezza su modifiche offline concorrenti |

---

## 5. Cosa lasciare invariato (anti over-engineering)

- **`catalogCache.js` e `PersonRepository.js`:** già minimali e puliti.
- **`BaseRepository._getLocalEntity`:** logica corretta per isolare lingua e preferire `isComplete: true`.
- **Nessuna astrazione condivisa per la ricerca locale** tra `MediaCatalogRepository` e `PersonRepository`.
- **Wrapper MVVM 1-riga di `AuthRepository`:** necessari per isolare `authBackend` e `userRepository` da `AuthViewModel`.
- **`Promise.allSettled` in `SocialRepository.getFriendsProfiles`:** resilienza intenzionale contro fallimenti parziali.
- **Nessun metodo `deleteMany` in `IndexedDBService`** finché il volume di notifiche e recensioni locali resta contenuto.

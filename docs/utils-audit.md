# Audit e Refactor di `src/utils/`

Analisi di tutti i **14 file** in `src/utils/` dopo lo split orizzontale per dominio (`dom/`, `formatters/`, `language/`, `media/`, `network/`, `use/` + `appRoutes.js`).

> [!NOTE]
> `eslint-advanced-audit.mjs` (modalità informativa) prima delle modifiche su tutti i 14 file: **0 errori, 0 warning**.
> In questo intervento è stato modificato solo il flusso lingua/traduzione (`src/utils/language/translations.js`, `src/contexts/LanguageContext.jsx`, `src/utils/formatters/itemFormatters.js`, `src/utils/media/mediaLabels.js` e relativi test), lasciando `useAuthLogin.js`, `dom/`, `formatters/` (salvo `translate`), `network/` e `useCarouselNavigation.js` invariati e annotati qui per eventuali passi successivi.

---

## 1. `src/utils/dom/`

### `domUtils.js` (234 righe)
Tutti i 6 hook esportati sono effettivamente usati in `src/`:
- **`useModal`:** solido; `openDialogs` Set + `bodyOverflow` gestiscono dialog innestati e ripristino focus.
- **`useGoBack`:** minimale (5 righe).
- **`useScrollToTop`:** ogni pagina registra il proprio `useEffect` per impostare e ripristinare `window.history.scrollRestoration = 'manual'`. Spostare quell'impostazione una sola volta all'avvio (`main.jsx` / `App.jsx`) evita effetto e cleanup ripetuti su ogni route (-8 righe).
- **`useHorizontalSwipe`:** leggero, usa `useRef` senza re-render durante `touchmove`.
- **`useElementOuterHeight`:** usato solo da `MediaCategoryLayout` e `Profile`. Corretto l'uso di `useLayoutEffect` + `ResizeObserver` + aggiornamento stato solo quando l'intero cambia.
- **`useDropdownMenu`:** listener globali attivi solo quando `isOpen === true`. Piccola semplificazione possibile unificando i rami `ArrowDown`/`ArrowUp` con un calcolo modulare unico (-3 righe).
- **Dettaglio stilistico:** l'import `useNavigate` (riga 4) si trova dopo la dichiarazione di `useIsomorphicLayoutEffect` (riga 3). Da spostare in testa al file.

### `imageUtils.js` (94 righe)
- **`getDetailBackdropSize` e `buildTmdbSrcSet`:** essenziali e usati.
- **`preloadImages` (righe 37–94) — principale opportunità di taglio futuro (~45 righe):** dopo la rimozione dei gate bloccanti di preload immagini, in `src/` esiste **1 solo chiamante** (`src/pages/Friends.jsx:89`), che passa una singola URL, una callback vuota `() => {}` e nessun `timeoutMs`. Deduplicazione `Set`, `timer`, `decode().then`, descriptor `{ src, srcSet, sizes }` e funzione `cancel` risultano oggi usati solo in `scripts/test-image-preload.mjs`. Valutare la semplificazione quando verrà revisionata `Friends.jsx`.

---

## 2. `src/utils/formatters/`

### `itemFormatters.js` (149 righe)
- **Aggiornato:** sostituiti import e 4 chiamate di `translateLabel` con `translate`.
- **Residui minori:**
  - `formatNumber` (riga 23) ripete il parsing della lingua (`String(language || 'it-IT').trim().toLowerCase().split('-')[0] === 'it'`) invece di riusare `resolveLangKey` da `languages.js`.
  - `formatDate` istanzia `new Intl.DateTimeFormat(...)` ad ogni chiamata (impatto basso oggi; eventuale cache `Map` solo se emergono liste molto lunghe).
  - `formatRuntime(120)` produce `'2h 0m'` invece di `'2h'` (lasciato invariato per compatibilità con i test).
  - `formatRequestDate` (usata solo in `IncomingFriendRequestList`/`OutgoingFriendRequestList`): usa `parsed.toLocaleDateString()` con la locale del browser invece della lingua dell'app; da allineare quando verrà revisionata `Friends.jsx`.

### `personFormatters.js` (104 righe)
- **Stato:** molto pulito, zero import esterni, tutte e 5 le funzioni esportate sono usate in `src/`.
- **Nota minore:** `dedupeCrew` usa `if (member?.id)` (falsy per `0`, non rilevante con ID TMDB `> 0`); `dedupeCast` usa il controllo più rigoroso `!== undefined && !== null`.

---

## 3. `src/utils/language/` (Modifiche applicate)

### Cosa è cambiato
- **`src/utils/language/translations.js`:**
  - Eliminata `translateLabel`: resta un unico entry point pubblico `translate(path, lang, params, fallback)`.
  - Eliminato completamente il **fallback verso il dizionario italiano** in `translate`: una chiave mancante in `en` restituisce `fallback || path`, senza mai mischiare lingue.
  - Estratta la funzione locale non esportata `lookupTranslation(dictionary, path)` usando `Object.hasOwn` (evita anche collisioni con proprietà del prototipo come `toString`).
  - Resa interna la costante `STORAGE_LANG_KEY` ed esportata `saveLanguage(lang)`, centralizzando lettura e scrittura su `localStorage` nel modulo lingua.
  - Sostituiti i `'it'` hardcoded in `getSavedLanguage()` con `DEFAULT_LANGUAGE_KEY` da `languages.js`.
- **`src/contexts/LanguageContext.jsx`:**
  - Rimossi i due blocchi duplicati `try { localStorage.setItem(STORAGE_LANG_KEY, ...) } catch {}` e l'import di `STORAGE_LANG_KEY`.
  - Ora `LanguageContext` si occupa solo di stato React, sincronizzazione `document.documentElement.lang`, aggiornamento profilo `AuthContext` e adattamento verso le pagine tramite `saveLanguage` / `getSavedLanguage` / `translate` / `formatTranslation`.
- **`src/utils/formatters/itemFormatters.js` e `src/utils/media/mediaLabels.js`:**
  - Allineati all'unico export `translate` (rimosso anche l'import ridondante di `resolveLangKey` in `mediaLabels.js`).
- **Test:** aggiornato `scripts/test-movie-detail-edge-cases.mjs` (`translateLabel` -> `translate`) e aggiunto in `scripts/test-translations.mjs` un test esplicito che verifica l'assenza di fallback cross-lingua verso l'italiano e la protezione da chiavi del prototipo (`toString`).

### `src/utils/language/languages.js` (30 righe)
- Già essenziale e pulito. Nessun intervento richiesto.

---

## 4. `src/utils/media/`

- **`mediaCategoryConfig.js` (119 righe):** congelato e allineato alla UI. Pulito.
- **`mediaCategoryPresentation.js` (71 righe):** ripete l'elenco delle 14 chiavi film + 14 serie già presenti in `mediaCategoryConfig.js` (parità garantita dai test `test-movies-edge-cases.mjs` e `test-tvseries-edge-cases.mjs`). Separazione intenzionale per non accoppiare la presentazione ai Backend/VM.
- **`mediaLabels.js` (160 righe):**
  - **Pulito ora:** rimosso `export` da `STATUS_KEY_MAP` (0 import esterni), rimosso `resolveLangKey` ridondante e unificato `translateLabel` in `translate`.
  - **Residuo segnalato:** `STATUS_KEY_MAP` contiene anche chiavi italiane (`'rilasciato'`, `'in corso'`, `'conclusa'`, `'pilota'`, ecc.), residui di vecchi dati/mock tradotti (TMDB restituisce status in inglese). Rimuovibili dopo verifica dei record in cache/test.
- **`search.js` (28 righe):** già minimo e pulito.

---

## 5. `src/utils/network/`

- **`networkStatus.js` (111 righe):**
  - Tutte le variabili e funzioni usate solo nei test risultano **già marcate** con `// ** PARAMETRI DI TEST **` (righe 5–7, 17–21) e `// ** FUNZIONI DI TEST **` (righe 87–111: `getOnlineOverride`, `setOnlineOverride`, `window.setCameosOffline`).
  - Gestione listener simmetrica (`attachWindowListeners` solo al primo subscriber, `detachWindowListeners` + reset `browserEventOnline = null` quando `listeners.size === 0`).
  - Nessuna semplificazione ulteriore necessaria.

---

## 6. `src/utils/use/` (Sola lettura)

### `useAuthLogin.js` (192 righe) — NON modificato
Valutazione nel caso si mantenga **Google Auth**:
- Circa ~60 righe (`attemptCounterRef`, `popupAttemptIdRef`, `popupRecoveryTimerRef`, `visibilitychange`/`focus`, `POPUP_RECOVERY_DELAY_MS = 2500`) esistono solo per recuperare popup bloccati su Safari/mobile.
- **Rischio UX:** se l'utente impiega più di 2,5 secondi sul selettore account Google o su 2FA e torna brevemente sulla tab, il timer può mostrare `auth.popupNotCompleted` e riabilitare il pulsante mentre il popup è ancora aperto.
- **Semplificazioni possibili mantenendo Google Auth:**
  - Estrarre la parte comune di `authenticated` e `needs_username` dentro `applyOutcome` (`refreshUserProfile`, reset errori, `setAuthMessage`).
  - Centralizzare il wrapper `try/finally` di `isSubmitting` tra `startGoogleLogin` e `submitUsername`.
  - Se si migra a email/password, l'hook si riduce drasticamente (~70 righe), eliminando timer popup, listener `visibilitychange`/`focus`, `consumeRedirectLogin` e `popupAttemptIdRef`.

### `useCarouselNavigation.js` (93 righe) — Verifica semplicità e performance
- Già compatto e basato su primitive leggere (`useRef`, listener `{ passive: true }`, `ResizeObserver`, `requestAnimationFrame`, `useEffectEvent`).
- **Da mantenere:** `scrollend` (gestisce l'aggiornamento finale su Safari/iOS dopo smooth scroll) e `canLoadMore` nel valore di ritorno (usato in `Carousel.jsx:62`).
- **Due ottimizzazioni reali (non urgenti):**
  1. **`useEffect` deps `[itemCount, isLoadingMore, canLoadMore]` (riga 90):** ogni `loadMore` (`isLoadingMore` cambia `false -> true -> false`) disconnette e ricrea `ResizeObserver`, listener `scroll`/`scrollend` e `requestAnimationFrame`. Leggere `canLoadMore` tramite `useEffectEvent` (o mantenere solo `itemCount` per il refresh del `ResizeObserver`) evita ri-sottoscrizioni continue durante la paginazione.
  2. **Throttling `requestAnimationFrame` su `handleScroll` (righe 64–67):** `handleScroll` legge `scrollWidth` e `clientWidth` ad ogni evento `scroll` (pur essendo `passive`). Raggruppare la lettura in un `rAF` riduce il lavoro sul main thread con scroll rapido su mobile.

---

## 7. `src/utils/appRoutes.js` (165 righe)
- Centralizzazione chiara e basata su `generatePath`. Nessun residuo critico da tagliare.

---

## 8. Tabella decisionale per interventi futuri

| # | Intervento | File | Priorità | Beneficio |
|---:|---|---|---|---|
| 1 | Semplificare o sostituire `preloadImages` quando viene revisionata `Friends.jsx` | `imageUtils.js`, `Friends.jsx`, `test-image-preload.mjs` | Media | Fino a -45 righe di logica unused |
| 2 | Rimuovere `isLoadingMore`/`canLoadMore` dalle deps dell'`useEffect` (via `useEffectEvent`) e valutare gating `rAF` su `handleScroll` | `useCarouselNavigation.js` | Media | Zero re-subscribe observer/listener ad ogni paginazione |
| 3 | Impostare `window.history.scrollRestoration = 'manual'` una sola volta in `main.jsx`/`App.jsx` e spostare l'import `useNavigate` in testa | `domUtils.js`, `main.jsx` | Bassa | -8 righe e 1 effect in meno per pagina |
| 4 | Riusare `resolveLangKey` in `formatNumber` e usare la lingua dell'app in `formatRequestDate` | `itemFormatters.js` | Bassa | Zero duplicazione parsing lingua, date localizzate |
| 5 | Rimuovere chiavi italiane legacy in `STATUS_KEY_MAP` dopo check cache/test | `mediaLabels.js` | Bassa | Dizionario status solo da TMDB EN |
| 6 | Se resta Google Auth: fattorizzare `applyOutcome` e il `try/finally` di `isSubmitting`, verificare rischio timer `2500ms` | `useAuthLogin.js` | Bassa | Codice auth più chiaro e meno falsi timeout |

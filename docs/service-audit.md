# Audit completo di `src/service/`

Analisi in sola lettura eseguita sui **2 file** di `src/service/` (`ApiService.js`, `ApiServiceHelpers.js`) per individuare bug sottili, codice ridondante e possibili semplificazioni.

> [!NOTE]
> `eslint-advanced-audit.mjs` (modalità informativa) su entrambi i file: **0 errori, 0 warning**.
> Tutte le 6 funzioni esportate da `ApiServiceHelpers.js` risultano effettivamente usate da `ApiService.js` (e `createApiRequest` / `enrichWithImageUrls` anche dai test).
> Nessun file sorgente è stato modificato: questo documento raccoglie i punti da valutare in un secondo momento.

---

## 1. `src/service/ApiService.js` (381 righe)

- **Stato generale:** architettura monolingua pulita, deduplicazione in-flight corretta (`.finally(...).catch(() => {})` evita rejection non gestite), helper `_getUpcoming` e `_getTrending` chiari e sobri.
- **Bug / rischi individuati:**
  1. **Retry `429`/`5xx` perde `forceBearer` dopo fallback di rete (righe 136–150):** se la prima richiesta CORS semplice fallisce per rete e il fallback `Bearer` riceve `429` o `5xx`, il retry finale a riga 149 invoca `_performFetch(url, options, useSimpleCorsQuery, false)` perdendo `forceBearer = true` e ricadendo nel percorso appena fallito. Inoltre `wait(300)` ignora l'eventuale header `Retry-After` su `429`.
  2. **Nessun timeout / `AbortSignal` sulle `fetch` (righe 106, 115):** una connessione TCP appesa occupa uno slot in `_activeRequests` (limite FIFO di `10`) senza mai liberarlo.
  3. **Splitting di `append_to_response` senza `.trim()` (righe 208 e 362):** se un chiamante passasse `'credits, videos'` con uno spazio dopo la virgola, `.includes('videos')` non attiverebbe `include_video_language`.
- **Ridondanze / dettagli minori:**
  4. **Duplicazione `include_video_language` in `getEpisodeDetails` (righe 353–368 vs `_fetchDetail` righe 220–222):** stesso blocco `if (...includes('videos') && !query.include_video_language) query.include_video_language = buildVideoLanguages(langKey)`. Estraibile in un helper se si modifica già il file.
  5. **Enrichment ripetuto sui chiamanti deduplicati (righe 180–194):** in caso di `N` richieste parallele identiche, `cloneApiPayload` e `enrichWithImageUrls` girano `N` volte. Isola correttamente le mutazioni, ma poiché `requestKey` include già `language`, arricchire una sola volta prima di clonare evita lavoro ricorsivo duplicato.
  6. **Decodifica JWT ad ogni chiamata HTTP (righe 83–93):** `get apiKey()` invoca `normalizeOrExtractApiKey(this.token)` ad ogni `createApiRequest`, rieseguendo `atob` + `JSON.parse` anche se token e API key non sono cambiati.
  7. **JSDoc mancante su `searchPeople` (riga 300):** unico metodo di ricerca/discover senza `@returns {Promise<import('./ApiServiceHelpers.js').ApiPage>}`.

---

## 2. `src/service/ApiServiceHelpers.js` (257 righe)

- **Stato generale:** responsabilità chiare (auth CORS-simple/Bearer, coda FIFO max 10, URL/dedup, arricchimento immagini), nessuna funzione morta.
- **Bug / rischi individuati:**
  1. **`requestKey` sensibile all'ordine dei parametri query (righe 138–155):** `createApiRequest` appende `Object.entries(params)` nell'ordine di inserimento. Due chiamate equivalenti con chiavi invertite (`{ page: 1, sort_by: 'x' }` vs `{ sort_by: 'x', page: 1 }`) producono due `requestKey` diversi e saltano la deduplicazione in-flight. Un `url.searchParams.sort()` prima di costruire `requestKey` risolve il caso in 1 riga.
  2. **Guard su `data.images` incompleto (riga 227):** `if (data.images && typeof data.images === 'object')` non esclude gli array (`!Array.isArray(data.images)`).
  3. **`buildImageUrl` riconosce solo `https://` (riga 180):** un eventuale URL assoluto `http://` verrebbe prefissato con `https://image.tmdb.org/t/p/...`. (Rischio basso con TMDB, ma immediato da correggere con `/^https?:\/\//i`.)
- **Dettagli minori:**
  4. **Fallback placeholder per `logo_path` (riga 31):** usa `IMAGE_PLACEHOLDERS.POSTER` (aspect ratio verticale `500x750`) per un logo mancante.
  5. **Fallback `JSON.parse(JSON.stringify(data))` in `cloneApiPayload` (righe 165–169):** innocuo, ma ridondante sui runtime moderni (browser e Node >= 17 dispongono di `structuredClone`).
  6. **Accesso diretto di `scheduleApiRequest` a `_activeRequests` e `_requestQueue` di `ApiService` (righe 94–118):** accoppiamento interno intenzionale per mantenere `ApiService.js` compatto; lasciare così finché non emergono nuovi bisogni.

---

## 3. Tabella decisionale prioritizzata

| # | Intervento | File | Priorità | Beneficio / Impatto |
|---:|---|---|---|---|
| 1 | Preservare `useBearer` nel retry `429`/`5xx` (e valutare `Retry-After` su `429`) | `ApiService.js` | Media | Evita di ritentare sul percorso CORS semplice già fallito |
| 2 | Chiamare `url.searchParams.sort()` prima di generare `requestKey` | `ApiServiceHelpers.js` | Media | Deduplica in-flight indipendente dall'ordine dei parametri |
| 3 | Aggiungere timeout (`AbortSignal.timeout`) su `_performFetch` | `ApiService.js` | Media | Impedisce agli slot della coda FIFO di restare bloccati |
| 4 | Applicare `.trim()` su `append_to_response` e condividere il blocco `include_video_language` | `ApiService.js` | Bassa | Evita mancati match con spazi e rimuove piccola duplicazione |
| 5 | Arricchire le immagini una sola volta prima del clone sulle richieste deduplicate | `ApiService.js` | Bassa | Meno scansioni ricorsive con richieste parallele identiche |
| 6 | Aggiungere `!Array.isArray(data.images)` e check `/^https?:\/\//i` in `buildImageUrl` | `ApiServiceHelpers.js` | Bassa | Guard più precisi su payload inattesi |
| 7 | Aggiungere `@returns` JSDoc mancante su `searchPeople` | `ApiService.js` | Bassa | Parità JSDoc con `searchMovie` e `searchTv` |
| 8 | Rimuovere fallback `JSON.parse(JSON.stringify)` e/o memorizzare `apiKey` risolta | `ApiServiceHelpers.js`, `ApiService.js` | Bassa | Piccola pulizia senza impatto visibile |

---

## 4. Cosa lasciare invariato (anti over-engineering)

- **Separazione `ApiService.js` + `ApiServiceHelpers.js`:** già equilibrata, non spezzare ulteriormente.
- **Strategia CORS-simple con fallback `Bearer`:** efficace per evitare preflight OPTIONS sulle GET standard.
- **Coda FIFO `MAX_CONCURRENT_REQUESTS = 10`:** semplice e sufficiente per il carico dell'app; non introdurre librerie esterne.
- **Metodo `getTvSeriesSummary` e `getPersonDetails`:** wrapper espliciti utili come contratto per i Backend.
- **Nessuna modifica a `enrichWithImageUrls` per preservare `*_path`:** il contratto di pulizia dei campi grezzi è intenzionale e coperto da `scripts/test-localization.mjs`.

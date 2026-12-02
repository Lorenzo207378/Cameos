# React Compiler — Scelta Architetturale, Configurazione e Implicazioni

Documentazione tecnica dell'adozione di **React Compiler** (`babel-plugin-react-compiler`) nel repository **Cameos** (React 19 + Vite 8 + `@vitejs/plugin-react` v6 + MVVM).

---

## 1. Motivazione della scelta

Nelle pagine catalogo ([Movies.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/Movies.jsx) e [TVSeries.jsx](file:///C:/GitHub_Repositories/Cameos/src/pages/TVSeries.jsx)), lo stato di tutte le categorie condivide lo stesso ViewModel (`MovieViewModel` / `SeriesViewModel`). Quando l'utente avanza un carosello (`loadMore`), `categoryPagination` e `categoryMovies` / `categorySeries` vengono aggiornati e la pagina ri-esegue il proprio render.

Per evitare che il `loadMore` di una singola categoria ri-renderizzasse anche gli altri 12–13 caroselli fratelli, tutte le loro card e lo slider Hero, le alternative erano:

1. **Memoizzazione manuale con `export default memo(...)`**: efficace, ma obbliga a cambiare lo stile di export dei componenti, introduce boilerplate ripetitivo e richiede disciplina manuale su ogni prop (oggetti, array di default, callback).
2. **React Compiler (scelta adottata)**: un compilatore a build-time che analizza staticamente componenti e hook e inserisce memoizzazione fine-grained tramite `react/compiler-runtime` (`useMemoCache`), mantenendo tutti i componenti puliti con la forma uniforme **`export default function ComponentName(...)`**.

---

## 2. Configurazione in Vite 8

Da `@vitejs/plugin-react` v6, Vite 8 usa Oxc per JSX/Fast Refresh e non include più Babel nel plugin React di default. La configurazione stabile ufficiale utilizza `@rolldown/plugin-babel` con il preset `reactCompilerPreset()` esportato da `@vitejs/plugin-react`:

- **Dipendenze di sviluppo** ([package.json](file:///C:/GitHub_Repositories/Cameos/package.json)):
  - `babel-plugin-react-compiler`
  - `@rolldown/plugin-babel`
  - `@babel/core`
- **Pipeline Vite** ([vite.config.js](file:///C:/GitHub_Repositories/Cameos/vite.config.js)):
  ```js
  import { defineConfig } from 'vite'
  import react, { reactCompilerPreset } from '@vitejs/plugin-react'
  import babel from '@rolldown/plugin-babel'

  export default defineConfig({
    plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  })
  ```
- **Filtro automatico**: `reactCompilerPreset()` applica già il filtro sui soli file client contenenti componenti/hook React e pre-ottimizza `react/compiler-runtime`, lasciando invariati i moduli puri non-React (`src/service/`, `src/backend/`, `src/repository/`, `src/models/`, `src/storage/`).

---

## 3. Come funziona a runtime (esempio `Movies.jsx` / `TVSeries.jsx`)

A differenza di `React.memo` (che confronta tutte le prop all'ingresso del componente), React Compiler memoizza **singole espressioni e sotto-alberi JSX** dentro ogni componente tramite una cache a slot (`_c(N)`):

```mermaid
flowchart LR
    LoadMore["loadMore('action') in Movies.jsx"] --> Parent["Movies.jsx ri-esegue il render"]
    Parent --> Slider["TrendingMediaCardSlider\nJSX memorizzato in Movies ($[24..28])\n-> 0 esecuzioni"]
    Parent --> Reviews["ReviewSection\nJSX memorizzato in Movies ($[40..41])\n-> 0 esecuzioni"]
    Parent --> Active["MediaCarousel ('action')\nitems / isLoadingMore cambiati\n-> Carousel + MediaCard aggiornati"]
    Parent --> Siblings["13 × MediaCarousel fratelli\nprop invariate -> restituiscono lo stesso\nelemento Carousel memorizzato ($[35])\n-> 0 render Carousel e 0 render MediaCard"]
```

- **Verifica empirica automatizzata**: [test-carousel-loading.mjs](file:///C:/GitHub_Repositories/Cameos/scripts/test-carousel-loading.mjs) strumenta in fase `post` (dopo React Compiler, senza alterare il codice compilato) `Carousel.jsx`, `MediaCard.jsx` e `TrendingMediaCardSlider.jsx` in Chrome reale e verifica che il `loadMore` su `action` (`Movies.jsx`) o `crime` (`TVSeries.jsx`) produca esattamente **`0` render** su tutti i `Carousel` fratelli, **`0` render** su tutte le loro `MediaCard` e **`0` render** su `TrendingMediaCardSlider`.
- **Array di default stabili**: [mediaCategoryPresentation.js](file:///C:/GitHub_Repositories/Cameos/src/utils/media/mediaCategoryPresentation.js), [MediaCarousel.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/MediaCarousel.jsx) e [TrendingMediaCardSlider.jsx](file:///C:/GitHub_Repositories/Cameos/src/components/media/TrendingMediaCardSlider.jsx) mantengono comunque una costante `EMPTY_ITEMS = []` a livello modulo così che le sezioni vuote ricevano sempre lo stesso riferimento `items`.

---

## 4. Cosa comporta questa scelta nel progetto

### 4.1 Convenzione uniforme sui componenti
- Tutti i componenti React usano sempre **`export default function ComponentName(...)`**.
- Non è necessario avvolgere nuovi componenti in `React.memo(...)`.

### 4.2 Rispetto rigoroso delle Rules of React (purezza del render)
- React Compiler presuppone che il corpo di render sia **puro** (nessuna mutazione di prop, stato o oggetti già creati durante il render; nessuna lettura di stato mutabile esterno fuori da hook/snapshot).
- Il linting delle regole del compilatore è già attivo nel progetto tramite `eslint-plugin-react-hooks` v7 (`reactHooks.configs.flat.recommended` in [eslint.config.js](file:///C:/GitHub_Repositories/Cameos/eslint.config.js)).
- Se un componente viola le Rules of React, il compilatore applica automaticamente un **bailout** sicuro (salta la compilazione di quel solo componente senza rompere la build), ma va evitato mantenendo il codice pulito.

### 4.3 Impatto sull'architettura MVVM: `static stateSelectors` nei ViewModel
Questa è la conseguenza architetturale più importante per il pattern MVVM di Cameos:

- `useViewModel` ([useViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/useViewModel.js)) crea uno snapshot `bound = Object.create(vm)` ad ogni variazione di `state`.
- Le **azioni** del ViewModel (`loadMovieDetails`, `loadSeriesDetails`, `loadMoviesFromCategory`, ecc.) sono ereditate direttamente dall'istanza `vm` e mantengono un **riferimento funzione stabile** tra render (indispensabile per non ri-eseguire gli `useEffect` che le dichiarano tra le dipendenze).
- Al contrario, i **selettori sincronizzati sullo stato** che leggono `this.state` durante il render (es. `isMovieLoading(id)`, `isSeriesLoading(id)`, `isSeasonLoading(id, season)`, `isEpisodeLoading(...)`, `getEpisodeForRoute(...)`, `getPersonPageData(...)`, `getCameosForMedia(...)`) **non possono** mantenere lo stesso riferimento funzione quando `state` cambia: con React Compiler attivo, un riferimento funzione costante chiamato con gli stessi argomenti (`id`) verrebbe memoizzato in modo permanente restituendo un valore **stale**.
- **Soluzione adottata**: ogni ViewModel che espone selettori basati su `this.state` li dichiara in `static stateSelectors = [...]`:
  - [MovieViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/movies/MovieViewModel.js): `['isMovieLoading']`
  - [SeriesViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/series/SeriesViewModel.js): `['isSeriesLoading', 'isSeasonLoading', 'isEpisodeLoading', 'getEpisodeForRoute']`
  - [PersonViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/person/PersonViewModel.js): `['getPersonPageData']`
  - [CameoViewModel.js](file:///C:/GitHub_Repositories/Cameos/src/viewmodel/cameos/CameoViewModel.js): `['getCameosForMedia']`
- Dentro `useViewModel`, per ogni metodo presente in `vm.constructor.stateSelectors`, viene creato un wrapper legato allo snapshot `state` corrente: quando `state` cambia, React Compiler invalida e ricalcola il selettore; quando `state` non cambia (es. apertura di una modale locale), la cache del compilatore resta valida.
- **Regola per il futuro**: ogni nuovo metodo sincrono di un ViewModel che legge `this.state` e viene invocato durante il render di una View **deve** essere inserito in `static stateSelectors` (oppure sostituito da un campo derivato esposto direttamente nello `state` immutabile).

### 4.4 `useMemo` e `useCallback` nei nuovi componenti
- Nei nuovi componenti non è più necessario scrivere `useMemo` o `useCallback` al solo scopo di evitare re-render di componenti figli: se ne occupa React Compiler.
- Gli hook `useMemo` e `useCallback` già presenti nel repository restano pienamente compatibili (il compilatore li analizza e li preserva o li sostituisce in modo equivalente) e restano utili quando serve esprimere un vincolo esplicito su dipendenze di `useEffect` o calcoli onerosi con semantica di cache ben precisa.

### 4.5 Impatto su build e bundle
- **Build time**: `npm.cmd run build` aggiunge il passaggio Babel sui soli file React selezionati dal filtro di `reactCompilerPreset()` (circa 8 s su ~155 file React in sviluppo locale; i restanti ~790 moduli restano sul percorso nativo Rolldown/Oxc).
- **Bundle runtime**: aggiunge `react/compiler-runtime` (runtime leggero incluso nel chunk `react` già isolato in [vite.config.js](file:///C:/GitHub_Repositories/Cameos/vite.config.js)) e qualche byte di slot `_c(N)` nei componenti compilati, compensati dall'eliminazione di boilerplate manuale e re-render superflui.
- **Compatibilità test**: nessuna modifica richiesta ai test unitari puri in Node; i test browser con Vite (`scripts/test-carousel-loading.mjs`) eseguono automaticamente il codice compilato reale, garantendo parità con la produzione.

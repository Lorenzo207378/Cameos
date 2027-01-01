# Organizzazione degli stili

`src/index.css`, importato da `src/main.jsx` dopo Bootstrap, carica i 6 fogli globali di base e definisce la struttura dell'applicazione (viewport `100dvh`, scroll nascosto globale, riduzione tipografica tablet, font touch minimo `16px` su input e `.form-control`, `prefers-reduced-motion`).

## Fogli globali (`src/index.css`)

- `common/theme.css`: design token, colori smeraldo/ossidiana, variabili glassmorphism, easing `--ios-ease-spring` e override semantici Bootstrap 5.
- `common/utilities.css`: utilità condivise (`.page`, `.background-color`, `.min-w-0`) e animazione `@keyframes iosPageEnter`.
- `common/elements.css`: card e pannelli glass (`.glass-panel`, `.glass-card`, `.glass-header-fixed`), card collassabili (`.media-collapse-*`), pillole/badge (`.credit-badge`, `.info-pill`, `.count-pill`, `.media-card-upcoming-box`, `.actor-cameo-uncredited-box`) e pulsanti condivisi (`.load-more-btn`, `.back-btn`).
- `common/carouselControls.css`: pulsanti di navigazione caroselli (`--carousel-nav-size`), header vincolati, link titolo carosello con freccia interattiva e track edge-to-edge (`.carousel-edge-track`).
- `common/text.css`: tipografia fluida (`--text-min-size`), troncamento a riga singola (`.text-single-line`), line-clamping multi-riga (`.text-lines`) e titoli/etichette condivise delle card e dei caroselli.
- `common/mediaIconButton.css`: pulsanti icona touch/mobile senza sfondo.

I componenti e le pagine non re-importano questi 6 fogli globali: importano solo il foglio del proprio dominio.

## Fogli di famiglia e di dominio

- `common/moviesAndSeries.css`: layout condiviso (`.main-page`, `.catalog-page`) importato da `Movies.jsx` e `TVSeries.jsx`.
- `common/mediaDetailPage.css`: layout condiviso delle pagine dettaglio (backdrop immersivo, heading e info-section) importato da `MovieDetail.jsx`, `TVSeriesDetail.jsx` e `TVSeriesEpisodeDetail.jsx`.
- `common/confirmDialog.css`: dialog di conferma compatto e opaco (`ConfirmDialog.jsx`).
- `common/FriendAvatar.css`: avatar monogramma e foto utente (`FriendAvatar.jsx`).
- `common/loadingScreen.css`: schermata di caricamento (`LoadingScreen.jsx`).
- `actor/`: `actorDetail.css`, `actorHeader.css`, `actorBiography.css`, `actorCarousels.css` (camei e filmografia unificati).
- `auth/`: `authentication.css`.
- `components/`: `navbar.css`, `reviewSection.css`.
- `media/`: `mediaCard.css`, `mediaCarousel.css`, `mediaCategory.css`, `mediaDetail.css`, `mediaOverview.css`, `mediaPreferencesBar.css`, `mediaProviders.css`, `mediaProvidersSection.css`, `mediaTrailer.css`, `castCarousel.css`, `crewCredits.css`, `trendingMediaCardSlider.css`.
- `pages/`: `splitAccountPages.css` (layout a colonne condiviso, guest card e stati testo di profilo e amici), `profile.css`, `friends.css`, `searchPage.css`, `pageNotFound.css`.
- `profile/`: `profileMediaFilter.css`.
- `tv/`: `tvSeasonsSection.css` (include `.tv-seasons-title`, episodi e selettori stagione).

## Convenzioni

- I valori calcolati dai dati possono restare negli attributi `style`; gli stili statici vanno nei file CSS.
- Non aggiungere fallback ridondanti sulle variabili definite globalmente in `theme.css`, `text.css` o Bootstrap; mantenere i fallback solo per variabili locali/dinamiche calcolate da JavaScript o opzionali (es. `--carousel-page-gutter`, `--text-max-lines`, `--*-navbar-offset`, `safe-area-inset-*`).
- La classe globale `.text-single-line` impone una sola riga con ellissi senza JavaScript; `.text-lines` gestisce il clamping multi-riga.
- I pulsanti dei caroselli usano gli stati CSS nativi `:active`, `:disabled`, `:focus-visible` e hover limitato a `(hover: hover) and (pointer: fine)`.
- Breakpoint standard: mobile fino a `767.98px`, tablet strutturale `768px`–`991.98px`, desktop da `992px`, riduzione tipografica tablet `768px`–`1199.98px` (estesa a `1366px` sui dispositivi touch).

import { getSavedLanguage, resolveLangKey } from './languages.js';

/**
 * Dizionario completo delle stringhe dell'applicazione in Italiano (it) e Inglese (en).
 */
export const translations = {
    it: {
        search: {
            title: 'Risultati della ricerca',
            all: 'Tutti',
            media: 'Film e serie',
            actors: 'Attori',
            directors: 'Registi',
            filterLabel: 'Tipo di ricerca',
            prompt: 'Inserisci un titolo o un nome nella barra e avvia la ricerca.',
            more: 'Altri risultati',
            offlineNotice: 'Sei offline: i risultati mostrano solo i contenuti già salvati sul dispositivo.'
        },
        actor: {
            acting: 'Recitazione',
            popularity: 'Popolarità: {value}',
            age: '{age} anni'
        },
        // Stato Media
        status: {
            released: 'Rilasciato',
            returningSeries: 'In corso',
            ended: 'Conclusa',
            pilot: 'Pilota',
            inProduction: 'In Produzione',
            postProduction: 'Post-Produzione',
            planned: 'Pianificato',
            canceled: 'Cancellato',
            unknown: 'Sconosciuto'
        },

        // Navigazione principale
        nav: {
            brand: 'Cameos',
            main: 'Navigazione principale',
            media: 'Media',
            movies: 'Film',
            tvSeries: 'Serie TV',
            friends: 'Amici',
            searchPlaceholder: 'Cerca film o serie...',
            searchPlaceholderDesktop: 'Cerca film o serie TV...',
            searchAriaLabel: 'Cerca film o serie TV',
            login: 'Log In',
            logout: 'Logout',
            user: 'Utente'
        },

        // Slider / Carosello Superiore di Tendenza
        slider: {
            topOfMonth: '#{rank} DEL MESE',
            seasonsCount: '{count} Stagioni',
            seasonsCountSingle: '{count} Stagione',
            seasonsShort: '{count} Stag.',
            episodesShort: '{count} ep.',
            unknownTitle: 'Titolo',
            fullDetails: 'Dettagli Completi',
            clickToView: 'Clicca per visualizzare',
            plotUpdating: 'Trama in fase di aggiornamento...',
            activeTitleAria: 'Titolo attivo: {title}',
            showPlotAria: 'Mostra la trama di {title}',
            showFrontAria: 'Torna alla copertina di {title}',
            prevTitleAria: 'Titolo precedente: {title}. Clicca per portare al centro',
            nextTitleAria: 'Titolo successivo: {title}. Clicca per portare al centro',
            prevSlide: 'Slide precedente',
            nextSlide: 'Slide successiva',
            goToSlide: 'Vai alla slide {index}',
            carouselAria: 'Carousel titoli in tendenza'
        },

        // Filtri Categorie
        categories: {
            all: 'Tutti',
            sciFi: 'Fantascienza',
            action: 'Azione',
            thriller: 'Thriller',
            drama: 'Dramma',
            adventure: 'Avventura',
            animation: 'Animazione',
            classics: 'Classici',
            crime: 'Crime',
            sciFiFantasy: 'Sci-Fi & Fantasy',
            actionAdventure: 'Azione & Avventura',
            kids: 'Bambini',
            news: 'Notizie',
            reality: 'Reality',
            soap: 'Soap opera',
            talk: 'Talk show',
            warPolitics: 'Guerra & Politica',
            comedy: 'Commedia',
            mystery: 'Mistero',
            upcoming: 'In Arrivo',
            romance: 'Romantico',
            fantasy: 'Fantasy',
            horror: 'Horror',
            sagas: 'Saghe',
            documentary: 'Documentario',
            family: 'Famiglia',
            history: 'Storia',
            music: 'Musica',
            tvMovie: 'Film TV',
            war: 'Guerra',
            western: 'Western'
        },

        // Caroselli & Sezioni Home / Pagine Cataloghi
        carousels: {
            upcomingTitle: 'Titoli in Arrivo & Prossime Uscite',
            upcomingSub: 'Anteprime & Film Più Attesi nel Futuro',
            tvUpcomingTitle: 'Prossime Uscite & Nuove Stagioni',
            tvUpcomingSub: 'Anteprime, Nuove Serie & Grandi Ritorni',
            romanceTitle: 'Sentimenti & Passione',
            romanceSub: 'Commedie Romantiche e Grandi Amori',
            fantasyTitle: 'Mondi Fantastici & Magia',
            fantasySub: 'Avventure Epiche e Creature Mitiche',
            horrorTitle: 'Brivido & Terrore',
            horrorSub: 'Horror, Soprannaturale & Tensione',
            sagasTitle: 'Grandi Saghe & Universi Epici',
            sagasSub: 'I Franchise Più Amati della Storia',
            sciFiTitle: 'Fantascienza & Mondi Futuri',
            sciFiSub: 'Esplorazione Spaziale & Sci-Fi',
            animationTitle: 'Animazione & Grandi Avventure',
            animationSub: 'Capolavori Animati per Tutte le Età',
            adventureTitle: 'Avventura & Esplorazione',
            adventureSub: 'Viaggi Straordinari e Grandi Sfide',
            actionTitle: 'Azione & Adrenalina',
            actionSub: 'Blockbuster e Grandi Emozioni',
            movieComedyTitle: 'Commedie & Risate',
            movieComedySub: 'Umorismo, Brillantezza & Divertimento',
            thrillerTitle: 'Thriller & Suspense',
            thrillerSub: 'Colpi di Scena & Alta Tensione',
            dramaTitle: 'Grandi Capolavori Drammatici',
            dramaSub: "Cinema d'Autore e Storie Intense",
            crimeTitle: 'Crime & Investigazione',
            crimeSub: 'Tensione & Polizieschi Cult',
            warTitle: 'Guerra & Dramma Politico',
            warSub: 'Conflitti Storici & Intrighi Politici',
            tvDramaTitle: 'Serie Drammatiche Più Acclamate',
            tvDramaSub: "Scrittura d'Autore & Personaggi Iconici",
            comedyTitle: 'Sitcom & Serie Comiche',
            comedySub: 'Risate & Camei Brillanti',
            familyTitle: 'Famiglia & Storie Condivise',
            familySub: 'Serie Per Tutta la Famiglia & Legami Autentici',
            kidsTitle: 'Bambini & Giovani Avventure',
            kidsSub: 'Serie Dedicate ai Più Piccoli & Divertimento',
            westernTitle: 'Western & Frontiera',
            westernSub: 'Duelli, Avventure & Storie del Vecchio West',
            soapTitle: 'Soap Opera & Intrighi',
            soapSub: 'Passioni, Segreti & Drammi Quotidiani',
            talkTitle: 'Talk Show & Interviste',
            talkSub: 'Ospiti, Dibattiti & Late Night',
            scrollLeft: 'Scorri a sinistra',
            scrollRight: 'Scorri a destra'
        },

        // Schede Media (MediaCard)
        cards: {
            ratingNotAvailable: 'N/D',
            movieType: 'Film',
            tvType: 'Serie TV',
            detailsUnavailable: 'Dettagli non disponibili',
            cameoBadge: 'Cameo',
            uncredited: 'uncredited',
            upcoming: 'In arrivo'
        },

        // Cast Carousel
        cast: {
            title: 'Cast Principale',
            titleSimple: 'Cast',
            scrollPrevious: 'Scorri indietro cast',
            scrollNext: 'Scorri avanti cast'
        },

        // Cameos Carousel
        cameos: {
            title: 'Camei Presenti',
            scrollPrevious: 'Scorri indietro camei',
            scrollNext: 'Scorri avanti camei'
        },

        // Pagine di Dettaglio (MovieDetail, TVSeriesDetail, SeasonDetail, PersonDetail)
        detail: {
            goBack: 'Torna indietro',
            relatedMedia: 'Potrebbe interessarti anche',
            alsoKnownAs: 'Noto anche come',
            episodePlotLoading: 'Trama dettagliata dell\'episodio in caricamento...',
            loadingEpisodes: 'Caricamento episodi in corso...',
            votes: 'voti',
            voteSingle: 'voto',
            directing: 'Regia',
            writing: 'Sceneggiatura',
            creation: 'Creazione',
            directorsAndWriters: 'Registi & Sceneggiatori',
            creator: 'Creato da',
            creators: 'Creatori',
            statsAndDetails: 'Statistiche & Dettagli',
            technicalSheet: 'Scheda Tecnica Ufficiale',
            originalTitle: 'Titolo Originale',
            releaseDate: 'Data di uscita',
            airingPeriod: 'Periodo di messa in onda',
            runtime: 'Durata',
            seasons: 'Stagioni',
            season: 'Stagione',
            episode: 'Episodio',
            episodes: 'Episodi',
            originalLanguage: 'Lingua originale',
            production: 'Produzione',
            platforms: 'Piattaforme',
            subscription: 'In Abbonamento',
            freeStream: 'Gratuito',
            rent: 'Noleggio',
            buy: 'Acquisto',
            noProvidersAvailable: 'Nessuna piattaforma streaming disponibile in Italia per questo titolo.',
            status: 'Stato',
            budget: 'Budget',
            revenue: 'Incassi',
            notDisclosed: 'Non dichiarato',
            million: 'Milione',
            millions: 'Milioni',
            synopsisTitle: 'Trama',
            showLess: 'Mostra meno',
            readMore: 'Leggi tutto',
            collapse: 'Comprimi',
            expand: 'Espandi',
            overviewUnavailable: 'Trama non disponibile al momento.',
            cameosSectionTitle: 'Camei Presenti',
            seasonsGuideTitle: 'Stagioni & Episodi',
            seasonLabel: 'Stagione {number}',
            episodeLabel: 'Episodio {number}',
            minShort: 'm',
            hoursShort: 'h',
            airedOn: 'Trasmesso il',
            airedLabel: 'In onda:',
            airedOnPrefix: 'In onda: {date}',
            episodeDetails: 'Dettagli Episodio',
            biographyTitle: 'Biografia',
            bioUnavailable: 'Biografia al momento non disponibile.',
            dateOfBirth: 'Data di nascita',
            alive: 'In Vita',
            deceased: 'Deceduto ({year})',
            memorableCameos: 'Camei',
            filmography: 'Filmografia',
            directingAndWriting: 'Regia e Sceneggiatura',
            moviesTab: 'Film',
            tvSeriesTab: 'Serie TV',
            tmdbRatingLabel: 'Valutazione TMDb',
            cameosRatingLabel: 'Valutazione Cameos',
            watchTrailer: 'Guarda il trailer',
            watchSeasonTrailer: 'Guarda il trailer S{number}',
            trailerOffline: 'Connessione assente: il trailer non è disponibile offline.'
        },

        // Barra delle Preferenze (MediaPreferencesBar)
        preferences: {
            addWatchlist: 'Salva in Watchlist',
            inWatchlist: 'In Watchlist',
            addFavorites: 'Aggiungi ai Preferiti',
            inFavorites: 'Nei Preferiti',
            markWatched: 'Segna come Visto',
            watched: 'Già Visto',
            loginNotice: 'Accedi per sincronizzare le tue preferenze su cloud.',
            loginAction: 'Accedi ora',
            syncError: 'Impossibile salvare la preferenza. Riprova.',
            offlineError: 'Sei offline: impossibile aggiornare le preferenze senza connessione.'
        },

        // Sezione Recensioni (ReviewSection)
        reviews: {
            sectionTitle: 'Recensioni della Community',
            writeReviewBtn: 'Scrivi una Recensione',
            noReviewsNotice: "Nessuna recensione presente per quest'opera. Sii il primo a commentare!",
            modalTitle: 'Scrivi una Recensione',
            yourRating: 'Il tuo Voto',
            starsCount: '{count} su 5 stelle',
            halfStarHint: 'clicca una volta per il voto intero o una seconda volta per il mezzo voto, oppure usa le frecce',
            ratingRequired: 'Seleziona un voto da 1 a 5 stelle',
            yourComment: 'Il tuo Commento',
            commentOptionalPlaceholder: 'Il commento è facoltativo',
            loginToRate: 'Accedi per votare',
            cancelBtn: 'Annulla',
            publishBtn: 'Pubblica Recensione',
            publishing: 'Pubblicazione in corso...',
            edit: 'Modifica',
            delete: 'Elimina',
            deleteConfirm: 'Confermi di voler eliminare la recensione?',
            likesCount: '{count} Mi Piace',
            verifiedReview: 'Verificata',
            likeError: 'Impossibile aggiornare il Mi piace.',
            loadError: 'Impossibile caricare le valutazioni.',
            submitError: 'Impossibile pubblicare la recensione. Riprova.',
            offlineError: 'Sei offline: impossibile aggiornare le recensioni senza connessione.'
        },

        // Pagina Social & Amici (Friends)
        social: {
            friendsTab: 'I Tuoi Amici',
            acceptedRequestMsg: 'Hai accettato la richiesta di {name}!',
            rejectedRequestMsg: 'Richiesta rifiutata.',
            cancelledRequestMsg: 'Richiesta annullata.',
            friendRemovedMsg: 'Amico rimosso dalla lista.',
            friendFallback: 'amico',
            receivedRequestsTab: 'Richieste Ricevute',
            sentRequestsTab: 'Richieste Inviate',
            sendRequestBtn: 'Invia Richiesta',
            noFriends: 'Nessun amico trovato',
            noFriendsSub: 'Aggiungi i tuoi amici tramite Username per condividere scoperte ed easter egg!',
            noIncomingRequests: 'Nessuna richiesta in arrivo',
            noPendingRequests: 'Nessuna richiesta in sospeso',
            acceptBtn: 'Accetta',
            declineBtn: 'Rifiuta',
            cancelRequestBtn: 'Annulla richiesta',
            sentOn: 'Inviata: {date}',
            requestSentSuccess: 'Richiesta di amicizia inviata con successo!',
            removeFriend: 'Rimuovi Amico',
            removeFriendConfirm: 'Vuoi rimuovere {name} dalla tua lista amici?',
            viewFriendProfile: 'Apri profilo di {name}',
            unifiedSearchPlaceholder: 'Cerca username...',
            filterFriendsPlaceholder: 'Filtra i tuoi amici...',
            noFilteredFriends: 'Nessun amico corrisponde al filtro.',
            incomingRequestBadge: 'Richiesta ricevuta',
            focusSearchCta: 'Cerca utenti su Cameos',
            searchUsersHeading: 'Cerca utenti',
            offlineNotice: 'Connettività assente: la visualizzazione degli amici, la ricerca utenti e le richieste di amicizia ricevute e inviate non sono disponibili offline.'
        },

        // Pagina Profilo (Profile)
        profile: {
            title: 'Profilo',
            friendsTab: 'Amici',
            loadingFavorites: 'Caricamento preferiti…',
            favoritesError: 'Errore nel caricamento dei preferiti.',
            noFavorites: 'Nessun contenuto nei preferiti.',
            loadingWatchlist: 'Caricamento watchlist…',
            watchlistError: 'Errore nel caricamento della watchlist.',
            noWatchlist: 'Nessun contenuto nella watchlist.',
            notLoggedInTitle: 'Profilo Utente',
            notLoggedInText: 'Non hai effettuato l' + "'" + 'accesso. Accedi o registrati per visualizzare il tuo profilo.',
            loginBtn: 'Log In',
            watchlistTab: 'Watchlist',
            favoritesTab: 'Preferiti',
            watchedTab: 'Watched',
            loadingWatched: 'Caricamento visti…',
            watchedError: 'Errore nel caricamento dei visti.',
            noWatched: 'Nessun contenuto visto.',
            languageSettings: 'Lingua',
            italianLang: 'Italiano (IT)',
            englishLang: 'Inglese (EN)',
            reviewsHeading: 'Recensioni',
            openReviewsCta: 'Le tue recensioni',
            noReviewsYet: 'Nessuna recensione pubblicata.',
            filterLabel: 'Filtra per tipo',
            filterAll: 'Tutti',
            filterMovies: 'Film',
            filterSeries: 'Serie TV',
            filterSeasons: 'Stagioni',
            filterEpisodes: 'Episodi',
            noFilteredMedia: 'Nessun contenuto trovato per il filtro selezionato.'
        },

        // Autenticazione (Authentication)
        auth: {
            loginTitle: 'Accedi a',
            usernamePrompt: 'Scegli uno username per iniziare a condividere camei ed easter egg con la community.',
            usernamePlaceholder: 'Scegli il tuo username',
            rememberMe: 'Ricordami',
            saveAndContinue: 'Salva ed entra',
            loginWithGoogle: 'Accedi con Google',
            googleSuccess: 'Accesso con Google completato!',
            googleUsernameNeeded: 'Accesso Google riuscito! Inserisci uno username valido per completare la configurazione.',
            loginFailed: 'Errore durante il login. Controlla le credenziali.',
            googleClientNotConfigured: 'Login Google diretto non configurato (manca VITE_GOOGLE_CLIENT_ID).',
            popupNotCompleted: 'Accesso Google non completato. Riprova.',
            redirectStorageBlocked: 'Il browser ha bloccato il ripristino della sessione di reindirizzamento Google.',
            usernameRequired: 'Lo username è obbligatorio',
            usernameMinLength: 'Lo username deve contenere almeno 3 caratteri',
            usernameValidationFailed: 'Errore durante la validazione dello username.'
        },

        // Stringhe Comuni & Stati di Sistema
        common: {
            actor: 'Attore',
            role: 'Ruolo',
            seeMore: 'altro',
            seeLess: 'meno',
            loading: 'Caricamento in corso...',
            loadingMore: 'Caricamento in corso...',
            loadMore: 'Load More',
            noMoreItems: 'Tutti i film sono stati caricati',
            mediaCount: '{count} {media}',
            error: 'Si è verificato un errore',
            retry: 'Riprova',
            noResults: 'Nessun risultato trovato',
            close: 'Chiudi',
            notAvailable: 'Non disponibile'
        },

        // Pagina 404 / Route non trovata
        notFound: {
            title: 'Pagina non trovata',
            description: 'L\'indirizzo richiesto non esiste, è stato spostato oppure non è valido.',
            errorDescription: 'Impossibile caricare i dati richiesti. Verifica la connessione e riprova.',
            backHome: 'Torna alla Home'
        }
    },

    en: {
        search: {
            title: 'Search results',
            all: 'All',
            media: 'Movies & series',
            actors: 'Actors',
            directors: 'Directors',
            filterLabel: 'Search category',
            prompt: 'Enter a title or name in the bar and start searching.',
            more: 'More results',
            offlineNotice: 'You are offline: results only show content already saved on this device.'
        },
        actor: {
            acting: 'Acting',
            popularity: 'Popularity: {value}',
            age: '{age} years old'
        },
        // Media Status
        status: {
            released: 'Released',
            returningSeries: 'Returning series',
            ended: 'Ended',
            pilot: 'Pilot',
            inProduction: 'In Production',
            postProduction: 'Post-Production',
            planned: 'Planned',
            canceled: 'Canceled',
            unknown: 'Unknown'
        },

        // Main Navigation
        nav: {
            brand: 'Cameos',
            main: 'Main navigation',
            media: 'Media',
            movies: 'Movies',
            tvSeries: 'TV Series',
            friends: 'Friends',
            searchPlaceholder: 'Search media or series...',
            searchPlaceholderDesktop: 'Search media or TV series...',
            searchAriaLabel: 'Search media or TV series',
            login: 'Log In',
            logout: 'Logout',
            user: 'User'
        },

        // Trending Hero Carousel / Slider
        slider: {
            topOfMonth: '#{rank} OF THE MONTH',
            seasonsCount: '{count} Seasons',
            seasonsCountSingle: '{count} Season',
            seasonsShort: '{count} S.',
            episodesShort: '{count} ep.',
            unknownTitle: 'Title',
            fullDetails: 'Full Details',
            clickToView: 'Click to view',
            plotUpdating: 'Plot being updated...',
            activeTitleAria: 'Active title: {title}',
            showPlotAria: 'Show plot for {title}',
            showFrontAria: 'Return to cover for {title}',
            prevTitleAria: 'Previous title: {title}. Click to focus',
            nextTitleAria: 'Next title: {title}. Click to focus',
            prevSlide: 'Previous slide',
            nextSlide: 'Next slide',
            goToSlide: 'Go to slide {index}',
            carouselAria: 'Trending titles carousel'
        },

        // Category Filters
        categories: {
            all: 'All',
            sciFi: 'Sci-Fi',
            action: 'Action',
            thriller: 'Thriller',
            drama: 'Drama',
            adventure: 'Adventure',
            animation: 'Animation',
            classics: 'Classics',
            crime: 'Crime',
            sciFiFantasy: 'Sci-Fi & Fantasy',
            actionAdventure: 'Action & Adventure',
            kids: 'Kids',
            news: 'News',
            reality: 'Reality',
            soap: 'Soap opera',
            talk: 'Talk show',
            warPolitics: 'War & Politics',
            comedy: 'Comedy',
            mystery: 'Mystery',
            upcoming: 'Coming Soon',
            romance: 'Romance',
            fantasy: 'Fantasy',
            horror: 'Horror',
            sagas: 'Sagas',
            documentary: 'Documentary',
            family: 'Family',
            history: 'History',
            music: 'Music',
            tvMovie: 'TV Movie',
            war: 'War',
            western: 'Western'
        },

        // Carousels & Catalog Sections
        carousels: {
            upcomingTitle: 'Coming Soon & Future Releases',
            upcomingSub: 'Anticipated Premieres & Upcoming Blockbusters',
            tvUpcomingTitle: 'Upcoming Series & New Seasons',
            tvUpcomingSub: 'New Shows, Premieres & Returning Hits',
            romanceTitle: 'Romance & Passion',
            romanceSub: 'Romantic Comedies & Love Stories',
            fantasyTitle: 'Fantasy Worlds & Magic',
            fantasySub: 'Epic Adventures & Mythical Realms',
            horrorTitle: 'Chills & Thrills',
            horrorSub: 'Horror, Supernatural & Suspense',
            sagasTitle: 'Epic Sagas & Franchises',
            sagasSub: 'Beloved Cinematic Universes',
            sciFiTitle: 'Sci-Fi & Future Worlds',
            sciFiSub: 'Space Exploration & Sci-Fi',
            animationTitle: 'Animation & Great Adventures',
            animationSub: 'Animated Masterpieces for All Ages',
            adventureTitle: 'Adventure & Exploration',
            adventureSub: 'Extraordinary Journeys & Epic Quests',
            actionTitle: 'Action & Adrenaline',
            actionSub: 'Blockbusters & Great Emotions',
            movieComedyTitle: 'Comedies & Laughs',
            movieComedySub: 'Humor, Wit & Lighthearted Fun',
            thrillerTitle: 'Thriller & Suspense',
            thrillerSub: 'Plot Twists & High Tension',
            dramaTitle: 'Dramatic Masterpieces',
            dramaSub: 'Art Cinema & Intense Stories',
            crimeTitle: 'Crime & Investigation',
            crimeSub: 'Suspense & Cult Crime',
            warTitle: 'War & Political Dramas',
            warSub: 'Historical Conflicts & Political Intrigue',
            tvDramaTitle: 'Most Acclaimed Drama Series',
            tvDramaSub: 'Authorial Writing & Iconic Characters',
            comedyTitle: 'Sitcoms & Comedy Series',
            comedySub: 'Laughter & Brilliant Cameos',
            familyTitle: 'Family & Shared Stories',
            familySub: 'Heartwarming Series for the Whole Family',
            kidsTitle: 'Kids & Young Adventures',
            kidsSub: 'Fun & Animated Adventures for Younger Viewers',
            westernTitle: 'Western & Frontier',
            westernSub: 'Duels, Outlaws & Tales of the Old West',
            soapTitle: 'Soap Operas & Intrigue',
            soapSub: 'Passions, Secrets & Daily Dramas',
            talkTitle: 'Talk Shows & Interviews',
            talkSub: 'Guests, Panels & Late Night',
            scrollLeft: 'Scroll left',
            scrollRight: 'Scroll right'
        },

        // Media Cards
        cards: {
            ratingNotAvailable: 'N/A',
            movieType: 'Movie',
            tvType: 'TV Series',
            detailsUnavailable: 'Details unavailable',
            cameoBadge: 'Cameo',
            uncredited: 'uncredited',
            upcoming: 'Coming soon'
        },

        // Cast Carousel
        cast: {
            title: 'Main Cast',
            titleSimple: 'Cast',
            scrollPrevious: 'Scroll cast backward',
            scrollNext: 'Scroll cast forward'
        },

        // Cameos Carousel
        cameos: {
            title: 'Cameos Present',
            scrollPrevious: 'Scroll previous cameos',
            scrollNext: 'Scroll next cameos'
        },

        // Detail Pages
        detail: {
            goBack: 'Go back',
            relatedMedia: 'You might also like',
            alsoKnownAs: 'Also known as',
            episodePlotLoading: 'Detailed episode plot loading...',
            loadingEpisodes: 'Loading episodes...',
            votes: 'votes',
            voteSingle: 'vote',
            directing: 'Director',
            writing: 'Screenplay',
            creation: 'Creation',
            directorsAndWriters: 'Directors & Writers',
            creator: 'Created by',
            creators: 'Creators',
            statsAndDetails: 'Stats & Details',
            technicalSheet: 'Official Technical Sheet',
            originalTitle: 'Original Title',
            releaseDate: 'Release date',
            airingPeriod: 'Airing period',
            runtime: 'Runtime',
            seasons: 'Seasons',
            season: 'Season',
            episode: 'Episode',
            episodes: 'Episodes',
            originalLanguage: 'Original language',
            production: 'Production',
            platforms: 'Platforms',
            subscription: 'Subscription',
            freeStream: 'Free',
            rent: 'Rent',
            buy: 'Buy',
            noProvidersAvailable: 'No streaming platforms currently available in Italy for this title.',
            status: 'Status',
            budget: 'Budget',
            revenue: 'Revenue',
            notDisclosed: 'Not disclosed',
            million: 'Million',
            millions: 'Million',
            synopsisTitle: 'Overview',
            showLess: 'Show less',
            readMore: 'Read more',
            collapse: 'Collapse',
            expand: 'Expand',
            overviewUnavailable: 'Overview not currently available.',
            cameosSectionTitle: 'Cameos & Easter Eggs in this Title',
            seasonsGuideTitle: 'Seasons & Episodes',
            seasonLabel: 'Season {number}',
            episodeLabel: 'Episode {number}',
            minShort: 'm',
            hoursShort: 'h',
            airedOn: 'Aired on',
            airedLabel: 'Aired on:',
            airedOnPrefix: 'Aired on: {date}',
            episodeDetails: 'Episode Details',
            biographyTitle: 'Biography',
            bioUnavailable: 'Biography not currently available.',
            dateOfBirth: 'Date of birth',
            alive: 'Alive',
            deceased: 'Deceased ({year})',
            memorableCameos: 'Cameos',
            filmography: 'Filmography',
            directingAndWriting: 'Directing & Writing',
            moviesTab: 'Movies',
            tvSeriesTab: 'TV Series',
            tmdbRatingLabel: 'TMDb Rating',
            cameosRatingLabel: 'Cameos Rating',
            watchTrailer: 'Watch trailer',
            watchSeasonTrailer: 'Watch trailer S{number}',
            trailerOffline: 'No internet connection: trailer playback is unavailable offline.'
        },

        // Preferences Bar
        preferences: {
            addWatchlist: 'Add to Watchlist',
            inWatchlist: 'In Watchlist',
            addFavorites: 'Add to Favorites',
            inFavorites: 'In Favorites',
            markWatched: 'Mark as Watched',
            watched: 'Watched',
            loginNotice: 'Sign in to sync your preferences to the cloud.',
            loginAction: 'Sign in',
            syncError: 'Could not save your preference. Please try again.',
            offlineError: 'You are offline: preferences cannot be updated without an internet connection.'
        },

        // Reviews Section
        reviews: {
            sectionTitle: 'Community Reviews',
            writeReviewBtn: 'Write a Review',
            noReviewsNotice: 'No reviews for this title yet. Be the first to comment!',
            modalTitle: 'Write a Review',
            yourRating: 'Your Rating',
            starsCount: '{count} out of 5 stars',
            halfStarHint: 'click once for a full star or twice for a half star, or use arrow keys',
            ratingRequired: 'Select a rating from 1 to 5 stars',
            yourComment: 'Your Comment',
            commentOptionalPlaceholder: 'Comment (optional)',
            loginToRate: 'Sign in to rate',
            cancelBtn: 'Cancel',
            publishBtn: 'Post Review',
            publishing: 'Posting review...',
            edit: 'Edit',
            delete: 'Delete',
            deleteConfirm: 'Are you sure you want to delete this review?',
            likesCount: '{count} Likes',
            verifiedReview: 'Verified',
            likeError: 'Could not update like.',
            loadError: 'Could not load ratings.',
            submitError: 'Could not publish review. Please try again.',
            offlineError: 'You are offline: cannot update reviews without a connection.'
        },

        // Social & Friends
        social: {
            friendsTab: 'Your Friends',
            acceptedRequestMsg: 'You accepted {name}\'s request!',
            rejectedRequestMsg: 'Request declined.',
            cancelledRequestMsg: 'Request cancelled.',
            friendRemovedMsg: 'Friend removed from list.',
            friendFallback: 'friend',
            receivedRequestsTab: 'Received Requests',
            sentRequestsTab: 'Sent Requests',
            sendRequestBtn: 'Send Request',
            noFriends: 'No friends found',
            noFriendsSub: 'Add friends via UID or Username to share discoveries and easter eggs!',
            noIncomingRequests: 'No incoming requests',
            noPendingRequests: 'No pending requests',
            acceptBtn: 'Accept',
            declineBtn: 'Decline',
            cancelRequestBtn: 'Cancel request',
            sentOn: 'Sent: {date}',
            requestSentSuccess: 'Friend request sent successfully!',
            removeFriend: 'Remove Friend',
            removeFriendConfirm: 'Are you sure you want to remove {name} from your friends list?',
            viewFriendProfile: 'Open {name}\'s profile',
            unifiedSearchPlaceholder: 'Search username...',
            filterFriendsPlaceholder: 'Filter your friends...',
            noFilteredFriends: 'No friends match your filter.',
            incomingRequestBadge: 'Request received',
            focusSearchCta: 'Search users on Cameos',
            searchUsersHeading: 'Search users',
            offlineNotice: 'No internet connection: viewing friends, searching users, and incoming/outgoing friend requests are unavailable offline.'
        },

        // Profile Page
        profile: {
            title: 'Profile',
            friendsTab: 'Friends',
            loadingFavorites: 'Loading favorites…',
            favoritesError: 'Error loading favorites.',
            noFavorites: 'No media in favorites.',
            loadingWatchlist: 'Loading watchlist…',
            watchlistError: 'Error loading watchlist.',
            noWatchlist: 'No media in watchlist.',
            notLoggedInTitle: 'User Profile',
            notLoggedInText: 'You are not logged in. Please log in or register to view your profile.',
            loginBtn: 'Log In',
            watchlistTab: 'Watchlist',
            favoritesTab: 'Favorites',
            watchedTab: 'Watched',
            loadingWatched: 'Loading watched…',
            watchedError: 'Error loading watched.',
            noWatched: 'No watched media.',
            languageSettings: 'Language',
            italianLang: 'Italian (IT)',
            englishLang: 'English (EN)',
            reviewsHeading: 'Reviews',
            openReviewsCta: 'Your reviews',
            noReviewsYet: 'No reviews published yet.',
            filterLabel: 'Filter by type',
            filterAll: 'All',
            filterMovies: 'Movies',
            filterSeries: 'TV Series',
            filterSeasons: 'Seasons',
            filterEpisodes: 'Episodes',
            noFilteredMedia: 'No items match the selected filter.'
        },

        // Authentication Page
        auth: {
            loginTitle: 'Log In to',
            usernamePrompt: 'Choose a username to start sharing cameos and easter eggs with the community.',
            usernamePlaceholder: 'Choose your username',
            rememberMe: 'Remember me',
            saveAndContinue: 'Save and continue',
            loginWithGoogle: 'Log In with Google',
            googleSuccess: 'Google login successful!',
            googleUsernameNeeded: 'Google login completed! Please enter a valid username to finish setup.',
            loginFailed: 'Login failed. Please check your credentials.',
            googleClientNotConfigured: 'Direct Google login is not configured (missing VITE_GOOGLE_CLIENT_ID).',
            popupNotCompleted: 'Google login did not complete. Please try again.',
            redirectStorageBlocked: 'Your browser blocked restoring the Google redirect session.',
            usernameRequired: 'Username is required',
            usernameMinLength: 'Username must be at least 3 characters',
            usernameValidationFailed: 'Error validating username.'
        },

        // Common & System Strings
        common: {
            actor: 'Actor',
            role: 'Role',
            seeMore: 'more',
            seeLess: 'less',
            loading: 'Loading...',
            loadingMore: 'Loading...',
            loadMore: 'Load More',
            noMoreItems: 'All media have been loaded',
            mediaCount: '{count} {media}',
            error: 'An error occurred',
            retry: 'Retry',
            noResults: 'No results found',
            close: 'Close',
            notAvailable: 'Not available'
        },

        // 404 / Page not found
        notFound: {
            title: 'Page not found',
            description: 'The requested address does not exist, has been moved, or is invalid.',
            errorDescription: 'Unable to load the requested data. Check your connection and try again.',
            backHome: 'Back to Home'
        }
    }
};

/**
 * Risolve una chiave con notazione a punto all'interno di un singolo dizionario lingua.
 * Funzione interna: non applica fallback verso altre lingue.
 * @param {Record<string, any>} dictionary
 * @param {string} path
 * @returns {string|undefined}
 */
function lookupTranslation(dictionary, path) {
    /** @type {any} */
    let current = dictionary;
    for (const part of String(path).split('.')) {
        if (current && typeof current === 'object' && Object.hasOwn(current, part)) {
            current = current[part];
        } else {
            return undefined;
        }
    }
    return typeof current === 'string' ? current : undefined;
}

/**
 * Interpolates named values in a translated string without interpreting replacement tokens.
 * Unknown placeholders remain intact so missing values are visible during development.
 * @param {string} text
 * @param {Object<string, *>} [params={}]
 * @returns {string}
 */
export function formatTranslation(text, params = {}) {
    return text.replace(/\{(\w+)}/g, (placeholder, key) =>
        Object.hasOwn(params, key) ? String(params[key] ?? '') : placeholder
    );
}

/**
 * Unico entry point di traduzione per UI e moduli di dominio.
 * Cerca esclusivamente nel dizionario della lingua attiva (nessun fallback cross-lingua verso l'italiano).
 * Se `lang` è omesso, utilizza la lingua attiva salvata (`getSavedLanguage()`).
 * @param {string} path - Percorso con notazione a punto (es. 'nav.media')
 * @param {string} [lang]
 * @param {Object<string, *>|null} [params=null] - Eventuali parametri di interpolazione { count: 3 }
 * @param {string} [fallback=''] - Testo di fallback esplicito se la chiave non esiste nella lingua richiesta
 * @returns {string}
 */
export function translate(path, lang = undefined, params = null, fallback = '') {
    if (!path) return fallback;

    const activeLang = resolveLangKey(lang || getSavedLanguage());
    const result = lookupTranslation(translations[activeLang], path) || fallback || path;

    if (params && typeof params === 'object') {
        return formatTranslation(result, params);
    }

    return result;
}

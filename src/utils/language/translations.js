import { DEFAULT_LANGUAGE_KEY, resolveLangKey } from './languages.js';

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
            changeLanguage: 'Cambia lingua',
            switchToEnglish: 'Passa all\'Inglese',
            switchToItalian: 'Passa all\'Italiano',
            movies: 'Film',
            tvSeries: 'Serie TV',
            profile: 'Profilo',
            friends: 'Amici',
            searchPlaceholder: 'Cerca film o serie...',
            searchPlaceholderDesktop: 'Cerca film o serie TV...',
            searchAriaLabel: 'Cerca film o serie TV',
            login: 'Log In',
            logout: 'Logout',
            signUp: 'Registrati',
            user: 'Utente'
        },

        // Slider / Carosello Superiore di Tendenza
        slider: {
            topOfMonth: '#{rank} DEL MESE',
            seasonsCount: '{count} Stagioni',
            seasonsCountSingle: '{count} Stagione',
            seasonsShort: '{count} Stag.',
            episodesShort: '{count} ep.',
            cameoDetected: 'Cameo detected',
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
            showAllMovies: 'Mostra tutti i film',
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
            guestStarsTag: 'Guest Star & Crossover',
            cameoTvTitle: 'Camei e Star nelle Serie TV',
            viewAllCameos: 'Vedi tutti i camei ({count})',
            viewAll: 'Vedi tutti ({count})',
            fansVoice: 'La Voce dei Fan',
            reviewsAndRatings: 'Recensioni e Valutazioni dal Pubblico',
            writeReview: 'Scrivi una Recensione',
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
            specialCameo: 'Cameo Speciale',
            easterEgg: 'Easter Egg',
            inTheRoleOf: 'Nel ruolo di:',
            appearance: 'Apparizione:',
            uncredited: 'uncredited',
            upcoming: 'In arrivo'
        },

        // Cast Carousel
        cast: {
            title: 'Cast Principale',
            titleSimple: 'Cast',
            subtitle: 'Interpreti e Personaggi',
            scrollPrevious: 'Scorri indietro cast',
            scrollNext: 'Scorri avanti cast',
            noCastMembers: 'Nessun membro del cast registrato.'
        },

        // Cameos Carousel
        cameos: {
            title: 'Camei Presenti',
            subtitle: 'Apparizioni Speciali e Curiosità',
            scrollPrevious: 'Scorri indietro camei',
            scrollNext: 'Scorri avanti camei',
            noCameos: 'Nessun cameo speciale segnalato per questa opera.'
        },

        // Pagine di Dettaglio (MovieDetail, TVSeriesDetail, SeasonDetail, PersonDetail)
        detail: {
            goBack: 'Torna indietro',
            relatedMedia: 'Potrebbe interessarti anche',
            alsoKnownAs: 'Noto anche come',
            backToSeries: 'Torna alla serie',
            seriesIdLabel: 'Serie ID: {id}',
            seasonOverviewFallback: 'Tutti gli episodi e i camei speciali della stagione {number} di {name}.',
            seasonCameosTitle: 'Camei & Guest Star in questa Stagione',
            fullEpisodeList: 'Elenco Completo',
            episodePlotLoading: 'Trama dettagliata dell\'episodio in caricamento...',
            loadingEpisodes: 'Caricamento episodi in corso...',
            runtimeMinutes: 'Durata: {runtime} min',
            guestStarCameoLabel: 'Guest Star / Cameo:',
            rating: 'Valutazione',
            votes: 'voti',
            voteSingle: 'voto',
            directing: 'Regia',
            directors: 'Registi',
            writing: 'Sceneggiatura',
            creation: 'Creazione',
            writers: 'Sceneggiatori',
            directorsAndWriters: 'Registi & Sceneggiatori',
            creator: 'Creato da',
            creators: 'Creatori',
            genre: 'Genere',
            statsAndDetails: 'Statistiche & Dettagli',
            technicalSheet: 'Scheda Tecnica Ufficiale',
            originalTitle: 'Titolo Originale',
            releaseDate: 'Data di uscita',
            firstAirDate: 'Prima TV',
            airingPeriod: 'Periodo di messa in onda',
            lastAirDate: 'Ultima TV',
            runtime: 'Durata',
            seasons: 'Stagioni',
            season: 'Stagione',
            episode: 'Episodio',
            episodes: 'Episodi',
            originalLanguage: 'Lingua originale',
            production: 'Produzione',
            platforms: 'Piattaforme',
            providersTitle: 'Dove Guardarlo',
            providersSubtitle: 'Disponibilità streaming in Italia',
            subscription: 'In Abbonamento',
            freeStream: 'Gratuito',
            rent: 'Noleggio',
            buy: 'Acquisto',
            noProvidersAvailable: 'Nessuna piattaforma streaming disponibile in Italia per questo titolo.',
            justWatchNotice: 'Dati forniti da JustWatch',
            viewAllOptions: 'Vedi tutte le opzioni',
            status: 'Stato',
            budget: 'Budget',
            revenue: 'Incassi',
            notDisclosed: 'Non dichiarato',
            millions: 'Milioni',
            synopsisTitle: 'Trama',
            showLess: 'Mostra meno',
            readMore: 'Leggi tutto',
            collapse: 'Comprimi',
            expand: 'Espandi',
            overviewUnavailable: 'Trama non disponibile al momento.',
            cameosSectionTitle: 'Camei Presenti',
            noCameosReported: 'Nessun cameo speciale segnalato per questa opera.',
            submitCameo: 'Segnala un Cameo',
            seasonsGuideTitle: 'Stagioni & Episodi',
            seasonLabel: 'Stagione {number}',
            episodeLabel: 'Episodio {number}',
            minutes: 'Minuti',
            minShort: 'm',
            hoursShort: 'h',
            airedOn: 'Trasmesso il',
            airedLabel: 'In onda:',
            airedOnPrefix: 'In onda: {date}',
            episodeDetails: 'Dettagli Episodio',
            biographyTitle: 'Biografia',
            bioUnavailable: 'Biografia al momento non disponibile.',
            placeOfBirth: 'Luogo di nascita',
            dateOfBirth: 'Data di nascita',
            alive: 'In Vita',
            deceased: 'Deceduto ({year})',
            knownFor: 'Conosciuto per',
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
            like: 'Like',
            removeFavorites: 'Rimuovi dai Preferiti',
            removeWatchlist: 'Rimuovi dalla Watchlist',
            watchedShort: 'Visto',
            markWatchedShort: 'Segna visto',
            liked: 'Mi piace',
            addWatchlist: 'Salva in Watchlist',
            inWatchlist: 'In Watchlist',
            addFavorites: 'Aggiungi ai Preferiti',
            inFavorites: 'Nei Preferiti',
            markWatched: 'Segna come Visto',
            watched: 'Già Visto',
            writeReview: 'Scrivi Recensione',
            loginPrompt: 'Effettua il login per sincronizzare le tue preferenze su cloud. Vuoi accedere ora?',
            loginNotice: 'Accedi per sincronizzare le tue preferenze su cloud.',
            loginAction: 'Accedi ora',
            syncError: 'Impossibile salvare la preferenza. Riprova.'
        },

        // Sezione Recensioni (ReviewSection)
        reviews: {
            sectionTitle: 'Recensioni della Community',
            seasonReviewsTitle: 'Recensioni per Stagione {number}',
            writeReviewBtn: 'Scrivi una Recensione',
            noReviewsNotice: "Nessuna recensione presente per quest'opera. Sii il primo a commentare!",
            modalTitle: 'Scrivi una Recensione',
            yourRating: 'Il tuo Voto',
            starsCount: '{count} su 5 stelle',
            halfStarHint: 'clicca una volta per il voto intero o una seconda volta per il mezzo voto, oppure usa le frecce',
            ratingRequired: 'Seleziona un voto da 1 a 5 stelle',
            yourComment: 'Il tuo Commento',
            commentPlaceholder: 'Condividi le tue opinioni su trama, regia e i camei presenti...',
            commentOptionalPlaceholder: 'Il commento è facoltativo',
            loginToRate: 'Accedi per votare',
            charMinNotice: 'Scrivi almeno 5 caratteri per inviare la recensione',
            cancelBtn: 'Annulla',
            publishBtn: 'Pubblica Recensione',
            publishing: 'Pubblicazione in corso...',
            anonymousUser: 'Utente Anonimo',
            reviewerBadge: 'Recensore Cameos',
            edit: 'Modifica',
            delete: 'Elimina',
            deleteConfirm: 'Confermi di voler eliminare la recensione?',
            likesCount: '{count} Mi Piace',
            verifiedReview: 'Verificata',
            likeError: 'Impossibile aggiornare il Mi piace.',
            loadError: 'Impossibile caricare le valutazioni.',
            submitError: 'Impossibile pubblicare la recensione. Riprova.'
        },

        // Pagina Social & Amici (Friends)
        social: {
            friendsTab: 'I Tuoi Amici',
            newFriendBadge: 'Nuovo Amico',
            acceptedRequestMsg: 'Hai accettato la richiesta di {name}!',
            rejectedRequestMsg: 'Richiesta rifiutata.',
            cancelledRequestMsg: 'Richiesta annullata.',
            friendRemovedMsg: 'Amico rimosso dalla lista.',
            friendFallback: 'amico',
            socialRulesTitle: 'Tracciabilità & Regole Sociali',
            guideRule1: '• Le richieste pending evitano invii duplicati allo stesso utente.',
            guideRule2: '• Non è possibile inviare richieste di amicizia a se stessi.',
            guideRule3: '• Quando una richiesta viene accettata, l\'ID viene salvato in lista amici Firestore.',
            guideRule4: '• Funzionamento offline supportato con coda di sincronizzazione automatica.',
            receivedRequestsTab: 'Richieste Ricevute',
            sentRequestsTab: 'Richieste Inviate',
            notificationsTab: 'Notifiche',
            addFriendCardTitle: 'Aggiungi Amico',
            addFriendInputPlaceholder: 'Cerca username...',
            sendRequestBtn: 'Invia Richiesta',
            noFriends: 'Nessun amico trovato',
            noFriendsSub: 'Aggiungi i tuoi amici tramite Username per condividere scoperte ed easter egg!',
            noIncomingRequests: 'Nessuna richiesta in arrivo',
            noPendingRequests: 'Nessuna richiesta in sospeso',
            noNotifications: 'Nessuna nuova notifica',
            acceptBtn: 'Accetta',
            declineBtn: 'Rifiuta',
            cancelRequestBtn: 'Annulla richiesta',
            mutualCameos: 'Camei in comune: {count}',
            sentOn: 'Inviata: {date}',
            alreadyFriendError: 'Questo utente fa già parte della tua lista amici!',
            requestAlreadySentError: 'Hai già inviato una richiesta a questo utente!',
            requestSentSuccess: 'Richiesta di amicizia inviata con successo!',
            requestAcceptedAndFriendsMsg: 'Richiesta accettata: ora siete amici!',
            cannotAddSelfError: 'Non puoi inviare una richiesta a te stesso.',
            removeFriend: 'Rimuovi Amico',
            removeFriendConfirm: 'Vuoi rimuovere {name} dalla tua lista amici?',
            removeFriendUnavailable: "La rimozione dell'amicizia non è disponibile in questa schermata.",
            viewFriendProfile: 'Apri profilo di {name}',
            unifiedSearchPlaceholder: 'Filtra amici o cerca nuovi utenti...',
            searchUsersButton: 'Cerca',
            focusSearchCta: 'Cerca utenti su Cameos',
            searchUsersHeading: 'Cerca utenti',
            searchUsersPlaceholder: 'Qui esegui la ricerca degli utenti',
            premiereInviteBadge: 'INVITO',
            offlineNotice: 'Connettività assente: la visualizzazione degli amici, la ricerca utenti e le richieste di amicizia ricevute e inviate non sono disponibili offline.'
        },

        // Pagina Profilo (Profile)
        profile: {
            title: 'Profilo',
            friendsTab: 'Amici',
            loadingFavorites: 'Caricamento preferiti…',
            favoritesError: 'Errore nel caricamento dei preferiti.',
            noFavorites: 'Nessun contenuto nei preferiti.',
            loadingVoted: 'Caricamento voti…',
            votedError: 'Errore nel caricamento dei voti.',
            noVoted: 'Nessun voto registrato.',
            votedSeries: 'Serie votate',
            votedEpisodes: 'Episodi votati',
            noVotedSeries: 'Nessuna serie votata.',
            noVotedEpisodes: 'Nessun episodio votato.',
            loadingWatchlist: 'Caricamento watchlist…',
            watchlistError: 'Errore nel caricamento della watchlist.',
            noWatchlist: 'Nessun contenuto nella watchlist.',
            notLoggedInTitle: 'Profilo Utente',
            notLoggedInText: 'Non hai effettuato l' + "'" + 'accesso. Accedi o registrati per visualizzare il tuo profilo.',
            loginBtn: 'Log In',
            signupBtn: 'Registrati',
            friendsCount: 'Amici: {count}',
            watchlistCount: 'Watchlist: {count}',
            favoritesCount: 'Preferiti: {count}',
            watchedCount: 'Visti: {count}',
            reviewsCount: 'Recensioni: {count}',
            watchlistTab: 'Watchlist',
            favoritesTab: 'Preferiti',
            watchedTab: 'Watched',
            votedTab: 'Votati',
            loadingWatched: 'Caricamento visti…',
            watchedError: 'Errore nel caricamento dei visti.',
            noWatched: 'Nessun contenuto visto.',
            languageSettings: 'Lingua',
            selectLanguage: 'Seleziona Lingua',
            italianLang: 'Italiano (IT)',
            englishLang: 'Inglese (EN)',
            visitorBadge: 'Modalità visitatore',
            friendsTopPrefix: 'Hai',
            friendsTopSuffix: 'amici',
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
            loginTitle: 'Accedi a Cameos',
            signupTitle: 'Crea un Account',
            usernameRequiredTitle: 'Completa il Tuo Profilo',
            usernamePrompt: 'Scegli uno username per iniziare a condividere camei ed easter egg con la community.',
            emailLabel: 'Email',
            emailPlaceholder: 'nome@esempio.it',
            passwordLabel: 'Password',
            passwordPlaceholder: 'Inserisci la tua password',
            usernameLabel: 'Username',
            usernamePlaceholder: 'Scegli il tuo username',
            rememberMe: 'Ricordami',
            loginSubmit: 'Accedi',
            signupSubmit: 'Registrati',
            saveAndContinue: 'Salva ed entra',
            orWith: 'Oppure con',
            loginWithGoogle: 'Accedi con Google',
            noAccountPrompt: 'Non hai ancora un account?',
            hasAccountPrompt: 'Hai già un account?',
            goToSignup: 'Registrati ora',
            goToLogin: 'Accedi qui',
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
            noOverview: 'Nessuna descrizione disponibile.',
            rating: 'Voto',
            resultsCount: 'risultati',
            loading: 'Caricamento in corso...',
            loadingMore: 'Caricamento in corso...',
            loadMore: 'Load More',
            noMoreItems: 'Tutti i film sono stati caricati',
            back: 'Indietro',
            backToFilms: 'Torna ai Film',
            backToSeries: 'Torna alle Serie',
            allCategoryFilms: 'Tutti i film della categoria',
            allCategorySeries: 'Tutte le serie della categoria',
            mediaCount: '{count} {media}',
            error: 'Si è verificato un errore',
            retry: 'Riprova',
            noResults: 'Nessun risultato trovato',
            save: 'Salva',
            cancel: 'Annulla',
            confirm: 'Conferma',
            close: 'Chiudi',
            delete: 'Elimina',
            edit: 'Modifica',
            unknown: 'Sconosciuto',
            notAvailable: 'Non disponibile',
            offlineNotice: 'Sei offline. Alcune informazioni potrebbero essere memorizzate localmente.'
        },

        // Pagina 404 / Route non trovata
        notFound: {
            badge: 'Errore 404',
            title: 'Pagina non trovata',
            description: 'L\'indirizzo richiesto non esiste, è stato spostato oppure non è valido.',
            errorDescription: 'Impossibile caricare i dati richiesti. Verifica la connessione e riprova.',
            backHome: 'Torna alla Home'
        },

        // Sezione TV e Catalogo
        tv: {
            tmdbCatalog: 'Catalogo TMDB',
            series: 'Serie TV',
            searchPlaceholder: 'Cerca una serie TV…',
            allGenres: 'Tutti i generi',
            modesCatalog: 'Catalogo',
            modesTrending: 'Tendenze',
            modesSearch: 'Ricerca',
            loadingEpisode: 'Caricamento episodio…',
            loadingDetails: 'Caricamento dettagli…',
            loginRequiredFavorites: 'Devi essere registrato per aggiungere questa serie ai preferiti.',
            loginRequiredWatchlist: 'Devi essere registrato per aggiungere questa serie alla watchlist.',
            loginRequiredVote: 'Devi essere registrato per assegnare un voto alla serie.',
            yourVote: 'Il tuo voto:',
            noSeasons: 'Nessuna stagione disponibile.'
        },

        meta: {
            langCode: 'it'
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
            changeLanguage: 'Change language',
            switchToEnglish: 'Switch to English',
            switchToItalian: 'Switch to Italian',
            movies: 'Movies',
            tvSeries: 'TV Series',
            profile: 'Profile',
            friends: 'Friends',
            searchPlaceholder: 'Search media or series...',
            searchPlaceholderDesktop: 'Search media or TV series...',
            searchAriaLabel: 'Search media or TV series',
            login: 'Log In',
            logout: 'Logout',
            signUp: 'Sign Up',
            user: 'User'
        },

        // Trending Hero Carousel / Slider
        slider: {
            topOfMonth: '#{rank} OF THE MONTH',
            seasonsCount: '{count} Seasons',
            seasonsCountSingle: '{count} Season',
            seasonsShort: '{count} S.',
            episodesShort: '{count} ep.',
            cameoDetected: 'Cameo detected',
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
            showAllMovies: 'Show all movies',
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
            guestStarsTag: 'Guest Stars & Crossovers',
            cameoTvTitle: 'Cameos and Stars in TV Series',
            viewAllCameos: 'View all cameos ({count})',
            viewAll: 'View all ({count})',
            fansVoice: "Fans' Voice",
            reviewsAndRatings: 'Reviews and Audience Ratings',
            writeReview: 'Write a Review',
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
            specialCameo: 'Special Cameo',
            easterEgg: 'Easter Egg',
            inTheRoleOf: 'In the role of:',
            appearance: 'Appearance:',
            uncredited: 'uncredited',
            upcoming: 'Coming soon'
        },

        // Cast Carousel
        cast: {
            title: 'Main Cast',
            titleSimple: 'Cast',
            subtitle: 'Cast & Characters',
            scrollPrevious: 'Scroll cast backward',
            scrollNext: 'Scroll cast forward',
            noCastMembers: 'No cast members registered.'
        },

        // Cameos Carousel
        cameos: {
            title: 'Cameos Present',
            subtitle: 'Special Appearances & Trivia',
            scrollPrevious: 'Scroll previous cameos',
            scrollNext: 'Scroll next cameos',
            noCameos: 'No special cameos reported for this title.'
        },

        // Detail Pages
        detail: {
            goBack: 'Go back',
            relatedMedia: 'You might also like',
            alsoKnownAs: 'Also known as',
            backToSeries: 'Back to series',
            seriesIdLabel: 'Series ID: {id}',
            seasonOverviewFallback: 'All episodes and special cameos of season {number} of {name}.',
            seasonCameosTitle: 'Cameos & Guest Stars in this Season',
            fullEpisodeList: 'Full List',
            episodePlotLoading: 'Detailed episode plot loading...',
            loadingEpisodes: 'Loading episodes...',
            runtimeMinutes: 'Runtime: {runtime} min',
            guestStarCameoLabel: 'Guest Star / Cameo:',
            rating: 'Rating',
            votes: 'votes',
            voteSingle: 'vote',
            directing: 'Director',
            directors: 'Directors',
            writing: 'Screenplay',
            creation: 'Creation',
            writers: 'Screenwriters',
            directorsAndWriters: 'Directors & Writers',
            creator: 'Created by',
            creators: 'Creators',
            genre: 'Genre',
            statsAndDetails: 'Stats & Details',
            technicalSheet: 'Official Technical Sheet',
            originalTitle: 'Original Title',
            releaseDate: 'Release date',
            firstAirDate: 'First Aired',
            airingPeriod: 'Airing period',
            lastAirDate: 'Last Aired',
            runtime: 'Runtime',
            seasons: 'Seasons',
            season: 'Season',
            episode: 'Episode',
            episodes: 'Episodes',
            originalLanguage: 'Original language',
            production: 'Production',
            platforms: 'Platforms',
            providersTitle: 'Where to Watch',
            providersSubtitle: 'Streaming availability in Italy',
            subscription: 'Subscription',
            freeStream: 'Free',
            rent: 'Rent',
            buy: 'Buy',
            noProvidersAvailable: 'No streaming platforms currently available in Italy for this title.',
            justWatchNotice: 'Data provided by JustWatch',
            viewAllOptions: 'View all options',
            status: 'Status',
            budget: 'Budget',
            revenue: 'Revenue',
            notDisclosed: 'Not disclosed',
            millions: 'Million',
            synopsisTitle: 'Overview',
            showLess: 'Show less',
            readMore: 'Read more',
            collapse: 'Collapse',
            expand: 'Expand',
            overviewUnavailable: 'Overview not currently available.',
            cameosSectionTitle: 'Cameos & Easter Eggs in this Title',
            noCameosReported: 'No special cameos reported for this title.',
            submitCameo: 'Submit a Cameo',
            seasonsGuideTitle: 'Seasons & Episodes',
            seasonLabel: 'Season {number}',
            episodeLabel: 'Episode {number}',
            minutes: 'Minutes',
            minShort: 'm',
            hoursShort: 'h',
            airedOn: 'Aired on',
            airedLabel: 'Aired on:',
            airedOnPrefix: 'Aired on: {date}',
            episodeDetails: 'Episode Details',
            biographyTitle: 'Biography',
            bioUnavailable: 'Biography not currently available.',
            placeOfBirth: 'Place of birth',
            dateOfBirth: 'Date of birth',
            alive: 'Alive',
            deceased: 'Deceased ({year})',
            knownFor: 'Known for',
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
            like: 'Like',
            removeFavorites: 'Remove from Favorites',
            removeWatchlist: 'Remove from Watchlist',
            watchedShort: 'Watched',
            markWatchedShort: 'Mark watched',
            liked: 'Liked',
            addWatchlist: 'Add to Watchlist',
            inWatchlist: 'In Watchlist',
            addFavorites: 'Add to Favorites',
            inFavorites: 'In Favorites',
            markWatched: 'Mark as Watched',
            watched: 'Watched',
            writeReview: 'Write Review',
            loginPrompt: 'Please log in to sync your preferences to the cloud. Do you want to sign in now?',
            loginNotice: 'Sign in to sync your preferences to the cloud.',
            loginAction: 'Sign in',
            syncError: 'Could not save your preference. Please try again.'
        },

        // Reviews Section
        reviews: {
            sectionTitle: 'Community Reviews',
            seasonReviewsTitle: 'Reviews for Season {number}',
            writeReviewBtn: 'Write a Review',
            noReviewsNotice: 'No reviews for this title yet. Be the first to comment!',
            modalTitle: 'Write a Review',
            yourRating: 'Your Rating',
            starsCount: '{count} out of 5 stars',
            halfStarHint: 'click once for a full star or twice for a half star, or use arrow keys',
            ratingRequired: 'Select a rating from 1 to 5 stars',
            yourComment: 'Your Comment',
            commentPlaceholder: 'Share your thoughts on plot, directing, and featured cameos...',
            commentOptionalPlaceholder: 'Comment (optional)',
            loginToRate: 'Sign in to rate',
            charMinNotice: 'Write at least 5 characters to submit your review',
            cancelBtn: 'Cancel',
            publishBtn: 'Post Review',
            publishing: 'Posting review...',
            anonymousUser: 'Anonymous User',
            reviewerBadge: 'Cameos Reviewer',
            edit: 'Edit',
            delete: 'Delete',
            deleteConfirm: 'Are you sure you want to delete this review?',
            likesCount: '{count} Likes',
            verifiedReview: 'Verified',
            likeError: 'Could not update like.',
            loadError: 'Could not load ratings.',
            submitError: 'Could not publish review. Please try again.'
        },

        // Social & Friends
        social: {
            friendsTab: 'Your Friends',
            newFriendBadge: 'New Friend',
            acceptedRequestMsg: 'You accepted {name}\'s request!',
            rejectedRequestMsg: 'Request declined.',
            cancelledRequestMsg: 'Request cancelled.',
            friendRemovedMsg: 'Friend removed from list.',
            friendFallback: 'friend',
            socialRulesTitle: 'Traceability & Social Rules',
            guideRule1: '• Pending requests prevent duplicate requests to the same user.',
            guideRule2: '• You cannot send friend requests to yourself.',
            guideRule3: '• When a request is accepted, the ID is saved to the Firestore friends list.',
            guideRule4: '• Offline functionality supported with automatic sync queue.',
            receivedRequestsTab: 'Received Requests',
            sentRequestsTab: 'Sent Requests',
            notificationsTab: 'Notifications',
            addFriendCardTitle: 'Add Friend',
            addFriendInputPlaceholder: 'Search username or UID...',
            sendRequestBtn: 'Send Request',
            noFriends: 'No friends found',
            noFriendsSub: 'Add friends via UID or Username to share discoveries and easter eggs!',
            noIncomingRequests: 'No incoming requests',
            noPendingRequests: 'No pending requests',
            noNotifications: 'No new notifications',
            acceptBtn: 'Accept',
            declineBtn: 'Decline',
            cancelRequestBtn: 'Cancel request',
            mutualCameos: 'Mutual cameos: {count}',
            sentOn: 'Sent: {date}',
            alreadyFriendError: 'This user is already on your friends list!',
            requestAlreadySentError: 'You have already sent a request to this user!',
            requestSentSuccess: 'Friend request sent successfully!',
            requestAcceptedAndFriendsMsg: 'Request accepted: you are now friends!',
            cannotAddSelfError: 'You cannot send a friend request to yourself.',
            removeFriend: 'Remove Friend',
            removeFriendConfirm: 'Are you sure you want to remove {name} from your friends list?',
            removeFriendUnavailable: 'Removing friends is not available on this screen.',
            viewFriendProfile: 'Open {name}\'s profile',
            unifiedSearchPlaceholder: 'Filter friends or search new users...',
            searchUsersButton: 'Search',
            focusSearchCta: 'Search users on Cameos',
            searchUsersHeading: 'Search users',
            searchUsersPlaceholder: 'Search users here',
            premiereInviteBadge: 'INVITE',
            offlineNotice: 'No internet connection: viewing friends, searching users, and incoming/outgoing friend requests are unavailable offline.'
        },

        // Profile Page
        profile: {
            title: 'Profile',
            friendsTab: 'Friends',
            loadingFavorites: 'Loading favorites…',
            favoritesError: 'Error loading favorites.',
            noFavorites: 'No media in favorites.',
            loadingVoted: 'Loading votes…',
            votedError: 'Error loading votes.',
            noVoted: 'No votes recorded.',
            votedSeries: 'Voted series',
            votedEpisodes: 'Voted episodes',
            noVotedSeries: 'No series voted.',
            noVotedEpisodes: 'No episodes voted.',
            loadingWatchlist: 'Loading watchlist…',
            watchlistError: 'Error loading watchlist.',
            noWatchlist: 'No media in watchlist.',
            notLoggedInTitle: 'User Profile',
            notLoggedInText: 'You are not logged in. Please log in or register to view your profile.',
            loginBtn: 'Log In',
            signupBtn: 'Sign Up',
            friendsCount: 'Friends: {count}',
            watchlistCount: 'Watchlist: {count}',
            favoritesCount: 'Favorites: {count}',
            watchedCount: 'Watched: {count}',
            reviewsCount: 'Reviews: {count}',
            watchlistTab: 'Watchlist',
            favoritesTab: 'Favorites',
            watchedTab: 'Watched',
            votedTab: 'Voted',
            loadingWatched: 'Loading watched…',
            watchedError: 'Error loading watched.',
            noWatched: 'No watched media.',
            languageSettings: 'Language',
            selectLanguage: 'Select Language',
            italianLang: 'Italian (IT)',
            englishLang: 'English (EN)',
            visitorBadge: 'Visitor mode',
            friendsTopPrefix: 'You have',
            friendsTopSuffix: 'friends',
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
            loginTitle: 'Log In to Cameos',
            signupTitle: 'Create an Account',
            usernameRequiredTitle: 'Complete Your Profile',
            usernamePrompt: 'Choose a username to start sharing cameos and easter eggs with the community.',
            emailLabel: 'Email',
            emailPlaceholder: 'name@example.com',
            passwordLabel: 'Password',
            passwordPlaceholder: 'Enter your password',
            usernameLabel: 'Username',
            usernamePlaceholder: 'Choose your username',
            rememberMe: 'Remember me',
            loginSubmit: 'Log In',
            signupSubmit: 'Sign Up',
            saveAndContinue: 'Save and continue',
            orWith: 'Or with',
            loginWithGoogle: 'Log In with Google',
            noAccountPrompt: "Don't have an account?",
            hasAccountPrompt: 'Already have an account?',
            goToSignup: 'Sign up now',
            goToLogin: 'Log in here',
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
            noOverview: 'No description available.',
            rating: 'Rating',
            resultsCount: 'results',
            loading: 'Loading...',
            loadingMore: 'Loading...',
            loadMore: 'Load More',
            noMoreItems: 'All media have been loaded',
            back: 'Back',
            backToFilms: 'Back to Movies',
            allCategoryFilms: 'All category movies',
            allCategorySeries: 'All category series',
            backToSeries: 'Back to Series',
            mediaCount: '{count} {media}',
            error: 'An error occurred',
            retry: 'Retry',
            noResults: 'No results found',
            save: 'Save',
            cancel: 'Cancel',
            confirm: 'Confirm',
            close: 'Close',
            delete: 'Delete',
            edit: 'Edit',
            unknown: 'Unknown',
            notAvailable: 'Not available',
            offlineNotice: 'You are offline. Some content might be served from local storage.'
        },

        // 404 / Page not found
        notFound: {
            badge: 'Error 404',
            title: 'Page not found',
            description: 'The requested address does not exist, has been moved, or is invalid.',
            errorDescription: 'Unable to load the requested data. Check your connection and try again.',
            backHome: 'Back to Home'
        },

        // TV and Catalog section
        tv: {
            tmdbCatalog: 'TMDB Catalog',
            series: 'TV Series',
            searchPlaceholder: 'Search TV series…',
            allGenres: 'All genres',
            modesCatalog: 'Catalog',
            modesTrending: 'Trending',
            modesSearch: 'Search',
            loadingEpisode: 'Loading episode…',
            loadingDetails: 'Loading details…',
            loginRequiredFavorites: 'You must be registered to add this series to favorites.',
            loginRequiredWatchlist: 'You must be registered to add this series to watchlist.',
            loginRequiredVote: 'You must be registered to rate this series.',
            yourVote: 'Your rating:',
            noSeasons: 'No seasons available.'
        },

        meta: {
            langCode: 'en'
        }
    }
};

const STORAGE_LANG_KEY = 'cameos_language';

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
 * Legge la lingua attiva salvata localmente o dal browser ('it' | 'en').
 * @returns {'it'|'en'}
 */
export function getSavedLanguage() {
    if (typeof window === 'undefined') return /** @type {'it'|'en'} */ (DEFAULT_LANGUAGE_KEY);
    try {
        const saved = localStorage.getItem(STORAGE_LANG_KEY);
        if (saved) return resolveLangKey(saved);
        return resolveLangKey(navigator.language || DEFAULT_LANGUAGE_KEY);
    } catch {
        return /** @type {'it'|'en'} */ (DEFAULT_LANGUAGE_KEY);
    }
}

/**
 * Normalizza e persiste la lingua attiva in localStorage, restituendo la chiave risolta ('it' | 'en').
 * @param {string} lang
 * @returns {'it'|'en'}
 */
export function saveLanguage(lang) {
    const resolved = resolveLangKey(lang);
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(STORAGE_LANG_KEY, resolved);
        }
    } catch {
        // storage non disponibile
    }
    return resolved;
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

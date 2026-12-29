import { isValidNumericParam } from '../base/BaseViewModel.js';
import { MediaCatalogViewModel } from '../base/MediaCatalogViewModel.js';
import { movieRepository as defaultMovieRepository } from '../../repository/movies/MovieRepository.js';
import { Movie } from '../../models/Movie.js';
import { normalizeMediaReference } from '../../models/utils/modelUtils.js';
import { normalizeLanguage } from '../../utils/language/languages.js';
import { MOVIE_CATEGORY_CONFIG } from '../../utils/media/mediaCategoryConfig.js';
import {
    DEFAULT_CAMEO_MIN_POPULARITY,
    excludeCameosFromCast,
    extractCameosFromMovieCast
} from '../../utils/media/cameoClassification.js';

const movieCategoryKeys = Object.keys(MOVIE_CATEGORY_CONFIG).filter((key) => key !== 'upcoming');

/**
 * @typedef {Object} MovieViewModelState
 * @property {Array<import('../../models/Movie.js').Movie>} trendingMovies
 * @property {Record<string, Array<import('../../models/Movie.js').Movie>>} categoryMovies
 * @property {Record<string, { page: number, totalPages: number, hasMore: boolean, loadingMore: boolean, loading?: boolean, error?: string|null, language?: string }>} categoryPagination
 * @property {boolean} feedLoaded
 * @property {import('../../models/Movie.js').Movie|null} selectedMovie
 * @property {number|string|null} requestedMovieId
 * @property {string|null} movieError
 * @property {boolean} loading
 * @property {string|null} error
 * @property {string} language
 */

/**
 * MovieViewModel
 * MVVM ViewModel mediating between MovieRepository and Movie UI components.
 * Holds observable state for movie discovery, trending, search, and full movie details.
 */
export class MovieViewModel extends MediaCatalogViewModel {
    static stateSelectors = ['isMovieLoading'];

    /** @type {import('../../repository/movies/MovieRepository.js').MovieRepository} */
    repository;

    /**
     * @param {import('../../repository/movies/MovieRepository.js').MovieRepository} [repository]
     * @param {Object} [options={}]
     * @param {string} [options.language='it-IT']
     */
    constructor(repository = defaultMovieRepository, options = {}) {
        super(
            {
                categoryMovies: {},
                categoryPagination: {},
                feedLoaded: false,
                trendingMovies: [],
                selectedMovie: null,
                requestedMovieId: null,
                movieError: null
            },
            options
        );
        this.repository = repository;
        /** @type {Object|null} */
        this._latestMovieRequest = null;
    }

    /**
     * Convenience getter for typed state
     * @override
     * @returns {MovieViewModelState}
     */
    get state() {
        return /** @type {MovieViewModelState} */ (super.state);
    }

    /**
     * Load trending movies (with strictly released filter)
     * @param {Object} [params={}]
     * @returns {Promise<Object|null>}
     */
    loadTrendingMovies = (params = {}) => {
        const language = params.language || this.language;
        return this.runAsync(
            'loadTrendingMovies',
            () => this.repository.getTrendingMovies({...params, language}),
            (res) => ({trendingMovies: res.results || []})
        );
    };

    /**
     * Load upcoming movies whose release date is strictly in the future and status is not released.
     * Handles both initial page load and incremental pagination via { append: true }.
     * @param {Object} [params={}]
     * @param {number} [params.page]
     * @param {boolean} [params.append=false]
     * @param {string} [params.language]
     * @param {boolean} [params.force=false]
     * @returns {Promise<Array<import('../../models/Movie.js').Movie>>}
     */
    loadUpcomingMovies = (params = {}) => {
        const language = params.language || this.language;
        return this.loadPagination({
            categoryKey: 'upcoming',
            listMapProp: 'categoryMovies',
            asyncKey: 'loadUpcomingMovies',
            fetchPage: (page) => this.repository.getUpcomingMovies({...params, page, language}),
            params
        });
    };

    /**
     * Load media page feed in parallel: trending, upcoming and all major categories.
     * @param {Object} [options={}]
     * @param {string} [options.language]
     * @param {boolean} [options.force=false]
     * @param {Array<string>} [options.categories]
     * @returns {Promise<Array<any>|null>}
     */
    loadFilmsFeed = ({
                         language = this.language,
                         force = false,
                         categories = movieCategoryKeys
                     } = {}) => {
        const options = {language, force};
        return this._loadMediaFeed('loadFilmsFeed', [
            this.loadTrendingMovies(options),
            this.loadUpcomingMovies(options),
            ...(categories ?? []).map((key) => this.loadMoviesFromCategory(key, options))
        ]);
    };


    /**
     * Load movies for a specific category key (e.g. comedy, romance, action, upcoming, etc.)
     * Handles both initial load and incremental pagination via { append: true }.
     * @param {string} categoryKey
     * @param {Object} [params={}]
     * @param {number} [params.page]
     * @param {boolean} [params.append=false]
     * @param {string} [params.language]
     * @param {boolean} [params.force=false]
     * @returns {Promise<Array<import('../../models/Movie.js').Movie>>}
     */
    loadMoviesFromCategory = async (categoryKey, params = {}) => {
        if (typeof categoryKey !== 'string' || !Object.hasOwn(MOVIE_CATEGORY_CONFIG, categoryKey)) {
            return [];
        }

        if (categoryKey === 'upcoming') {
            return await this.loadUpcomingMovies(params);
        }

        const language = params.language || this.language;
        return this.loadPagination({
            categoryKey,
            listMapProp: 'categoryMovies',
            asyncKey: `loadCategory_${categoryKey}`,
            fetchPage: (page) => this.repository.getMoviesByCategory(categoryKey, {...params, page, language}),
            params
        });
    };

    /**
     * Load a single lightweight movie summary (`isComplete: false` via Repository cache/TMDB)
     * without affecting ViewModel detail state.
     * @param {*} target
     * @param {{ language?: string, force?: boolean }} [options={}]
     * @returns {Promise<import('../../models/Movie.js').Movie|null>}
     */
    loadMovieSummary = (target, { language = this.language, force = false } = {}) => {
        const { mediaId } = normalizeMediaReference(target, 'movie');
        return this.repository.getMovieDetails({
            movieId: mediaId,
            appendCredits: false,
            language: normalizeLanguage(language),
            ...(force ? { force: true } : {})
        });
    };

    /**
     * Load paginated lightweight movie summaries for a list of references (e.g. user preferences)
     * using the shared `loadPagination` mechanism (`categoryMovies[categoryKey]`).
     * @param {string} categoryKey
     * @param {Array<*>} refs
     * @param {import('../base/pagination.js').PaginationParams} [params={}]
     * @returns {Promise<Array<any>>}
     */
    loadMoviesFromRefs = (categoryKey, refs, params = {}) =>
        this._loadMediaRefsPage({
            categoryKey,
            listMapProp: 'categoryMovies',
            refs,
            loadItem: (target, language, force) => this.loadMovieSummary(target, { language, force }),
            params
        });


    /**
     * Load full movie details by ID
     * @param {number|string|null|undefined|{ movieId?: number|string, id?: number|string, appendCredits?: boolean, language?: string, force?: boolean }} movieIdOrParams
     * @param {boolean} [appendCredits=true]
     * @param {string} [language]
     * @returns {Promise<import('../../models/Movie.js').Movie|null>}
     */
    loadMovieDetails = async (movieIdOrParams, appendCredits = true, language = this.language) => {
        const isOptionsObject = typeof movieIdOrParams === 'object' && movieIdOrParams !== null;
        const movieId = isOptionsObject
            ? (movieIdOrParams.movieId ?? movieIdOrParams.id)
            : movieIdOrParams;

        if (movieId === null || movieId === undefined || !isValidNumericParam(movieId)) return null;

        const params = isOptionsObject
            ? {
                movieId,
                appendCredits: movieIdOrParams.appendCredits ?? true,
                language: movieIdOrParams.language || this.language,
                ...(movieIdOrParams.force ? { force: true } : {})
            }
            : { movieId, appendCredits, language };

        const requestToken = {};
        this._latestMovieRequest = requestToken;
        /** @type {string|null} */
        let requestError = null;
        const movie = await this.runAsync(
            'loadMovieDetails',
            async () => {
                this.setState({requestedMovieId: params.movieId, movieError: null});
                try {
                    return await this.repository.getMovieDetails(params);
                } catch (err) {
                    requestError = err instanceof Error ? err.message : String(err);
                    throw err;
                }
            },
            (selectedMovie) => ({selectedMovie, movieError: null})
        );

        if (movie === null && this._latestMovieRequest === requestToken && requestError !== null) {
            this.setState({movieError: requestError});
        }
        return movie;
    };

    /** Distinguish an unrequested route from a completed request without waiting for unrelated operations. */
    isMovieLoading = (movieId) => this._isEntityDetailLoading('loadMovieDetails', this.state.requestedMovieId, movieId);

    /**
     * Derive deduplicated related movies in TMDB order from the loaded detail model.
     * @param {Movie|null|undefined} movie
     * @returns {Array<Movie>}
     */
    getRelatedMovies = (movie) => this._extractRelatedMedia(movie, Movie);

    /**
     * Derive disjoint cast and cameo lists synchronously from an already-loaded Movie model.
     * @param {Movie|Object|null} movie
     * @param {Object} [options={}]
     * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
     * @param {boolean} [options.excludeMainCast=true]
     * @returns {{ cast: Array<Object>, cameos: Array<import('../../models/Cameo.js').Cameo> }}
     */
    getMovieCastAndCameos = (movie, { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, excludeMainCast = true } = {}) => {
        if (!movie) return {cast: [], cameos: []};
        const cameos = extractCameosFromMovieCast(movie, {minPopularity, excludeMainCast});
        return {cast: excludeCameosFromCast(movie.cast, cameos), cameos};
    };
}

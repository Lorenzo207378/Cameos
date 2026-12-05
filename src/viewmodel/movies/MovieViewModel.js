import { MediaCatalogViewModel, isValidNumericParam } from '../MediaCatalogViewModel.js';
import { movieRepository as defaultMovieRepository } from '../../repository/movies/MovieRepository.js';
import { MOVIE_CATEGORY_CONFIG } from '../../utils/media/mediaCategoryConfig.js';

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
 * @property {number} page
 * @property {number} totalPages
 * @property {number} totalResults
 * @property {boolean} loading
 * @property {string|null} error
 * @property {boolean} isOffline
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
                movieError: null,
                page: 1,
                totalPages: 0,
                totalResults: 0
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
    loadTrendingMovies = async (params = {}) => {
        const language = params.language || this.language;
        return await this.runAsync(
            'loadTrendingMovies',
            () => this.repository.getTrendingMovies({timeWindow: 'month', onlyReleased: true, ...params, language}),
            (res) => this.mapPaginatedResult('trendingMovies', res)
        );
    };

    /**
     * Load upcoming movies whose release date is strictly in the future and status is not released.
     * Handles both initial load (single or multi-page) and incremental pagination via { append: true }.
     * @param {Object} [params={}]
     * @param {number} [params.page]
     * @param {number} [params.initialPages=1]
     * @param {boolean} [params.append=false]
     * @param {string} [params.language]
     * @param {boolean} [params.force=false]
     * @param {boolean} [params.retainPages=false]
     * @returns {Promise<Array<import('../../models/Movie.js').Movie>>}
     */
    loadUpcomingMovies = async (params = {}) => {
        const language = params.language || this.language;
        return this.loadPagination({
            categoryKey: 'upcoming',
            listMapProp: 'categoryMovies',
            paginationMapProp: 'categoryPagination',
            asyncKey: 'loadUpcomingMovies',
            fetchPage: (page) => this.repository.getUpcomingMovies({...params, page, language}),
            params
        });
    };

    /**
     * Load media page feed in parallel: trending, upcoming and all major categories.
     * @param {Object} [options={}]
     * @param {number} [options.initialPages=1]
     * @param {string} [options.language]
     * @param {boolean} [options.force=false]
     * @param {Array<string>} [options.categories]
     * @returns {Promise<Object|null>}
     */
    loadFilmsFeed = async ({
                               initialPages = 1,
                               language = this.language,
                               force = false,
                               categories = movieCategoryKeys
                           } = {}) => {
        return this._loadMediaFeed('loadFilmsFeed', [
            this.loadTrendingMovies({timeWindow: 'month', onlyReleased: true, language, force}),
            this.loadUpcomingMovies({initialPages, language, force, retainPages: !force}),
            this.loadMoviesFromCategoryList(categories, {initialPages, language, force, retainPages: !force})
        ]);
    };


    /**
     * Load movies for a specific category key (e.g. comedy, romance, action, upcoming, etc.)
     * Handles both initial load and incremental pagination via { append: true }.
     * @param {string} categoryKey
     * @param {Object} [params={}]
     * @param {number} [params.page]
     * @param {number} [params.initialPages=1]
     * @param {boolean} [params.append=false]
     * @param {string} [params.language]
     * @param {boolean} [params.force=false]
     * @param {boolean} [params.retainPages=false]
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
            paginationMapProp: 'categoryPagination',
            asyncKey: `loadCategory_${categoryKey}`,
            fetchPage: (page) => this.repository.getMoviesByCategory(categoryKey, {...params, page, language}),
            params
        });
    };

    /**
     * Load movies for a list of categories in parallel
     * @param {Array<string>} [categories]
     * @param {Object} [options={}]
     * @returns {Promise<Record<string, Array<import('../../models/Movie.js').Movie>>>}
     */
    loadMoviesFromCategoryList = async (
        categories = movieCategoryKeys,
        options = {}
    ) => {
        return this._loadCategoryList(
            categories,
            (catKey) => this.loadMoviesFromCategory(catKey, options),
            'MovieViewModel'
        );
    };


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
    isMovieLoading = (movieId) => this._isRouteEntityLoading('loadMovieDetails', this.state.requestedMovieId, movieId);
}

export default MovieViewModel;

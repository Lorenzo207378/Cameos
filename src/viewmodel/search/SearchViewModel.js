import { MediaCatalogViewModel } from '../base/MediaCatalogViewModel.js';
import { movieRepository as defaultMovieRepository } from '../../repository/movies/MovieRepository.js';
import { seriesRepository as defaultSeriesRepository } from '../../repository/series/SeriesRepository.js';
import { personRepository as defaultPersonRepository } from '../../repository/person/PersonRepository.js';
import { normalizeSearchRequest } from '../../utils/media/search.js';

const STATIC_SECTIONS = Object.freeze([
  { id: 'movie', kind: /** @type {'media'} */ ('media'), type: /** @type {'movie'} */ ('movie'), titleKey: 'nav.movies' },
  { id: 'tv', kind: /** @type {'media'} */ ('media'), type: /** @type {'tv'} */ ('tv'), titleKey: 'nav.tvSeries' },
  { id: 'actor', kind: /** @type {'people'} */ ('people'), type: null, titleKey: 'search.actors' },
  { id: 'director', kind: /** @type {'people'} */ ('people'), type: null, titleKey: 'search.directors' }
]);

const PEOPLE_ROLES = Object.freeze([
  { id: 'actor', department: 'Acting' },
  { id: 'director', department: 'Directing' }
]);

/**
 * @typedef {Object} SearchSection
 * @property {string} id
 * @property {'media'|'people'} kind
 * @property {'movie'|'tv'|null} type
 * @property {string} titleKey
 */

/**
 * @typedef {import('../base/BaseViewModel.js').BaseViewModelState & {
 *   query: string,
 *   filter: string,
 *   sections: Array<SearchSection>,
 *   categoryResults: Record<string, Array<Object>>,
 *   categoryPagination: Record<string, import('../base/pagination.js').CategoryPaginationState>,
 *   hasSearched: boolean
 * }} SearchViewModelState
 */

/**
 * SearchViewModel
 * Coordina la ricerca di film, serie TV, attori e registi riutilizzando `loadPagination`
 * di `MediaCatalogViewModel`, allineato a `MovieViewModel` e `SeriesViewModel`.
 * Lo smistamento online (TMDB) / offline (cache locale) vive nei Repository.
 */
export class SearchViewModel extends MediaCatalogViewModel {
  constructor(
    { movies = defaultMovieRepository, series = defaultSeriesRepository, people = defaultPersonRepository } = {},
    options = {}
  ) {
    super(
      {
        query: '',
        filter: 'all',
        sections: [],
        categoryResults: {},
        categoryPagination: {},
        hasSearched: false
      },
      options
    );
    this.movieRepository = movies;
    this.seriesRepository = series;
    this.personRepository = people;
    /** @type {string|null} */
    this._lastSearchKey = null;
  }

  /** @override @returns {SearchViewModelState} */
  get state() {
    return /** @type {SearchViewModelState} */ (super.state);
  }

  /**
   * Cerca film ('movie') o serie TV ('tv') per titolo.
   * Gestisce sia la prima pagina sia la paginazione incrementale tramite `{ append: true }`.
   * @param {string} mediaType
   * @param {Object} [params={}]
   * @param {string} [params.query]
   * @param {number} [params.page]
   * @param {boolean} [params.append=false]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<Object>>}
   */
  searchMedia = async (mediaType, params = {}) => {
    if (mediaType !== 'movie' && mediaType !== 'tv') return [];

    const query = params.query ?? this.state.query;
    const language = params.language || this.language;
    const forceOpt = params.force ? { force: true } : {};

    return this.loadPagination({
      categoryKey: mediaType,
      listMapProp: 'categoryResults',
      asyncKey: `searchPagination_${mediaType}`,
      fetchPage: (page) => (
        mediaType === 'movie'
          ? this.movieRepository.searchMovies({ query, page, language, ...forceOpt })
          : this.seriesRepository.searchSeries({ query, page, language, ...forceOpt })
      ),
      params: { ...params, language }
    });
  };

  /**
   * Cerca persone per ruolo ('actor' o 'director').
   * Gestisce sia la prima pagina sia la paginazione incrementale tramite `{ append: true }`.
   * @param {string} role
   * @param {Object} [params={}]
   * @param {string} [params.query]
   * @param {number} [params.page]
   * @param {boolean} [params.append=false]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<Object>>}
   */
  searchPeople = async (role, params = {}) => {
    const roleConfig = PEOPLE_ROLES.find((r) => r.id === role);
    if (!roleConfig) return [];

    const query = params.query ?? this.state.query;
    const language = params.language || this.language;
    const forceOpt = params.force ? { force: true } : {};

    return this.loadPagination({
      categoryKey: roleConfig.id,
      listMapProp: 'categoryResults',
      asyncKey: `searchPagination_${roleConfig.id}`,
      fetchPage: async (page) => {
        const res = await this.personRepository.searchPeople({ query, page, language, ...forceOpt });
        return { ...res, results: (res?.results || []).filter((p) => p.knownForDepartment === roleConfig.department) };
      },
      params: { ...params, language }
    });
  };

  /**
   * Esegue in parallelo la ricerca su tutte le categorie (film, serie TV, attori, registi).
   * @param {Object} [params={}]
   * @param {string} [params.query]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<SearchSection>>}
   */
  searchAll = async ({ query = this.state.query, language = this.language, force = false } = {}) => {
    const params = { query, language, force };
    await Promise.all([
      this.searchMedia('movie', params),
      this.searchMedia('tv', params),
      this.searchPeople('actor', params),
      this.searchPeople('director', params)
    ]);
    return [...STATIC_SECTIONS];
  };

  /**
   * Avvia una nuova ricerca smistando per filtro (`all`, `title`, `actor`, `director`).
   * @param {Object} [options={}]
   * @param {string} [options.query='']
   * @param {string} [options.filter='all']
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   */
  search = async ({ query: rawQuery = '', filter: rawFilter = 'all', language: requestedLanguage = this.language, force = false } = {}) => {
    const { query, filter } = normalizeSearchRequest(rawQuery, rawFilter);
    this.setLanguage(requestedLanguage);
    const { language, isOffline } = this.state;
    const searchKey = `${query}|${filter}|${language}|${isOffline}`;

    if (!force && this._lastSearchKey === searchKey) {
      return this.state.sections;
    }

    this._lastSearchKey = searchKey;
    for (const { id } of STATIC_SECTIONS) {
      this._requestCounters.set(`searchPagination_${id}`, (this._requestCounters.get(`searchPagination_${id}`) || 0) + 1);
    }
    this.setState({ query, filter, sections: [], categoryResults: {}, categoryPagination: {}, hasSearched: false });
    if (!query) return [];

    return this.runAsync(
      'search',
      async () => {
        const params = { query, language, force };
        if (filter === 'all') return this.searchAll(params);
        const sections = STATIC_SECTIONS.filter((s) => (filter === 'title' ? s.kind === 'media' : s.id === filter));
        await Promise.all(sections.map((s) => (s.kind === 'people' ? this.searchPeople(s.id, params) : this.searchMedia(s.id, params))));
        return sections;
      },
      (sections) => ({ sections, hasSearched: true })
    );
  };

  retrySearch = async () => this.search({ query: this.state.query, filter: this.state.filter, language: this.language, force: true });
}

import { isValidNumericParam } from '../base/BaseViewModel.js';
import { MediaCatalogViewModel } from '../base/MediaCatalogViewModel.js';
import { seriesRepository as defaultSeriesRepository } from '../../repository/series/SeriesRepository.js';
import { Series } from '../../models/Series.js';
import { normalizeMediaReference } from '../../models/utils/modelUtils.js';
import { normalizeLanguage } from '../../utils/language/languages.js';
import { SERIES_CATEGORY_CONFIG } from '../../utils/media/mediaCategoryConfig.js';
import {
  DEFAULT_CAMEO_MIN_POPULARITY,
  excludeCameosFromCast,
  extractCameosFromGuestStars,
  extractCameosFromSeriesCast
} from '../../utils/media/cameoClassification.js';

const seriesCategoryKeys = Object.keys(SERIES_CATEGORY_CONFIG).filter((key) => key !== 'upcoming');

/**
 * Validate seriesId (> 0) and seasonNumber (>= 0 for specials).
 * @param {number|string|null|undefined} seriesId
 * @param {number|string|null|undefined} seasonNumber
 * @returns {boolean}
 */
function isValidSeasonRoute(seriesId, seasonNumber) {
  return isValidNumericParam(seriesId)
    && isValidNumericParam(seasonNumber, { allowZero: true });
}

/**
 * Validate seriesId, seasonNumber (allows 0 for specials), and episodeNumber (allows 0).
 * @param {number|string|null|undefined} seriesId
 * @param {number|string|null|undefined} seasonNumber
 * @param {number|string|null|undefined} episodeNumber
 * @returns {boolean}
 */
function isValidEpisodeRoute(seriesId, seasonNumber, episodeNumber) {
  return isValidSeasonRoute(seriesId, seasonNumber)
    && isValidNumericParam(episodeNumber, { allowZero: true });
}

/**
 * @typedef {Object} SeriesViewModelState
 * @property {Array<import('../../models/Series.js').Series>} trendingSeries
 * @property {Record<string, Array<import('../../models/Series.js').Series>>} categorySeries
 * @property {Record<string, { page: number, totalPages: number, hasMore: boolean, loadingMore: boolean, loading?: boolean, error?: string|null, language?: string }>} categoryPagination
 * @property {boolean} feedLoaded
 * @property {import('../../models/Series.js').Series|null} selectedSeries
 * @property {import('../../models/Season.js').Season|null} selectedSeason
 * @property {import('../../models/Episode.js').Episode|null} selectedEpisode
 * @property {number|string|null} requestedSeriesId
 * @property {string|null} seriesError
 * @property {{seriesId: number|string, seasonNumber: number|string, error?: string|null}|null} requestedSeason
 * @property {{seriesId: number|string, seasonNumber: number|string, episodeNumber: number|string, error?: string|null}|null} requestedEpisode
 * @property {boolean} loading
 * @property {string|null} error
 * @property {string} language
 */

/**
 * SeriesViewModel
 * MVVM ViewModel mediating between SeriesRepository and TV Series UI components.
 * Holds observable state for series discovery, trending, search, series details, seasons, and episodes.
 */
export class SeriesViewModel extends MediaCatalogViewModel {
  static stateSelectors = ['isSeriesLoading', 'isSeasonLoading', 'isEpisodeLoading', 'getEpisodeForRoute'];

  /** @type {import('../../repository/series/SeriesRepository.js').SeriesRepository} */
  repository;

  /**
   * @param {import('../../repository/series/SeriesRepository.js').SeriesRepository} [repository]
   * @param {Object} [options={}]
   * @param {string} [options.language='it-IT']
   */
  constructor(repository = defaultSeriesRepository, options = {}) {
    super(
      {
        categorySeries: {},
        categoryPagination: {},
        feedLoaded: false,
        trendingSeries: [],
        selectedSeries: null,
        selectedSeason: null,
        selectedEpisode: null,
        requestedSeriesId: null,
        seriesError: null,
        requestedSeason: null,
        requestedEpisode: null
      },
      options
    );
    this.repository = repository;
    /** @type {Object|null} */
    this._latestSeriesRequest = null;
  }

  /**
   * Convenience getter for typed state
   * @override
   * @returns {SeriesViewModelState}
   */
  get state() {
    return /** @type {SeriesViewModelState} */ (super.state);
  }

  /**
   * Load trending TV series (with strictly released filter by default)
   * @param {Object} [params={}]
   * @returns {Promise<Object|null>}
   */
  loadTrendingSeries = (params = {}) => {
    const language = params.language || this.language;
    return this.runAsync(
      'loadTrendingSeries',
      () => this.repository.getTrendingSeries({ ...params, language }),
      (res) => ({ trendingSeries: res.results || [] })
    );
  };

  /**
   * Load upcoming TV series whose first air date is strictly in the future.
   * Handles both initial page load and incremental pagination via { append: true }.
   * @param {Object} [params={}]
   * @param {number} [params.page]
   * @param {boolean} [params.append=false]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<import('../../models/Series.js').Series>>}
   */
  loadUpcomingSeries = (params = {}) => {
    const language = params.language || this.language;
    return this.loadPagination({
      categoryKey: 'upcoming',
      listMapProp: 'categorySeries',
      asyncKey: 'loadUpcomingSeries',
      fetchPage: (page) => this.repository.getUpcomingSeries({ ...params, page, language }),
      params
    });
  };

  /**
   * Load TV series page feed in parallel: trending, upcoming and all major categories.
   * @param {Object} [options={}]
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   * @param {Array<string>} [options.categories]
   * @returns {Promise<Array<any>|null>}
   */
  loadSeriesFeed = ({
    language = this.language,
    force = false,
    categories = seriesCategoryKeys
  } = {}) => {
    const options = { language, force };
    return this._loadMediaFeed('loadSeriesFeed', [
      this.loadTrendingSeries(options),
      this.loadUpcomingSeries(options),
      ...(categories ?? []).map((key) => this.loadSeriesFromCategory(key, options))
    ]);
  };

  /**
   * Load TV series for a specific category key (e.g. crime, drama, comedy, upcoming, etc.)
   * Handles both initial load and incremental pagination via { append: true }.
   * @param {string} categoryKey
   * @param {Object} [options={}]
   * @param {number} [options.page]
   * @param {boolean} [options.append=false]
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   * @returns {Promise<Array<import('../../models/Series.js').Series>>}
   */
  loadSeriesFromCategory = async (categoryKey, options = {}) => {
    if (typeof categoryKey !== 'string' || !Object.hasOwn(SERIES_CATEGORY_CONFIG, categoryKey)) {
      return [];
    }

    if (categoryKey === 'upcoming') {
      return this.loadUpcomingSeries(options);
    }

    const language = options.language || this.language;
    return this.loadPagination({
      categoryKey,
      listMapProp: 'categorySeries',
      asyncKey: `loadCategory_${categoryKey}`,
      fetchPage: (page) => this.repository.getSeriesByCategory(categoryKey, { ...options, page, language }),
      params: options
    });
  };

  /**
   * Recupera il summary leggero di una singola serie, stagione o episodio (`isComplete: false` via Repository),
   * arricchendo stagioni ed episodi con nome e poster della serie padre senza mutare la cache.
   * @param {*} target
   * @param {{ language?: string, force?: boolean }} [options={}]
   * @returns {Promise<Object|null>}
   */
  loadSeriesMediaSummary = async (target, { language = this.language, force = false } = {}) => {
    const { mediaType, mediaId, seasonNumber, episodeNumber } = normalizeMediaReference(target, 'tv');
    const lang = normalizeLanguage(language);
    const forceOpt = force ? { force: true } : {};

    if (mediaType === 'tv') {
      return this.repository.getSeriesDetails({
        seriesId: mediaId,
        appendAggregateCredits: false,
        language: lang,
        ...forceOpt
      });
    }

    const isEpisode = mediaType === 'episode';
    const entityPromise = isEpisode
      ? this.repository.getEpisodeDetails({
          seriesId: mediaId,
          seasonNumber: seasonNumber ?? undefined,
          episodeNumber: episodeNumber ?? undefined,
          appendCredits: false,
          language: lang,
          ...forceOpt
        })
      : this.repository.getSeasonDetails({
          seriesId: mediaId,
          seasonNumber: seasonNumber ?? 1,
          appendAggregateCredits: false,
          language: lang,
          ...forceOpt
        });
    const seriesPromise = this.repository
      .getSeriesDetails({ seriesId: mediaId, appendAggregateCredits: false, language: lang, ...forceOpt })
      .catch(() => null);

    const [entity, series] = await Promise.all([entityPromise, seriesPromise]);
    if (!entity || !series) return entity;

    /** @type {Record<string, any>} */
    const patch = {};
    const entityData = /** @type {Record<string, any>} */ (entity);
    if (!entityData.seriesName) patch.seriesName = series.name;
    const missingArtwork = isEpisode ? (!entityData.stillUrl && !entityData.posterUrl) : !entityData.posterUrl;
    if (missingArtwork && series.posterUrl) patch.posterUrl = series.posterUrl;

    return Object.keys(patch).length > 0
      ? Object.assign(Object.create(Object.getPrototypeOf(entity)), entity, patch)
      : entity;
  };

  /**
   * Load paginated lightweight summaries for a list of series, season, or episode references
   * using the shared `loadPagination` mechanism (`categorySeries[categoryKey]`).
   * @param {string} categoryKey
   * @param {Array<*>} refs
   * @param {import('../base/pagination.js').PaginationParams} [params={}]
   * @returns {Promise<Array<any>>}
   */
  loadSeriesMediaFromRefs = (categoryKey, refs, params = {}) =>
    this._loadMediaRefsPage({
      categoryKey,
      listMapProp: 'categorySeries',
      refs,
      loadItem: (target, language, force) => this.loadSeriesMediaSummary(target, { language, force }),
      params
    });

  /**
   * Load full TV series details by ID
   * @param {number|string|null|undefined|{ seriesId?: number|string, id?: number|string, appendAggregateCredits?: boolean, language?: string, force?: boolean }} seriesIdOrParams
   * @param {boolean} [appendAggregateCredits=true]
   * @param {string} [language]
   * @returns {Promise<import('../../models/Series.js').Series|null>}
   */
  loadSeriesDetails = async (seriesIdOrParams, appendAggregateCredits = true, language = this.language) => {
    const isOptionsObject = typeof seriesIdOrParams === 'object' && seriesIdOrParams !== null;
    const seriesId = isOptionsObject
      ? (seriesIdOrParams.seriesId ?? seriesIdOrParams.id)
      : seriesIdOrParams;

    if (seriesId === null || seriesId === undefined || !isValidNumericParam(seriesId)) return null;

    const params = isOptionsObject
      ? {
          seriesId,
          appendAggregateCredits: seriesIdOrParams.appendAggregateCredits ?? true,
          language: seriesIdOrParams.language || this.language,
          ...(seriesIdOrParams.force ? { force: true } : {})
        }
      : { seriesId, appendAggregateCredits, language };

    const requestToken = {};
    this._latestSeriesRequest = requestToken;
    /** @type {string|null} */
    let requestError = null;
    const series = await this.runAsync(
      'loadSeriesDetails',
      async () => {
        this.setState({ requestedSeriesId: seriesId, seriesError: null });
        try {
          return await this.repository.getSeriesDetails(params);
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (selectedSeries) => ({ selectedSeries, seriesError: null })
    );

    if (series === null && this._latestSeriesRequest === requestToken && requestError !== null) {
      this.setState({ seriesError: requestError });
    }
    return series;
  };

  /**
   * Load season details including all episodes
   * @param {number|string|null|undefined|{ seriesId?: number|string, id?: number|string, seasonNumber?: number|string, appendAggregateCredits?: boolean, language?: string, force?: boolean }} seriesIdOrParams
   * @param {number|string} [seasonNumber]
   * @param {boolean} [appendAggregateCredits=true]
   * @param {string} [language]
   * @returns {Promise<import('../../models/Season.js').Season|null>}
   */
  loadSeasonDetails = async (seriesIdOrParams, seasonNumber = undefined, appendAggregateCredits = true, language = this.language) => {
    const isOptionsObject = typeof seriesIdOrParams === 'object' && seriesIdOrParams !== null;
    const seriesId = isOptionsObject
      ? (seriesIdOrParams.seriesId ?? seriesIdOrParams.id)
      : seriesIdOrParams;
    const resolvedSeasonNumber = isOptionsObject
      ? seriesIdOrParams.seasonNumber
      : seasonNumber;

    if (
      seriesId === null
      || seriesId === undefined
      || resolvedSeasonNumber === null
      || resolvedSeasonNumber === undefined
      || !isValidSeasonRoute(seriesId, resolvedSeasonNumber)
    ) {
      return null;
    }

    const params = isOptionsObject
      ? {
          seriesId,
          seasonNumber: resolvedSeasonNumber,
          appendAggregateCredits: seriesIdOrParams.appendAggregateCredits ?? true,
          language: seriesIdOrParams.language || this.language,
          ...(seriesIdOrParams.force ? { force: true } : {})
        }
      : { seriesId, seasonNumber: resolvedSeasonNumber, appendAggregateCredits, language };

    const request = { seriesId, seasonNumber: resolvedSeasonNumber, error: /** @type {string|null} */ (null) };
    /** @type {string|null} */
    let requestError = null;
    const season = await this.runAsync(
      'loadSeasonDetails',
      async () => {
        this.setState({ requestedSeason: request });
        try {
          return await this.repository.getSeasonDetails(params);
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (selectedSeason) => ({ selectedSeason })
    );
    if (season === null && this.state.requestedSeason === request && requestError !== null) {
      this.setState({ requestedSeason: { ...request, error: requestError } });
    }
    return season;
  };

  /**
   * Load individual episode details
   * @param {number|string|null|undefined|{ seriesId?: number|string, id?: number|string, seasonNumber?: number|string, episodeNumber?: number|string, appendCredits?: boolean, language?: string, force?: boolean }} seriesIdOrParams
   * @param {number|string} [seasonNumber]
   * @param {number|string} [episodeNumber]
   * @param {boolean} [appendCredits=true]
   * @param {string} [language]
   * @returns {Promise<import('../../models/Episode.js').Episode|null>}
   */
  loadEpisodeDetails = async (
    seriesIdOrParams,
    seasonNumber = undefined,
    episodeNumber = undefined,
    appendCredits = true,
    language = this.language
  ) => {
    const isOptionsObject = typeof seriesIdOrParams === 'object' && seriesIdOrParams !== null;
    const seriesId = isOptionsObject
      ? (seriesIdOrParams.seriesId ?? seriesIdOrParams.id)
      : seriesIdOrParams;
    const resolvedSeasonNumber = isOptionsObject
      ? seriesIdOrParams.seasonNumber
      : seasonNumber;
    const resolvedEpisodeNumber = isOptionsObject
      ? seriesIdOrParams.episodeNumber
      : episodeNumber;

    if (
      seriesId === null
      || seriesId === undefined
      || resolvedSeasonNumber === null
      || resolvedSeasonNumber === undefined
      || resolvedEpisodeNumber === null
      || resolvedEpisodeNumber === undefined
      || !isValidEpisodeRoute(seriesId, resolvedSeasonNumber, resolvedEpisodeNumber)
    ) {
      return null;
    }

    const params = isOptionsObject
      ? {
          seriesId,
          seasonNumber: resolvedSeasonNumber,
          episodeNumber: resolvedEpisodeNumber,
          appendCredits: seriesIdOrParams.appendCredits ?? true,
          language: seriesIdOrParams.language || this.language,
          ...(seriesIdOrParams.force ? { force: true } : {})
        }
      : {
          seriesId,
          seasonNumber: resolvedSeasonNumber,
          episodeNumber: resolvedEpisodeNumber,
          appendCredits,
          language
        };

    const request = {
      seriesId,
      seasonNumber: resolvedSeasonNumber,
      episodeNumber: resolvedEpisodeNumber,
      error: /** @type {string|null} */ (null)
    };
    /** @type {string|null} */
    let requestError = null;
    const episode = await this.runAsync(
      'loadEpisodeDetails',
      async () => {
        this.setState({ requestedEpisode: request });
        try {
          return await this.repository.getEpisodeDetails(params);
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (selectedEpisode) => ({ selectedEpisode })
    );
    if (episode === null && this.state.requestedEpisode === request && requestError !== null) {
      this.setState({ requestedEpisode: { ...request, error: requestError } });
    }
    return episode;
  };

  /** Loading belongs to the requested route and operation, not to every request sharing this ViewModel. */
  isSeriesLoading = (seriesId) => this._isEntityDetailLoading('loadSeriesDetails', this.state.requestedSeriesId, seriesId);

  isSeasonLoading = (seriesId, seasonNumber) => {
    if (!isValidSeasonRoute(seriesId, seasonNumber)) {
      return false;
    }
    const request = this.state.requestedSeason;
    return !request || String(request.seriesId) !== String(seriesId)
      || Number(request.seasonNumber) !== Number(seasonNumber)
      || this._pendingOperations.has('loadSeasonDetails');
  };

  isEpisodeLoading = (seriesId, seasonNumber, episodeNumber) => {
    if (!isValidEpisodeRoute(seriesId, seasonNumber, episodeNumber)) {
      return false;
    }
    const request = this.state.requestedEpisode;
    return !request || String(request.seriesId) !== String(seriesId)
      || Number(request.seasonNumber) !== Number(seasonNumber)
      || Number(request.episodeNumber) !== Number(episodeNumber)
      || this._pendingOperations.has('loadEpisodeDetails');
  };

  /** Resolve the current episode by route identity; detail retrieval remains a repository operation. */
  getEpisodeForRoute = (seriesId, seasonNumber, episodeNumber) => {
    if (!isValidEpisodeRoute(seriesId, seasonNumber, episodeNumber)) {
      return null;
    }
    const episode = this.state.selectedEpisode;
    return episode && String(episode.seriesId) === String(seriesId)
      && Number(episode.seasonNumber) === Number(seasonNumber)
      && Number(episode.episodeNumber) === Number(episodeNumber) ? episode : null;
  };

  /**
   * Derive deduplicated related TV series in TMDB order from the loaded detail model.
   * @param {Series|null|undefined} series
   * @returns {Array<Series>}
   */
  getRelatedSeries = (series) => this._extractRelatedMedia(series, Series);

  /**
   * Derive disjoint cast and cameo lists synchronously from an already-loaded Series model.
   * @param {Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes]
   * @param {number} [options.minPopularity]
   * @returns {{ cast: Array<Object>, cameos: Array<import('../../models/Cameo.js').Cameo> }}
   */
  getSeriesCastAndCameos = (series, options = {}) => {
    if (!series) return { cast: [], cameos: [] };
    const cameos = extractCameosFromSeriesCast(series, options);
    return { cast: excludeCameosFromCast(series.cast, cameos), cameos };
  };

  /**
   * Derive disjoint cast and cameo lists synchronously from an already-loaded Episode model.
   * @param {import('../../models/Episode.js').Episode|Object|null} episode
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {{ cast: Array<Object>, cameos: Array<import('../../models/Cameo.js').Cameo> }}
   */
  getEpisodeCastAndCameos = (episode, { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}) => {
    if (!episode) return { cast: [], cameos: [] };
    const cameos = extractCameosFromGuestStars(episode.guestStars, minPopularity).filter((star) => star.isCameoHighlight);
    return { cast: excludeCameosFromCast(episode.cast, cameos), cameos };
  };
}

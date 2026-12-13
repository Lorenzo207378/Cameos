import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Series } from '../../models/Series.js';
import { Season } from '../../models/Season.js';
import { Episode } from '../../models/Episode.js';
import { isMediaUpcoming } from '../../models/utils/modelUtils.js';
import { EXCLUDED_TV_WITH_TALK_GENRES_PARAM } from '../../models/utils/mediaLabels.js';
import { SERIES_CATEGORY_CONFIG } from '../../utils/media/mediaCategoryConfig.js';
import { findUpcomingSeason } from './upcomingSeason.js';
import { MediaCatalogBackend } from '../base/MediaCatalogBackend.js';

/**
 * Insert extra items at random positions into a shallow copy of baseList.
 * @template T
 * @param {Array<T>} baseList
 * @param {Array<T>} extraItems
 * @returns {Array<T>}
 */
function insertRandomly(baseList, extraItems) {
  const merged = [...baseList];
  for (const item of extraItems) {
    const index = Math.floor(Math.random() * (merged.length + 1));
    merged.splice(index, 0, item);
  }
  return merged;
}

/**
 * SeriesBackend
 * Scope: Handles TV series listing, searching, filtering, and hierarchical navigation (series -> seasons -> episodes).
 * Transforms UI parameters into TMDB API calls via ApiService and returns typed domain models (Series, Season, Episode).
 */
export class SeriesBackend extends MediaCatalogBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   */
  constructor(apiService = defaultApiService) {
    super(apiService, 'tv');
  }

  /**
   * Enrich a returning series candidate with its upcoming season (> 1) details.
   * @param {Object} item
   * @param {string} today
   * @param {string} [language]
   * @returns {Promise<Object|null>}
   */
  async _enrichUpcomingSeasonItem(item, today, language) {
    if (!item?.id) return null;
    try {
      const detail = await this.apiService.getTvSeriesSummary(item.id, { language });
      const upcomingSeason = findUpcomingSeason(detail, today);
      if (!upcomingSeason) return null;
      return { ...item, status: detail.status || item.status || '', upcomingSeason };
    } catch {
      return null;
    }
  }

  /**
   * Get brand-new upcoming TV series whose first air date is strictly in the future (1 GET, no N+1).
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async getNewUpcomingSeries({ page = 1, language = undefined } = {}) {
    /** @type {import('../../service/ApiServiceHelpers.js').ApiPage} */
    const data = await this.apiService.getUpcomingSeries({
      page,
      language,
      without_genres: EXCLUDED_TV_WITH_TALK_GENRES_PARAM
    });
    const today = new Date().toISOString().slice(0, 10);
    const futureSeries = (data.results || []).filter((item) => isMediaUpcoming(item, today));
    return this._mapPaginatedResults({ ...data, results: futureSeries }, (item) => new Series(item));
  }

  /**
   * Get already-aired returning TV series with a future season (season_number > 1).
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async getUpcomingSeasons({ page = 1, language = undefined } = {}) {
    const today = new Date().toISOString().slice(0, 10);
    /** @type {import('../../service/ApiServiceHelpers.js').ApiPage} */
    const data = await this.apiService.discoverTv({
      sort_by: 'popularity.desc',
      'air_date.gte': today,
      'first_air_date.lte': today,
      with_status: '0',
      without_genres: EXCLUDED_TV_WITH_TALK_GENRES_PARAM,
      page,
      language
    });

    // La concorrenza HTTP e' gestita centralmente dalla coda di ApiService.
    const enriched = await Promise.all(
      (data.results || []).map((item) => this._enrichUpcomingSeasonItem(item, today, language))
    );

    const returningSeries = enriched.filter((item) => Boolean(item) && isMediaUpcoming(item, today));
    return this._mapPaginatedResults({ ...data, results: returningSeries }, (item) => new Series(item));
  }

  /**
   * Get upcoming TV series combining brand-new series and returning seasons (inserted at random positions).
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async getUpcomingSeries({ page = 1, language = undefined } = {}) {
    const [newSeriesData, upcomingSeasonsData] = await Promise.all([
      this.getNewUpcomingSeries({ page, language }),
      this.getUpcomingSeasons({ page, language }).catch(() => ({ page, total_pages: 1, total_results: 0, results: [] }))
    ]);

    return {
      ...newSeriesData,
      page,
      total_pages: Math.max(newSeriesData.total_pages || 1, upcomingSeasonsData.total_pages || 1),
      results: insertRandomly(newSeriesData.results, upcomingSeasonsData.results)
    };
  }

  /**
   * Get TV series by category/genre
   * @param {string} categoryKey
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {string} [params.sortBy='popularity.desc']
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async getSeriesByCategory(categoryKey, params = {}) {
    return this._getMediaByCategory(SERIES_CATEGORY_CONFIG, categoryKey, params, {
      dateField: 'first_air_date.lte',
      getUpcoming: (opts) => this.getUpcomingSeries(opts),
      discoverCall: (queryParams) => this.apiService.discoverTv(queryParams),
      ModelClass: Series
    });
  }

  /**
   * Get trending TV series (today, this week or this month)
   * @param {Object} [params={}]
   * @param {string} [params.timeWindow='month']
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {boolean} [params.onlyReleased]
   * @param {number} [params.limit=10]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async getTrendingSeries(params = {}) {
    return this._getTrendingMedia(params, {
      dateFields: ['firstAirDate', 'first_air_date'],
      trendingCall: (timeWindow, opts) => this.apiService.getTrendingTv(timeWindow, opts),
      ModelClass: Series
    });
  }

  /**
   * Search TV series by title or genre.
   * @param {import('../../utils/media/search.js').MediaSearchParams} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async searchSeries(params = {}) {
    // Blank spaces are removed by the shared search normalizer.
    return this._searchMedia('tv', params, Series);
  }

  /**
   * Get TV series details with seasons list and aggregate credits as domain Model
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {boolean} [params.appendAggregateCredits=true]
   * @param {string} [params.language]
   * @returns {Promise<Series>}
   */
  async getSeriesDetails({ seriesId, appendAggregateCredits = true, language } = {}) {
    if (!seriesId) throw new Error('seriesId is required');

    const data = await this.apiService.getTvSeriesDetails(seriesId, {
      append_to_response: appendAggregateCredits ? 'aggregate_credits,watch/providers,videos,recommendations,similar' : '',
      language
    });

    return new Series(data);
  }

  /**
   * Get season details including all episodes and guest stars as domain Model
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {boolean} [params.appendAggregateCredits=true]
   * @param {string} [params.language]
   * @returns {Promise<Season>}
   */
  async getSeasonDetails({ seriesId, seasonNumber, appendAggregateCredits = true, language } = {}) {
    if (seriesId === undefined || seasonNumber === undefined) {
      throw new Error('seriesId and seasonNumber are required');
    }

    /** @type {ConstructorParameters<typeof Season>[0]} */
    const data = await this.apiService.getSeasonDetails(seriesId, seasonNumber, {
      append_to_response: appendAggregateCredits ? 'aggregate_credits,videos' : '',
      language
    });

    return new Season({ ...data, seriesId });
  }

  /**
   * Get individual episode details with credits as domain Model
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number|string} [params.episodeNumber]
   * @param {boolean} [params.appendCredits=true]
   * @param {string} [params.language]
   * @returns {Promise<Episode>}
   */
  async getEpisodeDetails({ seriesId, seasonNumber, episodeNumber, appendCredits = true, language } = {}) {
    if (seriesId === undefined || seasonNumber === undefined || episodeNumber === undefined) {
      throw new Error('seriesId, seasonNumber and episodeNumber are required');
    }

    /** @type {Record<string, any>} */
    const data = await this.apiService.getEpisodeDetails(seriesId, seasonNumber, episodeNumber, {
      append_to_response: appendCredits ? 'credits,videos' : '',
      language
    });

    return new Episode({ ...data, seriesId, seasonNumber });
  }
}

export const seriesBackend = new SeriesBackend();

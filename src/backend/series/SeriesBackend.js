import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Series } from '../../models/Series.js';
import { Season } from '../../models/Season.js';
import { Episode } from '../../models/Episode.js';
import { TALK_SHOW_GENRE_ID, getExcludedGenresParam, isExcludedMedia } from '../../utils/media/mediaLabels.js';
import { SERIES_CATEGORY_CONFIG } from '../../utils/media/mediaCategoryConfig.js';
import { MediaCatalogBackend } from '../base/MediaCatalogBackend.js';
import { mediaKey } from '../../utils/media/mediaReference.js';

const GENERIC_SEASON_NAME_REGEX = /^(stagione|season)\s+\d+$/i;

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
    merged.splice(Math.floor(Math.random() * (merged.length + 1)), 0, item);
  }
  return merged;
}

/**
 * Identify the next upcoming season (> 1) for a returning TV series.
 * @param {Record<string, any>|null|undefined} detail
 * @param {string} today
 * @returns {{ seasonNumber: number, name: string|null, airDate: string }|null}
 */
export function findUpcomingSeason(detail, today) {
  if (!detail) return null;

  const futureSeason = (detail.seasons || []).find(
    (season) => (season.season_number ?? season.seasonNumber) > 1 && season.air_date && season.air_date >= today
  );
  if (futureSeason) {
    const trimmed = typeof futureSeason.name === 'string' ? futureSeason.name.trim() : '';
    const name = trimmed && !GENERIC_SEASON_NAME_REGEX.test(trimmed) ? trimmed : null;
    return {
      seasonNumber: futureSeason.season_number ?? futureSeason.seasonNumber,
      name,
      airDate: futureSeason.air_date
    };
  }

  const nextEpisode = detail.next_episode_to_air;
  if (nextEpisode?.episode_number === 1 && nextEpisode.season_number > 1 && nextEpisode.air_date >= today) {
    return { seasonNumber: nextEpisode.season_number, name: null, airDate: nextEpisode.air_date };
  }
  return null;
}

/**
 * SeriesBackend
 * Scope: Handles TV series listing, searching, filtering, and hierarchical navigation (series -> seasons -> episodes).
 * Transforms UI parameters into TMDB API calls via ApiService and returns typed domain models (Series, Season, Episode).
 * @extends {MediaCatalogBackend<Series>}
 */
export class SeriesBackend extends MediaCatalogBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   * @param {import('../reviews/ReviewBackend.js').ReviewBackend} [reviewBackend]
   */
  constructor(apiService = defaultApiService, reviewBackend = undefined) {
    super(apiService, 'tv', Series, reviewBackend);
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
  _getNewUpcomingSeries(params = {}) {
    return this._getUpcomingMedia(params, TALK_SHOW_GENRE_ID);
  }

  /**
   * Get already-aired returning TV series with a future season (season_number > 1).
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async _getUpcomingSeasons({ page = 1, language = undefined } = {}) {
    const today = new Date().toISOString().slice(0, 10);
    /** @type {import('../../service/ApiServiceHelpers.js').ApiPage} */
    const data = await this.apiService.discoverTv({
      sort_by: 'popularity.desc',
      'air_date.gte': today,
      'first_air_date.lte': today,
      with_status: '0',
      without_genres: getExcludedGenresParam('tv', TALK_SHOW_GENRE_ID),
      page,
      language
    });

    // Scarta i candidati esclusi prima di avviare le chiamate `/tv/{id}`
    const candidates = (data.results || []).filter((item) => !isExcludedMedia(item, TALK_SHOW_GENRE_ID));
    const enriched = await Promise.all(
      candidates.map((item) => this._enrichUpcomingSeasonItem(item, today, language))
    );

    const returningSeries = enriched.filter(Boolean);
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
      this._getNewUpcomingSeries({ page, language }),
      this._getUpcomingSeasons({ page, language }).catch(() => ({ page, total_pages: 1, total_results: 0, results: [] }))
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
  getSeriesByCategory(categoryKey, params = {}) {
    if (categoryKey === 'upcoming') {
      return this.getUpcomingSeries(params);
    }
    return this._getMediaByCategory(SERIES_CATEGORY_CONFIG, categoryKey, params);
  }

  /**
   * Get trending TV series from the last 30 days
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {number} [params.limit=10]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  getTrendingSeries(params = {}) {
    return this._getTrendingMedia(params);
  }

  /**
   * Search TV series by title.
   * @param {{ query?: string, page?: number, language?: string }} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  searchSeries(params = {}) {
    return this._searchMedia(params);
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

    const [data, community] = await Promise.all([
      this.apiService.getTvSeriesDetails(seriesId, {
        append_to_response: appendAggregateCredits ? 'aggregate_credits,watch/providers,videos,recommendations,similar' : '',
        language
      }),
      appendAggregateCredits ? this._getCommunityData(mediaKey('tv', seriesId)) : null
    ]);

    return new Series({ ...data, ...community });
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

    const [data, community] = await Promise.all([
      this.apiService.getSeasonDetails(seriesId, seasonNumber, {
        append_to_response: appendAggregateCredits ? 'aggregate_credits,videos' : '',
        language
      }),
      appendAggregateCredits ? this._getCommunityData(mediaKey('season', seriesId, seasonNumber)) : null
    ]);

    return new Season({ ...data, seriesId, ...community });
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

    const [data, community] = await Promise.all([
      this.apiService.getEpisodeDetails(seriesId, seasonNumber, episodeNumber, {
        append_to_response: appendCredits ? 'credits,videos' : '',
        language
      }),
      appendCredits ? this._getCommunityData(mediaKey('episode', seriesId, seasonNumber, episodeNumber)) : null
    ]);

    return new Episode({ ...data, seriesId, seasonNumber, ...community });
  }
}

export const seriesBackend = new SeriesBackend();

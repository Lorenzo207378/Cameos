import { MediaCatalogRepository } from '../base/MediaCatalogRepository.js';
import { seriesBackend as defaultSeriesBackend } from '../../backend/series/SeriesBackend.js';
import { indexedDBService as defaultStorage, STORES } from '../../storage/IndexedDBService.js';
import { Series } from '../../models/Series.js';
import { Season } from '../../models/Season.js';
import { Episode } from '../../models/Episode.js';
import { isMediaUpcoming } from '../../models/utils/modelUtils.js';

/**
 * SeriesRepository
 * Manages TV Series, Seasons, and Episodes persistence in IndexedDB with Network-First strategy
 * and automatic fallback to local storage when offline or on API errors.
 */
export class SeriesRepository extends MediaCatalogRepository {
  /**
   * @param {import('../../backend/series/SeriesBackend.js').SeriesBackend} [backend]
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   */
  constructor(backend = defaultSeriesBackend, storage = defaultStorage) {
    super(backend, storage, 'tv');
    /** @type {import('../../backend/series/SeriesBackend.js').SeriesBackend} */
    this.backend = backend;
  }

  /**
   * @param {number|string} seriesId
   * @param {string} [language]
   * @returns {string}
   */
  _seriesKey(seriesId, language) {
    return `series:${Number(seriesId)}:${this.normalizeLanguage(language)}`;
  }

  /**
   * @param {number|string} seriesId
   * @param {number|string} seasonNumber
   * @param {string} [language]
   * @returns {string}
   */
  _seasonKey(seriesId, seasonNumber, language) {
    return `season:${Number(seriesId)}:${Number(seasonNumber)}:${this.normalizeLanguage(language)}`;
  }

  /**
   * @param {number|string} seriesId
   * @param {number|string} seasonNumber
   * @param {number|string} episodeNumber
   * @param {string} [language]
   * @returns {string}
   */
  _episodeKey(seriesId, seasonNumber, episodeNumber, language) {
    return `episode:${Number(seriesId)}:${Number(seasonNumber)}:${Number(episodeNumber)}:${this.normalizeLanguage(language)}`;
  }

  /**
   * @param {Array<Series>} [seriesList=[]]
   * @param {string} [language]
   * @returns {Promise<void>}
   */
  async _saveSeriesItemsFromList(seriesList = [], language = undefined) {
    await this._cacheEntitiesFromList(STORES.SERIES, seriesList, language, (id, lang) => this._seriesKey(id, lang));
  }

  /**
   * Get upcoming TV series with future first air date (Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  async getUpcomingSeries(params = {}) {
    const response = await this._executeMediaCatalogPage(Series, {
      prefix: 'upcoming_series',
      queryParams: { page: params.page ?? 1 },
      language: params.language,
      force: params.force,
      fetchRemote: (lang) => this.backend.getUpcomingSeries({ ...params, language: lang }),
      saveItems: (results, lang) => this._saveSeriesItemsFromList(results, lang)
    });

    const today = new Date().toISOString().slice(0, 10);
    return {
      ...response,
      results: (response?.results || []).filter((series) => isMediaUpcoming(series, today))
    };
  }

  /**
   * Get TV series by category (Network-First + IndexedDB Fallback)
   * @param {string} categoryKey
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.sortBy='popularity.desc']
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  getSeriesByCategory(categoryKey, params = {}) {
    return this._executeMediaCatalogPage(Series, {
      prefix: `category_series_${categoryKey}`,
      queryParams: {
        categoryKey,
        page: params.page ?? 1,
        // Keep existing cache keys for the default ordering while isolating custom sorts.
        ...(params.sortBy && params.sortBy !== 'popularity.desc' ? { sortBy: params.sortBy } : {})
      },
      language: params.language,
      force: params.force,
      fetchRemote: (lang) => this.backend.getSeriesByCategory(categoryKey, { ...params, language: lang }),
      saveItems: (results, lang) => this._saveSeriesItemsFromList(results, lang)
    });
  }

  /**
   * Get trending TV series (Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {number} [params.limit=10]
   * @param {boolean} [params.force=false]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  getTrendingSeries(params = {}) {
    const limit = params.limit ?? 10;
    return this._executeMediaCatalogPage(Series, {
      prefix: 'trending_series',
      queryParams: {
        page: params.page ?? 1,
        limit
      },
      language: params.language,
      force: params.force,
      fetchRemote: (lang) => this.backend.getTrendingSeries({ ...params, limit, language: lang }),
      saveItems: (results, lang) => this._saveSeriesItemsFromList(results, lang)
    });
  }

  /**
   * Search TV series by title (online via TMDB, offline via local `STORES.SERIES`).
   * @param {{ query?: string, page?: number, language?: string }} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Series> }>}
   */
  searchSeries(params = {}) {
    return this._executeMediaSearch(params, Series, {
      fetchRemote: (search) => this.backend.searchSeries(search),
      saveItems: (results, language) => this._saveSeriesItemsFromList(results, language)
    });
  }

  /**
   * Get TV series details with seasons and aggregate credits (Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {boolean} [params.appendAggregateCredits=true]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Series>}
   */
  async getSeriesDetails(params = {}) {
    const { seriesId, language } = params;
    if (!seriesId) throw new Error('seriesId is required');
    const lang = this.normalizeLanguage(language);

    return this._executeMediaDetails(Series, {
      storeName: STORES.SERIES,
      entityKey: this._seriesKey(seriesId, lang),
      targetKey: `tv:${Number(seriesId)}`,
      id: seriesId,
      language: lang,
      isComplete: params.appendAggregateCredits !== false,
      force: params.force,
      fetchRemote: () => this.backend.getSeriesDetails({ ...params, language: lang })
    });
  }

  /**
   * Get season details with episodes and guest stars (TTL + Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {boolean} [params.appendAggregateCredits=true]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Season>}
   */
  async getSeasonDetails(params = {}) {
    const { seriesId, seasonNumber, language, force = false } = params;
    if (seriesId === undefined || seasonNumber === undefined) {
      throw new Error('seriesId and seasonNumber are required');
    }
    const lang = this.normalizeLanguage(language);

    return this._executeMediaDetails(Season, {
      storeName: STORES.SEASONS,
      entityKey: this._seasonKey(seriesId, seasonNumber, lang),
      targetKey: `season:${Number(seriesId)}:${Number(seasonNumber)}`,
      extraFields: {
        seriesId: Number(seriesId),
        seasonNumber: Number(seasonNumber)
      },
      language: lang,
      isComplete: params.appendAggregateCredits !== false,
      force,
      fetchRemote: () => this.backend.getSeasonDetails({ ...params, language: lang }),
      onSave: async (freshSeason, savedLang) => {
        const episodeRecords = (freshSeason.episodes || []).map((ep) => ({
          cacheKey: this._episodeKey(seriesId, seasonNumber, ep.episodeNumber, savedLang),
          seriesId: Number(seriesId),
          seasonNumber: Number(seasonNumber),
          episodeNumber: Number(ep.episodeNumber),
          language: savedLang,
          isComplete: false,
          data: ep
        }));

        if (episodeRecords.length > 0) {
          await this.storage.putMany(STORES.EPISODES, episodeRecords, {
            shouldReplace: (existing) => !existing?.isComplete
          });
        }
      }
    });
  }

  /**
   * Get individual episode details (TTL + Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number|string} [params.episodeNumber]
   * @param {boolean} [params.appendCredits=true]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Episode>}
   */
  async getEpisodeDetails(params = {}) {
    const { seriesId, seasonNumber, episodeNumber, language, force = false } = params;
    if (seriesId === undefined || seasonNumber === undefined || episodeNumber === undefined) {
      throw new Error('seriesId, seasonNumber and episodeNumber are required');
    }
    const lang = this.normalizeLanguage(language);
    const isComplete = params.appendCredits !== false;

    const episode = await this._executeMediaDetails(Episode, {
      storeName: STORES.EPISODES,
      entityKey: this._episodeKey(seriesId, seasonNumber, episodeNumber, lang),
      targetKey: `episode:${Number(seriesId)}:${Number(seasonNumber)}:${Number(episodeNumber)}`,
      extraFields: {
        seriesId: Number(seriesId),
        seasonNumber: Number(seasonNumber),
        episodeNumber: Number(episodeNumber)
      },
      language: lang,
      isComplete,
      force,
      fetchRemote: () => this.backend.getEpisodeDetails({ ...params, language: lang })
    });

    if (isComplete && episode && !episode.seriesName) {
      const cachedSeries = await this.storage
        .get(STORES.SERIES, this._seriesKey(seriesId, lang))
        .catch(() => null);
      const cachedSeriesTitle = cachedSeries?.data?.originalName || cachedSeries?.data?.original_name || cachedSeries?.data?.name || '';
      if (cachedSeriesTitle) {
        episode.seriesName = cachedSeriesTitle;
      }
    }

    return episode;
  }
}

export const seriesRepository = new SeriesRepository();

import { MediaCatalogRepository, STORES } from '../MediaCatalogRepository.js';
import { cameoBackend as defaultCameoBackend } from '../../backend/cameos/CameoBackend.js';
import { DEFAULT_CAMEO_MIN_POPULARITY, MAX_SERIES_CAMEO_EPISODES } from '../../backend/cameos/cameoClassification.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';
import { Cameo, Movie, Season, Episode, isExcludedMedia } from '../../models/utils/index.js';

/**
 * CameoRepository
 * Manages Cameos persistence in IndexedDB across Series, Seasons, Episodes, Movies, and Actors
 * with Network-First strategy and automatic fallback to local storage when offline or on API errors.
 */
export class CameoRepository extends MediaCatalogRepository {
  /**
   * @param {import('../../backend/cameos/CameoBackend.js').CameoBackend} [backend]
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   */
  constructor(backend = defaultCameoBackend, storage = defaultStorage) {
    super(storage);
    this.backend = backend;
  }

  /**
   * Execute a Cameo list query (`Array<Cameo>`) with TTL caching in `STORES.CAMEOS`
   * @param {string} prefix
   * @param {{ language?: string, [key: string]: * }} keyParams
   * @param {Function} fetchRemote
   * @param {Object} [options={}]
   * @param {boolean} [options.force=false]
   * @returns {Promise<Array<Cameo>>}
   */
  async _executeCameoList(prefix, keyParams, fetchRemote, { force = false } = {}) {
    const lang = this.normalizeLanguage(keyParams.language);
    const cacheKey = this.buildCacheKey(prefix, {
      ...keyParams,
      language: lang
    });
    return this.executeCatalogQuery({
      storeName: STORES.CAMEOS,
      force,
      context: cacheKey,
      fetchRemote: async () => {
        const freshList = await fetchRemote(lang);
        return (freshList || []).filter((item) => !isExcludedMedia(item));
      },
      saveLocal: async (freshList) => {
        await this.storage.put(STORES.CAMEOS, { cacheKey, cachedAt: Date.now(), items: freshList });
      },
      getLocal: async (prefetchedRecord) => {
        const cached = prefetchedRecord !== undefined
          ? prefetchedRecord
          : await this.storage.get(STORES.CAMEOS, cacheKey);
        return cached?.items
          ? cached.items.map((item) => new Cameo(item)).filter((c) => !isExcludedMedia(c))
          : null;
      }
    });
  }

  /**
   * Execute a structured Cameo query (`movie`, `episode`, `season`) with TTL caching in `STORES.CAMEOS`.
   * @private
   * @template T
   * @param {Object} options
   * @param {string} options.prefix
   * @param {Object} options.keyParams
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   * @param {Function} options.fetchRemote
   * @param {Function} [options.onSave]
   * @param {Function} options.mapCached
   * @returns {Promise<T>}
   */
  async _executeCameoEntity({ prefix, keyParams, language = undefined, force = false, fetchRemote, onSave = undefined, mapCached }) {
    const lang = this.normalizeLanguage(language);
    const cacheKey = this.buildCacheKey(prefix, { ...keyParams, language: lang });

    return this.executeCatalogQuery({
      storeName: STORES.CAMEOS,
      force,
      context: cacheKey,
      fetchRemote: () => fetchRemote(lang),
      saveLocal: async (freshData) => {
        const now = Date.now();
        await this.storage.put(STORES.CAMEOS, { cacheKey, cachedAt: now, data: freshData });
        if (onSave) {
          await onSave(freshData, lang, now);
        }
      },
      getLocal: async (prefetchedRecord) => {
        const cached = prefetchedRecord !== undefined
          ? prefetchedRecord
          : await this.storage.get(STORES.CAMEOS, cacheKey);
        return cached?.data ? mapCached(cached.data) : null;
      }
    });
  }

  /**
   * Helper algorithm to inspect guest stars array and classify cameos
   * @param {Array<Object>} [guestStars=[]]
   * @param {number} [minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Array<Cameo>}
   */
  extractCameosFromGuestStars(guestStars = [], minPopularity = DEFAULT_CAMEO_MIN_POPULARITY) {
    return this.backend.extractCameosFromGuestStars(guestStars, minPopularity);
  }

  /**
   * Synchronously derive movie cameos from an already-loaded Movie model without network/storage I/O.
   * @param {Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {Array<Cameo>}
   */
  extractCameosFromMovie(movie, options = {}) {
    return this.backend.extractCameosFromMovie(movie, options);
  }

  /**
   * Synchronously derive series cameos from an already-loaded Series model without network/storage I/O.
   * @param {import('../../models/Series.js').Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @returns {Array<Cameo>}
   */
  extractCameosFromSeries(series, options = {}) {
    return this.backend.extractCameosFromSeries(series, options);
  }

  /**
   * Get movie cameos by analyzing cast credits and billing order (Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.movieId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<{ movie: Movie, cameos: Array<Cameo>, allCast: Array<Cameo> }>}
   */
  async getMovieCameos(params = {}) {
    const { movieId, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, force = false } = params;
    if (!movieId) throw new Error('movieId is required');

    return this._executeCameoEntity({
      prefix: 'movie_cameos',
      keyParams: { movieId: Number(movieId), minPopularity },
      language,
      force,
      fetchRemote: (lang) => this.backend.getMovieCameos({ ...params, language: lang }),
      onSave: async (freshData, lang, cachedAt) => {
        if (freshData.movie?.id) {
          await this.storage.putMany(
            STORES.MOVIES,
            [{
              cacheKey: `movie:${Number(freshData.movie.id)}:${lang}`,
              id: Number(freshData.movie.id),
              language: lang,
              isComplete: false,
              cachedAt,
              data: freshData.movie
            }],
            { shouldReplace: (existing) => !existing }
          );
        }
      },
      mapCached: (data) => ({
        movie: new Movie(data.movie),
        cameos: (data.cameos || []).map((c) => new Cameo(c)),
        allCast: (data.allCast || []).map((c) => new Cameo(c))
      })
    });
  }

  /**
   * Get all movie cameos for a given actor (TTL + Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorMovieCameos(params = {}) {
    const { personId, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, force = false } = params;
    if (!personId) throw new Error('personId is required');

    return this._executeCameoList(
      'actor_movie_cameos',
      { personId: Number(personId), minPopularity, language },
      (lang) => this.backend.getActorMovieCameos({ ...params, minPopularity, language: lang }),
      { force }
    );
  }

  /**
   * Get episode cameos with full badge classifications (TTL + Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number|string} [params.episodeNumber]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<{ episode: Episode, cameos: Array<Cameo>, allGuestStars: Array<Cameo> }>}
   */
  async getEpisodeCameos(params = {}) {
    const { seriesId, seasonNumber, episodeNumber, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, force = false } = params;
    if (seriesId === undefined || seasonNumber === undefined || episodeNumber === undefined) {
      throw new Error('seriesId, seasonNumber and episodeNumber are required');
    }

    return this._executeCameoEntity({
      prefix: 'episode_cameos',
      keyParams: {
        seriesId: Number(seriesId),
        seasonNumber: Number(seasonNumber),
        episodeNumber: Number(episodeNumber),
        minPopularity
      },
      language,
      force,
      fetchRemote: (lang) => this.backend.getEpisodeCameos({ ...params, language: lang }),
      onSave: async (freshData, lang, cachedAt) => {
        if (freshData.episode) {
          await this.storage.put(STORES.EPISODES, {
            cacheKey: `episode:${Number(seriesId)}:${Number(seasonNumber)}:${Number(episodeNumber)}:${lang}`,
            seriesId: Number(seriesId),
            seasonNumber: Number(seasonNumber),
            episodeNumber: Number(episodeNumber),
            language: lang,
            isComplete: true,
            cachedAt,
            data: freshData.episode
          });
        }
      },
      mapCached: (data) => ({
        episode: new Episode(data.episode),
        cameos: (data.cameos || []).map((c) => new Cameo(c)),
        allGuestStars: (data.allGuestStars || []).map((c) => new Cameo(c))
      })
    });
  }

  /**
   * Get all cameos across episodes of a season (TTL + Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<{ season: Season, episodesWithCameos: Array<Episode>, seasonCameos: Array<Cameo> }>}
   */
  async getSeasonCameos(params = {}) {
    const { seriesId, seasonNumber, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, force = false } = params;
    if (seriesId === undefined || seasonNumber === undefined) {
      throw new Error('seriesId and seasonNumber are required');
    }

    return this._executeCameoEntity({
      prefix: 'season_cameos',
      keyParams: {
        seriesId: Number(seriesId),
        seasonNumber: Number(seasonNumber),
        minPopularity
      },
      language,
      force,
      fetchRemote: (lang) => this.backend.getSeasonCameos({ ...params, language: lang }),
      onSave: async (freshData, lang, cachedAt) => {
        if (freshData.season) {
          await this.storage.put(STORES.SEASONS, {
            cacheKey: `season:${Number(seriesId)}:${Number(seasonNumber)}:${lang}`,
            seriesId: Number(seriesId),
            seasonNumber: Number(seasonNumber),
            language: lang,
            isComplete: true,
            cachedAt,
            data: freshData.season
          });
        }
      },
      mapCached: (data) => ({
        season: new Season(data.season),
        episodesWithCameos: (data.episodesWithCameos || []).map((ep) => new Episode(ep)),
        seasonCameos: (data.seasonCameos || []).map((c) => new Cameo(c))
      })
    });
  }

  /**
   * Detect cameos at the series level (Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number} [params.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<Cameo>>}
   */
  async getSeriesCameos(params = {}) {
    const { seriesId, maxEpisodes = MAX_SERIES_CAMEO_EPISODES, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, force = false } = params;
    if (!seriesId) throw new Error('seriesId is required');

    return this._executeCameoList(
      'series_cameos',
      { seriesId: Number(seriesId), maxEpisodes, minPopularity, language },
      (lang) => this.backend.getSeriesCameos({ ...params, language: lang }),
      { force }
    );
  }

  /**
   * Get all career TV cameos for a given actor (Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorCareerCameos(params = {}) {
    const { personId, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, force = false } = params;
    if (!personId) throw new Error('personId is required');

    return this._executeCameoList(
      'actor_career_cameos',
      { personId: Number(personId), minPopularity, language },
      (lang) => this.backend.getActorCareerCameos({ ...params, minPopularity, language: lang }),
      { force }
    );
  }

  /**
   * Alias for getActorCareerCameos
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorTVCameos(params = {}) {
    return this.getActorCareerCameos(params);
  }
}

export const cameoRepository = new CameoRepository();
export default CameoRepository;

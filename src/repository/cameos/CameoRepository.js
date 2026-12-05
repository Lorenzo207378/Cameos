import { BaseRepository, STORES } from '../BaseRepository.js';
import { cameoBackend as defaultCameoBackend } from '../../backend/cameos/CameoBackend.js';
import { DEFAULT_CAMEO_MIN_POPULARITY } from '../../backend/cameos/cameoClassification.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';
import { Cameo, isExcludedMedia } from '../../models/utils/index.js';

/**
 * CameoRepository
 * Manages synchronous cameo derivation from loaded Movie/Series models and IndexedDB-cached
 * actor career cameos with Network-First strategy and offline fallback.
 */
export class CameoRepository extends BaseRepository {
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
   * Synchronously derive movie cameos from an already-loaded Movie model without network/storage I/O.
   * @param {import('../../models/Movie.js').Movie|Object|null} movie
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
   * @param {number} [options.maxEpisodes]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @returns {Array<Cameo>}
   */
  extractCameosFromSeries(series, options = {}) {
    return this.backend.extractCameosFromSeries(series, options);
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
}

export const cameoRepository = new CameoRepository();
export default CameoRepository;

import { BaseRepository } from '../BaseRepository.js';
import { cameoBackend as defaultCameoBackend } from '../../backend/cameos/CameoBackend.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';

/**
 * CameoRepository
 * Manages synchronous cameo derivation from loaded Movie, Series, and Person models
 * without extra network or IndexedDB I/O (Option 1A).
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
   * Synchronously derive movie cameos from an already-loaded Movie model without network/storage I/O.
   * @param {import('../../models/Movie.js').Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractCameosFromMovie(movie, options = {}) {
    return this.backend.extractCameosFromMovie(movie, options);
  }

  /**
   * Synchronously derive series cameos from an already-loaded Series model without network/storage I/O.
   * @param {import('../../models/Series.js').Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes]
   * @param {number} [options.minPopularity]
   * @param {string} [options.language]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractCameosFromSeries(series, options = {}) {
    return this.backend.extractCameosFromSeries(series, options);
  }

  /**
   * Synchronously derive all career cameos (Movie + TV) from an already-loaded Person model without network/storage I/O.
   * @param {import('../../models/Person.js').Person|Object|null} person
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractActorCameos(person, options = {}) {
    return this.backend.extractActorCameos(person, options);
  }
}

export const cameoRepository = new CameoRepository();
export default CameoRepository;

import { BaseViewModel } from '../base/BaseViewModel.js';
import { cameoRepository as defaultCameoRepository } from '../../repository/cameos/CameoRepository.js';
import { excludeCameosFromCast } from '../../utils/formatters.js';

/**
 * @typedef {Object} CameoViewModelState
 * @property {boolean} loading
 * @property {string|null} error
 * @property {boolean} isOffline
 * @property {string} language
 */

/**
 * CameoViewModel
 * MVVM ViewModel mediating between CameoRepository and UI components.
 * Derives movie/series cast & cameos and actor career cameos synchronously from loaded models (Option 1A).
 */
export class CameoViewModel extends BaseViewModel {
  /** @type {import('../../repository/cameos/CameoRepository.js').CameoRepository} */
  repository;

  /**
   * @param {import('../../repository/cameos/CameoRepository.js').CameoRepository} [repository]
   * @param {Object} [options={}]
   * @param {string} [options.language='it-IT']
   */
  constructor(repository = defaultCameoRepository, options = {}) {
    super({}, options);
    this.repository = repository;
  }

  /**
   * Convenience getter for typed state
   * @override
   * @returns {CameoViewModelState}
   */
  get state() {
    return /** @type {CameoViewModelState} */ (super.state);
  }

  /**
   * Derive cameos synchronously from an already-loaded Movie model without extra network requests.
   * @param {import('../../models/Movie.js').Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractMovieCameos = (movie, { minPopularity = undefined, language = this.language, excludeMainCast = true } = {}) => {
    if (!movie) return [];
    return this.repository.extractCameosFromMovie(movie, {
      ...(minPopularity !== undefined ? { minPopularity } : {}),
      language,
      excludeMainCast
    });
  };

  /**
   * Derive cameos synchronously from an already-loaded Series model without extra network requests.
   * @param {import('../../models/Series.js').Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes]
   * @param {number} [options.minPopularity]
   * @param {string} [options.language]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractSeriesCameos = (series, { maxEpisodes = undefined, minPopularity = undefined, language = this.language } = {}) => {
    if (!series) return [];
    return this.repository.extractCameosFromSeries(series, {
      ...(maxEpisodes !== undefined ? { maxEpisodes } : {}),
      ...(minPopularity !== undefined ? { minPopularity } : {}),
      language
    });
  };

  /**
   * Derive all career cameos (Movie + TV) synchronously from an already-loaded Person model without extra network requests.
   * @param {import('../../models/Person.js').Person|Object|null} person
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractActorCameos = (person, { minPopularity = undefined } = {}) => {
    if (!person) return [];
    return this.repository.extractActorCameos(person, {
      ...(minPopularity !== undefined ? { minPopularity } : {})
    });
  };

  /**
   * Derive disjoint cast and cameo lists synchronously from an already-loaded Movie model.
   * @param {import('../../models/Movie.js').Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {{ cast: Array<Object>, cameos: Array<import('../../models/Cameo.js').Cameo> }}
   */
  getMovieCastAndCameos = (movie, options = {}) => {
    if (!movie) return { cast: [], cameos: [] };
    const cameos = this.extractMovieCameos(movie, options);
    return { cast: excludeCameosFromCast(movie.cast, cameos), cameos };
  };

  /**
   * Derive disjoint cast and cameo lists synchronously from an already-loaded Series model.
   * @param {import('../../models/Series.js').Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes]
   * @param {number} [options.minPopularity]
   * @param {string} [options.language]
   * @returns {{ cast: Array<Object>, cameos: Array<import('../../models/Cameo.js').Cameo> }}
   */
  getSeriesCastAndCameos = (series, options = {}) => {
    if (!series) return { cast: [], cameos: [] };
    const cameos = series.cameos?.length ? series.cameos : this.extractSeriesCameos(series, options);
    return { cast: excludeCameosFromCast(series.cast, cameos), cameos };
  };
}

export default CameoViewModel;

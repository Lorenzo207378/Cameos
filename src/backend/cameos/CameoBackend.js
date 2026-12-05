import { apiService as defaultApiService } from '../../service/ApiService.js';
import {
  MAX_SERIES_CAMEO_EPISODES,
  DEFAULT_CAMEO_MIN_POPULARITY,
  extractCameosFromMovieCast,
  extractCameosFromSeriesCast,
  extractActorCareerCameos
} from './cameoClassification.js';

/**
 * CameoBackend
 * Ambito: derivazione sincrona camei da film/serie gia' caricati e recupero camei di carriera attore da TMDB.
 * Tutte le regole euristiche di classificazione restano confinate in `cameoClassification.js`.
 */
export class CameoBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   */
  constructor(apiService = defaultApiService) {
    this.apiService = apiService;
  }

  /**
   * Deriva in modo sincrono i camei di un film dal modello o payload gia' caricato.
   * @param {import('../../models/Movie.js').Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractCameosFromMovie(
    movie,
    { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = undefined, excludeMainCast = true } = {}
  ) {
    return extractCameosFromMovieCast(movie, {
      minPopularity,
      language: language || this.apiService.defaultLanguage,
      excludeMainCast
    }).cameos;
  }

  /**
   * Deriva in modo sincrono i camei di una serie TV dal modello o payload gia' caricato.
   * @param {import('../../models/Series.js').Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractCameosFromSeries(
    series,
    { maxEpisodes = MAX_SERIES_CAMEO_EPISODES, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = undefined } = {}
  ) {
    return extractCameosFromSeriesCast(series, {
      maxEpisodes,
      minPopularity,
      language: language || this.apiService.defaultLanguage
    });
  }

  /**
   * Recupera i camei cinematografici nella carriera di un attore.
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<Array<import('../../models/Cameo.js').Cameo>>}
   */
  async getActorMovieCameos({ personId = undefined, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = undefined } = {}) {
    return this._getActorCareerCameos(personId, language, 'movie', minPopularity);
  }

  /**
   * Recupera i camei televisivi nella carriera di un attore.
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<Array<import('../../models/Cameo.js').Cameo>>}
   */
  async getActorCareerCameos({ personId = undefined, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = undefined } = {}) {
    return this._getActorCareerCameos(personId, language, 'tv', minPopularity);
  }

  /**
   * Scarica i crediti di un attore e delega la classificazione a `cameoClassification.js`.
   * @param {number|string|undefined} personId
   * @param {string|undefined} language
   * @param {'movie'|'tv'} mediaType
   * @param {number} [minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Promise<Array<import('../../models/Cameo.js').Cameo>>}
   */
  async _getActorCareerCameos(personId, language, mediaType, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY) {
    if (!personId) throw new Error('personId is required');

    const personData = await this.apiService.getPersonDetails(personId, {
      append_to_response: `${mediaType}_credits`,
      language
    });

    return extractActorCareerCameos(personData, { mediaType, minPopularity });
  }
}

export const cameoBackend = new CameoBackend();
export default CameoBackend;

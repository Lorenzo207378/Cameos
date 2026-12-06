import { DEFAULT_LANGUAGE } from '../../utils/language/languages.js';
import {
  MAX_SERIES_CAMEO_EPISODES,
  DEFAULT_CAMEO_MIN_POPULARITY,
  extractCameosFromMovieCast,
  extractCameosFromSeriesCast,
  extractAllActorCareerCameos
} from './cameoClassification.js';

/**
 * CameoBackend
 * Ambito: derivazione sincrona camei da modelli film, serie TV e persona gia' caricati (Opzione 1A).
 * Tutte le regole euristiche di classificazione restano confinate in `cameoClassification.js`.
 */
export class CameoBackend {
  /**
   * @param {string|{ defaultLanguage?: string }} [defaultLanguage=DEFAULT_LANGUAGE]
   */
  constructor(defaultLanguage = DEFAULT_LANGUAGE) {
    this.defaultLanguage = typeof defaultLanguage === 'string'
      ? defaultLanguage
      : (defaultLanguage?.defaultLanguage || DEFAULT_LANGUAGE);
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
      language: language || this.defaultLanguage,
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
      language: language || this.defaultLanguage
    });
  }

  /**
   * Deriva in modo sincrono tutti i camei di carriera (film e serie TV) dal modello Person gia' caricato.
   * @param {import('../../models/Person.js').Person|Object|null} person
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Array<import('../../models/Cameo.js').Cameo>}
   */
  extractActorCameos(person, { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}) {
    return extractAllActorCareerCameos(person, { minPopularity });
  }
}

export const cameoBackend = new CameoBackend();
export default CameoBackend;

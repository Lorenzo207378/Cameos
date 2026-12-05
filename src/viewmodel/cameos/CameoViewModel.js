import { BaseViewModel } from '../BaseViewModel.js';
import { cameoRepository as defaultCameoRepository } from '../../repository/cameos/CameoRepository.js';
import { isExcludedMedia } from '../../models/utils/mediaLabels.js';
import { excludeCameosFromCast } from '../../utils/formatters.js';

/**
 * @typedef {Object} CameoViewModelState
 * @property {Array<import('../../models/Cameo.js').Cameo>} actorCameos
 * @property {boolean} loading
 * @property {string|null} error
 * @property {boolean} isOffline
 * @property {string} language
 */

/**
 * CameoViewModel
 * MVVM ViewModel mediating between CameoRepository and UI components.
 * Derives movie/series cast & cameos synchronously from loaded models and loads actor career cameos.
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
    super({ actorCameos: [] }, options);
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

  /**
   * Load all career cameos (Movie and TV) for a specific actor, deduplicated and sorted by popularity.
   * @param {number|string|{ personId?: number|string, language?: string, force?: boolean }} personIdOrParams
   * @param {string} [language]
   * @returns {Promise<Array<import('../../models/Cameo.js').Cameo>|null>}
   */
  loadActorCameos = async (personIdOrParams, language = this.language) => {
    // Supporta sia firma posizionale `(personId, language)` sia oggetto `{ personId, language, force }`.
    const isObject = typeof personIdOrParams === 'object' && personIdOrParams !== null;
    const personId = isObject ? personIdOrParams.personId : personIdOrParams;
    const lang = (isObject && personIdOrParams.language) || language;
    const force = isObject ? Boolean(personIdOrParams.force) : false;

    if (!personId) return [];

    return await this.runAsync(
      'loadActorCameos',
      async () => {
        // Scarica in parallelo i camei film e TV dell'attore; fallisce solo se entrambi vanno in errore.
        const requestParams = { personId, language: lang, ...(force ? { force: true } : {}) };
        const [movieResult, tvResult] = await Promise.allSettled([
          this.repository.getActorMovieCameos(requestParams),
          this.repository.getActorCareerCameos(requestParams)
        ]);

        if (movieResult.status === 'rejected' && tvResult.status === 'rejected') {
          throw movieResult.reason;
        }

        const movieCameos = movieResult.status === 'fulfilled' ? (movieResult.value || []) : [];
        const tvCameos = tvResult.status === 'fulfilled' ? (tvResult.value || []) : [];

        // Scarta contenuti esclusi, deduplica per coppia (mediaType, mediaId) e ordina per popolarita'.
        const seen = new Set();
        /** @type {Array<import('../../models/Cameo.js').Cameo>} */
        const combined = [];
        for (const cameo of [...movieCameos, ...tvCameos]) {
          if (!cameo || isExcludedMedia(cameo)) continue;
          const key = `${cameo?.mediaType || 'movie'}-${cameo?.mediaId || cameo?.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            combined.push(cameo);
          }
        }

        return combined.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
      },
      (actorCameos) => ({ actorCameos: actorCameos || [] })
    );
  };
}

export default CameoViewModel;

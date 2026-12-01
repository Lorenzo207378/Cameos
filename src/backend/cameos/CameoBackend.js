import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Cameo, Movie, Season, Episode } from '../../models/utils/index.js';
import { BaseBackend } from '../BaseBackend.js';
import {
  MAX_SERIES_CAMEO_EPISODES,
  DEFAULT_CAMEO_MIN_POPULARITY,
  sortCameosByPopularity,
  extractCameosFromGuestStars,
  extractCameosFromMovieCast,
  extractCameosFromSeriesCast,
  extractActorCareerCameos
} from './cameoClassification.js';

/**
 * CameoBackend
 * Ambito: recupero dati TMDB per camei su film, serie, stagioni, episodi e carriera attore.
 * Tutte le regole euristiche di classificazione restano confinate in `cameoClassification.js`.
 */
export class CameoBackend extends BaseBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   */
  constructor(apiService = defaultApiService) {
    super(apiService);
  }

  /**
   * Classifica i camei a partire da un elenco di guest star gia' caricato.
   * @param {Array<Object>} [guestStars=[]]
   * @param {number} [minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Array<Cameo>}
   */
  extractCameosFromGuestStars(guestStars = [], minPopularity = DEFAULT_CAMEO_MIN_POPULARITY) {
    return extractCameosFromGuestStars(guestStars, minPopularity);
  }

  /**
   * Deriva in modo sincrono i camei di un film dal modello o payload gia' caricato.
   * @param {Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {Array<Cameo>}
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
   * @returns {Array<Cameo>}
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
   * Scarica i crediti di un film e classifica i camei dal cast.
   * @param {Object} [params={}]
   * @param {number|string} [params.movieId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<{ movie: Movie, cameos: Array<Cameo>, allCast: Array<Cameo> }>}
   */
  async getMovieCameos({ movieId = undefined, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = undefined } = {}) {
    if (!movieId) throw new Error('movieId is required');

    /** @type {Record<string, any>} */
    const movieData = await this.apiService.getMovieDetails(movieId, {
      append_to_response: 'credits',
      language
    });

    const { cameos: highlightedCameos, allCast } = extractCameosFromMovieCast(movieData, {
      minPopularity,
      language: language || this.apiService.defaultLanguage,
      excludeMainCast: false
    });
    const movie = new Movie({ ...movieData, cameos: highlightedCameos });

    return {
      movie,
      cameos: movie.cameos,
      allCast
    };
  }

  /**
   * Scarica i crediti episodio e classifica le guest star come camei.
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number|string} [params.episodeNumber]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<{ episode: Episode, cameos: Array<Cameo>, allGuestStars: Array<Cameo> }>}
   */
  async getEpisodeCameos({
    seriesId = undefined,
    seasonNumber = undefined,
    episodeNumber = undefined,
    minPopularity = DEFAULT_CAMEO_MIN_POPULARITY,
    language = undefined
  } = {}) {
    if (seriesId === undefined || seasonNumber === undefined || episodeNumber === undefined) {
      throw new Error('seriesId, seasonNumber and episodeNumber are required');
    }

    /** @type {ConstructorParameters<typeof Episode>[0] & {credits?: {guest_stars?: Object[]}}} */
    const episodeData = await this.apiService.getEpisodeDetails(seriesId, seasonNumber, episodeNumber, {
      append_to_response: 'credits',
      language
    });

    const guestStars = episodeData.guest_stars || episodeData.credits?.guest_stars || [];
    const allGuestStars = extractCameosFromGuestStars(guestStars, minPopularity);
    const cameos = allGuestStars.filter((star) => star.isCameoHighlight);

    const episode = new Episode({
      ...episodeData,
      seriesId,
      seasonNumber,
      cameos
    });

    return {
      episode,
      cameos,
      allGuestStars
    };
  }

  /**
   * Scarica una stagione e aggrega i camei unici comparsi nei singoli episodi.
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<{ season: Season, episodesWithCameos: Array<Episode>, seasonCameos: Array<Cameo> }>}
   */
  async getSeasonCameos({
    seriesId = undefined,
    seasonNumber = undefined,
    minPopularity = DEFAULT_CAMEO_MIN_POPULARITY,
    language = undefined
  } = {}) {
    if (seriesId === undefined || seasonNumber === undefined) {
      throw new Error('seriesId and seasonNumber are required');
    }

    /** @type {Record<string, any>} */
    const seasonData = await this.apiService.getSeasonDetails(seriesId, seasonNumber, {
      append_to_response: 'aggregate_credits',
      language
    });

    const episodes = seasonData.episodes || [];
    const uniqueActorsMap = new Map();

    const episodesWithCameos = episodes.map((ep) => {
      const highlighted = extractCameosFromGuestStars(ep.guest_stars || [], minPopularity).filter(
        (actor) => actor.isCameoHighlight
      );

      for (const actor of highlighted) {
        if (!uniqueActorsMap.has(actor.id)) {
          uniqueActorsMap.set(
            actor.id,
            new Cameo({
              ...actor,
              appearedInEpisodes: [ep.episode_number]
            })
          );
        } else {
          uniqueActorsMap.get(actor.id).appearedInEpisodes.push(ep.episode_number);
        }
      }

      return new Episode({
        ...ep,
        seriesId,
        seasonNumber,
        cameos: highlighted
      });
    });

    const seasonCameos = sortCameosByPopularity(Array.from(uniqueActorsMap.values()));

    const season = new Season({
      ...seasonData,
      seriesId,
      seasonNumber,
      episodes: episodesWithCameos,
      seasonCameos
    });

    return {
      season,
      episodesWithCameos,
      seasonCameos
    };
  }

  /**
   * Scarica i crediti aggregati di una serie e classifica i camei.
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number} [params.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<Array<Cameo>>}
   */
  async getSeriesCameos({
    seriesId = undefined,
    maxEpisodes = MAX_SERIES_CAMEO_EPISODES,
    minPopularity = DEFAULT_CAMEO_MIN_POPULARITY,
    language = undefined
  } = {}) {
    if (!seriesId) throw new Error('seriesId is required');

    const seriesData = await this.apiService.getTvSeriesDetails(seriesId, {
      append_to_response: 'aggregate_credits',
      language
    });

    return extractCameosFromSeriesCast(
      { ...seriesData, id: seriesData.id ?? seriesId },
      {
        maxEpisodes,
        minPopularity,
        language: language || this.apiService.defaultLanguage
      }
    );
  }

  /**
   * Recupera i camei cinematografici nella carriera di un attore.
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<Array<Cameo>>}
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
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorCareerCameos({ personId = undefined, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = undefined } = {}) {
    return this._getActorCareerCameos(personId, language, 'tv', minPopularity);
  }

  /**
   * Alias esplicito per `getActorCareerCameos`.
   * @param {Object} [params={}]
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorTVCameos(params = {}) {
    return this.getActorCareerCameos(params);
  }

  /**
   * Scarica i crediti di un attore e delega la classificazione a `cameoClassification.js`.
   * @param {number|string|undefined} personId
   * @param {string|undefined} language
   * @param {'movie'|'tv'} mediaType
   * @param {number} [minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Promise<Array<Cameo>>}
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

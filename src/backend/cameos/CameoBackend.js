import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Cameo, Movie, Season, Episode, isExcludedMedia } from '../../models/utils/index.js';
import { dedupeCast } from '../../utils/formatters.js';
import { BaseBackend } from '../BaseBackend.js';
import {
  MAIN_CAST_CUTOFF,
  MAX_SERIES_CAMEO_EPISODES,
  DEFAULT_CAMEO_MIN_POPULARITY,
  CAMEO_ROLE_REGEX,
  analyzeCameoRole,
  resolveCameoBadge,
  sortCameosByPopularity,
  extractCameosFromGuestStars,
  extractCameosFromMovieCast,
  extractCameosFromSeriesCast
} from './cameoClassification.js';

/**
 * CameoBackend
 * Scope: Detection, filtering, scoring and ranking of cameos across series, seasons, episodes, and actor careers.
 * Implements domain cameo detection algorithms and returns typed domain models (Cameo, Movie, Series, Season, Episode).
 */
export class CameoBackend extends BaseBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   */
  constructor(apiService = defaultApiService) {
    super(apiService);
  }

  /**
   * Regular expressions for detecting cameo conventions in character names
   */
  static REGEX = CAMEO_ROLE_REGEX;

  /**
   * Analyze actor and character names for cameo, self-role, and voice-acting indicators
   * @param {string} [actorName='']
   * @param {string} [characterName='']
   * @returns {{ charName: string, isExplicitCameo: boolean, isSelf: boolean, isVoice: boolean }}
   */
  _analyzeRole(actorName = '', characterName = '') {
    return analyzeCameoRole(actorName, characterName);
  }

  /**
   * Sort cameo list by descending popularity
   * @param {Array<Cameo>} list
   * @returns {Array<Cameo>}
   */
  _sortByPopularity(list) {
    return sortCameosByPopularity(list);
  }

  /**
   * Resolve cameo badge label from role flags
   * @param {boolean} isSelf
   * @param {boolean} isExplicitCameo
   * @param {boolean} isFamousGuest
   * @param {string|null} [defaultFamousBadge='Special Guest Star']
   * @returns {string|null}
   */
  _resolveBadge(isSelf, isExplicitCameo, isFamousGuest, defaultFamousBadge = 'Special Guest Star') {
    return resolveCameoBadge(isSelf, isExplicitCameo, isFamousGuest, defaultFamousBadge);
  }

  /**
   * Helper algorithm to inspect guest stars array and classify cameos
   * @param {Array<Object>} [guestStars=[]]
   * @param {number} [minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Array<Cameo>}
   */
  extractCameosFromGuestStars(guestStars = [], minPopularity = DEFAULT_CAMEO_MIN_POPULARITY) {
    return extractCameosFromGuestStars(guestStars, minPopularity);
  }

  /**
   * Synchronously derive classified movie cameos from an already-loaded Movie model or payload.
   * @param {Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {Array<Cameo>}
   */
  extractCameosFromMovie(movie, { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language, excludeMainCast = true } = {}) {
    return extractCameosFromMovieCast(movie, {
      minPopularity,
      language: language || this.apiService.defaultLanguage,
      excludeMainCast
    }).cameos;
  }

  /**
   * Synchronously derive cameos from an already-loaded Series model or payload.
   * @param {import('../../models/Series.js').Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @returns {Array<Cameo>}
   */
  extractCameosFromSeries(series, { maxEpisodes = MAX_SERIES_CAMEO_EPISODES, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language } = {}) {
    return extractCameosFromSeriesCast(series, {
      maxEpisodes,
      minPopularity,
      language: language || this.apiService.defaultLanguage
    });
  }

  /**
   * Get movie cameos by analyzing cast credits and billing order
   * @param {Object} [params={}]
   * @param {number|string} [params.movieId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<{ movie: Movie, cameos: Array<Cameo>, allCast: Array<Cameo> }>}
   */
  async getMovieCameos({ movieId, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language } = {}) {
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
   * Get all career movie cameos for a given actor
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorMovieCameos({ personId, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language } = {}) {
    return this._getActorCareerCameos(personId, language, 'movie', minPopularity);
  }

  /**
   * Get episode cameos with full badge classifications
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number|string} [params.episodeNumber]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<{ episode: Episode, cameos: Array<Cameo>, allGuestStars: Array<Cameo> }>}
   */
  async getEpisodeCameos({ seriesId, seasonNumber, episodeNumber, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language } = {}) {
    if (seriesId === undefined || seasonNumber === undefined || episodeNumber === undefined) {
      throw new Error('seriesId, seasonNumber and episodeNumber are required');
    }

    /** @type {ConstructorParameters<typeof Episode>[0] & {credits?: {guest_stars?: Object[]}}} */
    const episodeData = await this.apiService.getEpisodeDetails(seriesId, seasonNumber, episodeNumber, {
      append_to_response: 'credits',
      language
    });

    const guestStars = episodeData.guest_stars || episodeData.credits?.guest_stars || [];
    const allGuestStars = this.extractCameosFromGuestStars(guestStars, minPopularity);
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
   * Get all cameos across episodes of a season
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number|string} [params.seasonNumber]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<{ season: Season, episodesWithCameos: Array<Episode>, seasonCameos: Array<Cameo> }>}
   */
  async getSeasonCameos({ seriesId, seasonNumber, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language } = {}) {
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
      const highlighted = this.extractCameosFromGuestStars(ep.guest_stars || [], minPopularity).filter(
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

    const seasonCameos = this._sortByPopularity(Array.from(uniqueActorsMap.values()));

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
   * Detect cameos at the series level using aggregate credits ratio:
   * Actor with high popularity who only appeared in 1 or 2 episodes, or plays themselves.
   * @param {Object} [params={}]
   * @param {number|string} [params.seriesId]
   * @param {number} [params.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<Array<Cameo>>}
   */
  async getSeriesCameos({ seriesId, maxEpisodes = MAX_SERIES_CAMEO_EPISODES, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language } = {}) {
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
   * Get all career TV cameos for a given actor (appearances in 1 or 2 episodes or playing self)
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {number} [params.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [params.language]
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorCareerCameos({ personId, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language } = {}) {
    return this._getActorCareerCameos(personId, language, 'tv', minPopularity);
  }

  /** Load acting credits and apply the career cameo policy for the requested media type. */
  async _getActorCareerCameos(personId, language, mediaType, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY) {
    if (!personId) throw new Error('personId is required');
    const creditsKey = `${mediaType}_credits`;
    const personData = await this.apiService.getPersonDetails(personId, {
      append_to_response: creditsKey,
      language
    });
    const personName = personData.name || '';
    const uniqueCredits = dedupeCast((personData[creditsKey]?.cast || []).filter((credit) => !isExcludedMedia(credit)));
    const cameos = uniqueCredits
      .map((credit) => this._createCareerCameo(credit, personName, mediaType, personData.popularity, minPopularity))
      .filter((cameo) => cameo !== null);
    return this._sortByPopularity(cameos);
  }

  /** Classify and project a movie or TV credit symmetrically with media-side cameo rules. */
  _createCareerCameo(credit, personName, mediaType, personPopularity = 0, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY) {
    const { charName, isExplicitCameo, isSelf } = this._analyzeRole(personName, credit.character);
    const isMovie = mediaType === 'movie';
    const episodeCount = credit.episode_count || 0;
    const isFamousPerson = (Number(personPopularity) || 0) >= minPopularity;
    const isGuest = isMovie
      ? (credit.order || 0) >= MAIN_CAST_CUTOFF && isFamousPerson
      : episodeCount > 0 && episodeCount <= MAX_SERIES_CAMEO_EPISODES && isFamousPerson;
    if (!isGuest && !isExplicitCameo && !isSelf) return null;

    const title = isMovie ? credit.title : credit.name;
    const mediaTitles = (isMovie ? credit.titles : credit.names) || null;
    return new Cameo({
      id: credit.id,
      mediaId: credit.id,
      mediaType,
      title,
      mediaTitles,
      mediaTitle: title,
      name: personName,
      character: charName,
      ...(isMovie
        ? { order: credit.order, releaseDate: credit.release_date }
        : { episodeCount, firstAirDate: credit.first_air_date }),
      posterUrl: credit.posterUrl,
      backdropUrl: credit.backdropUrl,
      voteAverage: credit.vote_average,
      popularity: credit.popularity,
      cameoBadge: this._resolveBadge(isSelf, isExplicitCameo, true, 'Guest Star'),
      isCameoHighlight: true,
      genreIds: credit.genre_ids || credit.genreIds || []
    });
  }

  /**
   * Alias for getActorCareerCameos
   * @param {Object} [params={}]
   * @returns {Promise<Array<Cameo>>}
   */
  async getActorTVCameos(params = {}) {
    return this.getActorCareerCameos(params);
  }
}

export const cameoBackend = new CameoBackend();
export default CameoBackend;

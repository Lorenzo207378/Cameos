import { BaseViewModel } from '../base/BaseViewModel.js';
import { Cameo } from '../../models/Cameo.js';
import { isExcludedMedia } from '../../utils/media/mediaLabels.js';
import { UNCREDITED_REGEX, stripUncredited } from '../../models/utils/modelUtils.js';
import { dedupeCast, mergeCharacterRoles } from '../../utils/formatters/personFormatters.js';

export const MAIN_CAST_CUTOFF = 8;
export const MAX_SERIES_CAMEO_EPISODES = 2;
export const DEFAULT_CAMEO_MIN_POPULARITY = 2;

/**
 * Remove actors present in `cameos` from `cast` by ID so CastCarousel and CameoCarousel stay disjoint.
 * @param {Array<Record<string, any>>|null|undefined} cast
 * @param {Array<Record<string, any>>|null|undefined} cameos
 * @returns {Array<Record<string, any>>}
 */
export function excludeCameosFromCast(cast, cameos) {
  if (!Array.isArray(cast) || !cast.length) return [];
  if (!Array.isArray(cameos) || !cameos.length) return cast;
  const cameoIds = new Set(cameos.filter((c) => c?.id !== undefined && c?.id !== null).map((c) => String(c.id)));
  return cast.filter((member) => member?.id === undefined || member?.id === null || !cameoIds.has(String(member.id)));
}

/**
 * Regular expressions for detecting cameo conventions in character names.
 */
const CAMEO_ROLE_REGEX = Object.freeze({
  cameo: /\b(self|himself|herself|se stesso|se stessa|cameo|uncredited|non accreditato)\b/i,
  self: /\b(self|himself|herself|se stesso|se stessa)\b/i,
  voice: /\b(voice|voce)\b/i
});

/**
 * Analyze actor and character names for cameo, self-role, and voice-acting indicators.
 * @param {string} [actorName='']
 * @param {string} [characterName='']
 * @returns {{ charName: string, isExplicitCameo: boolean, isSelf: boolean, isVoice: boolean }}
 */
function analyzeCameoRole(actorName = '', characterName = '') {
  const charName = characterName || '';
  const charLower = charName.trim().toLowerCase();
  const actorLower = (actorName || '').trim().toLowerCase();

  return {
    charName,
    isExplicitCameo: CAMEO_ROLE_REGEX.cameo.test(charName),
    isSelf: CAMEO_ROLE_REGEX.self.test(charName) || Boolean(actorLower && charLower.includes(actorLower)),
    isVoice: CAMEO_ROLE_REGEX.voice.test(charName)
  };
}

/**
 * Sort cameo list by descending popularity.
 * @param {Array<Cameo>} list
 * @returns {Array<Cameo>}
 */
function sortCameosByPopularity(list) {
  return list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
}

/**
 * Resolve cameo badge label from role flags.
 * @param {boolean} isSelf
 * @param {boolean} isExplicitCameo
 * @param {boolean} isFamousGuest
 * @param {string|null} [defaultFamousBadge='Special Guest Star']
 * @returns {string|null}
 */
function resolveCameoBadge(isSelf, isExplicitCameo, isFamousGuest, defaultFamousBadge = 'Special Guest Star') {
  if (isSelf) return 'Cameo (Se stesso)';
  if (isExplicitCameo) return 'Cameo';
  if (isFamousGuest) return defaultFamousBadge;
  return null;
}

/**
 * Filter out top-billed main cast members (first `MAIN_CAST_CUTOFF` entries) from a cameo list.
 * @param {Array<Cameo>} cameos
 * @param {Array<Object>} [cast=[]]
 * @returns {Array<Cameo>}
 */
function excludeMainCastCameos(cameos, cast = []) {
  return /** @type {Array<Cameo>} */ (
    excludeCameosFromCast(cameos, (Array.isArray(cast) ? cast : []).slice(0, MAIN_CAST_CUTOFF))
  );
}

/**
 * Inspect a guest stars array and classify cameos into typed Cameo domain models.
 * @param {Array<Object>} [guestStars=[]]
 * @param {number} [minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @returns {Array<Cameo>}
 */
export function extractCameosFromGuestStars(guestStars = [], minPopularity = DEFAULT_CAMEO_MIN_POPULARITY) {
  if (!Array.isArray(guestStars)) return [];

  const mapped = dedupeCast(guestStars).map((actor) => {
    const { charName, isExplicitCameo, isSelf, isVoice } = analyzeCameoRole(actor.name, actor.character);
    const isFamous = (Number(actor.popularity) || 0) >= minPopularity;

    return new Cameo({
      ...actor,
      isCameoHighlight: isExplicitCameo || isSelf || isFamous,
      cameoBadge: resolveCameoBadge(isSelf, isExplicitCameo, isFamous, 'Special Guest Star'),
      isVoiceActor: isVoice,
      character: charName
    });
  });

  return sortCameosByPopularity(mapped);
}

/**
 * Classify cameos from a movie payload or Movie domain model using its already-loaded cast credits.
 * @param {Object|null} movieData
 * @param {Object} [options={}]
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @param {string} [options.language='it-IT']
 * @param {boolean} [options.excludeMainCast=false]
 * @returns {{ cameos: Array<Cameo>, allCast: Array<Cameo> }}
 */
export function extractCameosFromMovieCast(
  movieData,
  { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, excludeMainCast = false } = {}
) {
  if (!movieData) return { cameos: [], allCast: [] };

  const uniqueCast = dedupeCast(movieData.cast || movieData.credits?.cast || []);
  const mediaTitle = movieData.title || '';

  const allCast = uniqueCast.map((actor) => {
    const { charName, isExplicitCameo, isSelf, isVoice } = analyzeCameoRole(actor.name, actor.character);
    const isFamousGuest = (actor.order || 0) >= MAIN_CAST_CUTOFF && (Number(actor.popularity) || 0) >= minPopularity;

    return new Cameo({
      ...actor,
      mediaId: movieData.id,
      mediaType: 'movie',
      mediaTitle,
      isCameoHighlight: isExplicitCameo || isSelf || isFamousGuest,
      cameoBadge: resolveCameoBadge(isSelf, isExplicitCameo, isFamousGuest, 'Special Guest Star'),
      isVoiceActor: isVoice,
      character: charName
    });
  });

  const highlighted = sortCameosByPopularity(allCast.filter((star) => star.isCameoHighlight));
  const cameos = excludeMainCast ? excludeMainCastCameos(highlighted, uniqueCast) : highlighted;

  return { cameos, allCast };
}

/**
 * Classify cameos from a TV series payload or Series domain model using its aggregate credits cast.
 * Detects popular short-run actors (<= maxEpisodes) or explicit cameo / self roles.
 * @param {Object|null} seriesData
 * @param {Object} [options={}]
 * @param {number} [options.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @param {string} [options.language='it-IT']
 * @returns {Array<Cameo>}
 */
export function extractCameosFromSeriesCast(
  seriesData,
  { maxEpisodes = MAX_SERIES_CAMEO_EPISODES, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}
) {
  if (!seriesData) return [];

  const uniqueCast = dedupeCast(seriesData.cast || seriesData.aggregate_credits?.cast || seriesData.credits?.cast || []);
  const mediaId = seriesData.id ?? null;
  const mediaTitle = seriesData.name || '';
  const totalSeriesEpisodes = Number(seriesData.numberOfEpisodes ?? seriesData.number_of_episodes) || 0;
  /** @type {Array<Cameo>} */
  const seriesCameos = [];

  for (const actor of uniqueCast) {
    const episodeCount = actor.total_episode_count || 0;
    const rawRoles = Array.isArray(actor.roles) && actor.roles.length > 0
      ? actor.roles.map((r) => r?.character).filter(Boolean)
      : [actor.character].filter(Boolean);
    // Recurring actors (> maxEpisodes) are evaluated only on their primary role so a 1-episode
    // uncredited archive-footage credit never demotes a series regular into a cameo.
    const rolesToAnalyze = episodeCount > maxEpisodes ? [rawRoles[0] || ''] : (rawRoles.length ? rawRoles : ['']);
    const analyses = rolesToAnalyze.map((role) => analyzeCameoRole(actor.name, role));
    const isExplicitCameo = analyses.some((a) => a.isExplicitCameo);
    const isSelf = analyses.some((a) => a.isSelf);
    const isFullSeriesRun = totalSeriesEpisodes > 0 && episodeCount >= totalSeriesEpisodes;
    const isShortRunGuest = !isFullSeriesRun && episodeCount > 0 && episodeCount <= maxEpisodes && (Number(actor.popularity) || 0) >= minPopularity;

    if (!isShortRunGuest && !isExplicitCameo && !isSelf) continue;

    seriesCameos.push(
      new Cameo({
        id: actor.id,
        name: actor.name,
        profileUrl: actor.profileUrl,
        popularity: actor.popularity,
        totalEpisodeCount: episodeCount,
        episodeCount,
        character: mergeCharacterRoles(...rawRoles.map((role) => stripUncredited(role))),
        isUncredited: rawRoles.length > 0 && rawRoles.every((role) => UNCREDITED_REGEX.test(role)),
        roles: actor.roles || [],
        cameoBadge: resolveCameoBadge(isSelf, isExplicitCameo, true, 'Special Guest Star'),
        isCameoHighlight: true,
        mediaId,
        mediaType: 'tv',
        mediaTitle
      })
    );
  }

  return sortCameosByPopularity(seriesCameos);
}

/**
 * Classify career cameos for an actor from their TMDB movie or TV acting credits,
 * using rules symmetric with `extractCameosFromMovieCast` and `extractCameosFromSeriesCast`.
 * Accepts both hydrated `Person` models (`movieCredits`/`tvCredits`) and raw TMDB payloads (`movie_credits`/`tv_credits`).
 * @param {Object|null} personData
 * @param {Object} [options={}]
 * @param {'movie'|'tv'} [options.mediaType='tv']
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @returns {Array<Cameo>}
 */
export function extractActorCareerCameos(
  personData,
  { mediaType = 'tv', minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}
) {
  if (!personData) return [];

  const isMovie = mediaType === 'movie';
  const camelCreditsKey = `${mediaType}Credits`;
  const snakeCreditsKey = `${mediaType}_credits`;
  const personName = personData.name || '';
  const isFamousPerson = (Number(personData.popularity) || 0) >= minPopularity;
  const rawCast = personData[camelCreditsKey]?.cast || personData[snakeCreditsKey]?.cast || [];
  const uniqueCredits = dedupeCast(rawCast.filter((credit) => !isExcludedMedia(credit)));

  /** @type {Array<Cameo>} */
  const cameos = [];

  for (const credit of uniqueCredits) {
    const { charName, isExplicitCameo, isSelf } = analyzeCameoRole(personName, credit.character);
    const episodeCount = Number(credit.episodeCount ?? credit.episode_count) || 0;
    const isGuest = isMovie
      ? (credit.order || 0) >= MAIN_CAST_CUTOFF && isFamousPerson
      : episodeCount > 0 && episodeCount <= MAX_SERIES_CAMEO_EPISODES && isFamousPerson;

    if (!isGuest && !isExplicitCameo && !isSelf) continue;

    const title = isMovie ? credit.title : credit.name;
    cameos.push(
      new Cameo({
        id: credit.id,
        mediaId: credit.id,
        mediaType,
        title,
        mediaTitle: title,
        name: personName,
        character: charName,
        ...(isMovie
          ? { order: credit.order, releaseDate: credit.releaseDate || credit.release_date }
          : { episodeCount, firstAirDate: credit.firstAirDate || credit.first_air_date }),
        posterUrl: credit.posterUrl,
        backdropUrl: credit.backdropUrl,
        voteAverage: credit.voteAverage ?? credit.vote_average,
        popularity: credit.popularity,
        cameoBadge: resolveCameoBadge(isSelf, isExplicitCameo, true, 'Guest Star'),
        isCameoHighlight: true,
        genreIds: credit.genre_ids || credit.genreIds || []
      })
    );
  }

  return sortCameosByPopularity(cameos);
}

/**
 * Derive all career cameos (Movie and TV) synchronously from an already-loaded Person model or TMDB payload,
 * sorted by descending popularity.
 * @param {Object|null} personData
 * @param {Object} [options={}]
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @returns {Array<Cameo>}
 */
export function extractAllActorCareerCameos(
  personData,
  { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}
) {
  if (!personData) return [];
  return sortCameosByPopularity([
    ...extractActorCareerCameos(personData, { mediaType: 'movie', minPopularity }),
    ...extractActorCareerCameos(personData, { mediaType: 'tv', minPopularity })
  ]);
}

/**
 * CameoViewModel
 * Deriva in modo sincrono cast disgiunto e camei da modelli Movie, Series, Episode e Person gia' caricati
 * (0 I/O di rete o IndexedDB).
 */
export class CameoViewModel extends BaseViewModel {
  /**
   * @param {Object} [options={}]
   * @param {string} [options.language='it-IT']
   */
  constructor(options = {}) {
    super({}, options);
  }

  /**
   * Derive cameos synchronously from an already-loaded Movie model without extra network requests.
   * @param {import('../../models/Movie.js').Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {Array<Cameo>}
   */
  extractMovieCameos = (
    movie,
    { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = this.language, excludeMainCast = true } = {}
  ) => {
    if (!movie) return [];
    return extractCameosFromMovieCast(movie, { minPopularity, language, excludeMainCast }).cameos;
  };

  /**
   * Derive cameos synchronously from an already-loaded Series model without extra network requests.
   * @param {import('../../models/Series.js').Series|Object|null} series
   * @param {Object} [options={}]
   * @param {number} [options.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @param {string} [options.language]
   * @returns {Array<Cameo>}
   */
  extractSeriesCameos = (
    series,
    { maxEpisodes = MAX_SERIES_CAMEO_EPISODES, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, language = this.language } = {}
  ) => {
    if (!series) return [];
    return extractCameosFromSeriesCast(series, { maxEpisodes, minPopularity, language });
  };

  /**
   * Derive cameos synchronously from an already-loaded Episode model without extra network requests.
   * @param {import('../../models/Episode.js').Episode|Object|null} episode
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Array<Cameo>}
   */
  extractEpisodeCameos = (episode, { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}) => {
    if (!episode) return [];
    const guestStars = episode.guestStars || episode.guest_stars || episode.credits?.guest_stars || [];
    return extractCameosFromGuestStars(guestStars, minPopularity).filter((star) => star.isCameoHighlight);
  };

  /**
   * Derive all career cameos (Movie + TV) synchronously from an already-loaded Person model without extra network requests.
   * @param {import('../../models/Person.js').Person|Object|null} person
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
   * @returns {Array<Cameo>}
   */
  extractActorCameos = (person, { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}) => {
    if (!person) return [];
    return extractAllActorCareerCameos(person, { minPopularity });
  };

  /**
   * Derive disjoint cast and cameo lists synchronously from an already-loaded Movie model.
   * @param {import('../../models/Movie.js').Movie|Object|null} movie
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity]
   * @param {string} [options.language]
   * @param {boolean} [options.excludeMainCast=true]
   * @returns {{ cast: Array<Object>, cameos: Array<Cameo> }}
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
   * @returns {{ cast: Array<Object>, cameos: Array<Cameo> }}
   */
  getSeriesCastAndCameos = (series, options = {}) => {
    if (!series) return { cast: [], cameos: [] };
    const cameos = series.cameos?.length ? series.cameos : this.extractSeriesCameos(series, options);
    return { cast: excludeCameosFromCast(series.cast, cameos), cameos };
  };

  /**
   * Derive disjoint cast and cameo lists synchronously from an already-loaded Episode model.
   * @param {import('../../models/Episode.js').Episode|Object|null} episode
   * @param {Object} [options={}]
   * @param {number} [options.minPopularity]
   * @returns {{ cast: Array<Object>, cameos: Array<Cameo> }}
   */
  getEpisodeCastAndCameos = (episode, options = {}) => {
    if (!episode) return { cast: [], cameos: [] };
    const cameos = episode.cameos?.length ? episode.cameos : this.extractEpisodeCameos(episode, options);
    return { cast: excludeCameosFromCast(episode.cast, cameos), cameos };
  };
}

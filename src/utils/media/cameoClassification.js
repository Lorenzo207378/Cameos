import { Cameo } from '../../models/Cameo.js';
import { UNCREDITED_REGEX, stripUncredited } from '../../models/utils/modelUtils.js';
import { dedupeCast, mergeCharacterRoles } from '../formatters/personFormatters.js';
import { isExcludedMedia } from './mediaLabels.js';

export const MAIN_CAST_CUTOFF = 8;
export const MAX_SERIES_CAMEO_EPISODES = 2;
export const DEFAULT_CAMEO_MIN_POPULARITY = 2;

const CAMEO_ROLE_REGEX = Object.freeze({
  cameo: /\b(self|himself|herself|se stesso|se stessa|cameo|uncredited|non accreditato)\b/i,
  self: /\b(self|himself|herself|se stesso|se stessa)\b/i,
  voice: /\b(voice|voce)\b/i
});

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

function sortCameosByPopularity(list) {
  return list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
}

function resolveCameoBadge(isSelf, isExplicitCameo, isFamousGuest, defaultFamousBadge = 'Special Guest Star') {
  if (isSelf) return 'Cameo (Se stesso)';
  if (isExplicitCameo) return 'Cameo';
  if (isFamousGuest) return defaultFamousBadge;
  return null;
}

/**
 * Classify cameos from an episode's guest stars array into highlighted Cameo models.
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
 * Classify cameos from a hydrated Movie model using its already-deduplicated cast.
 * @param {import('../../models/Movie.js').Movie|Object|null} movie
 * @param {Object} [options={}]
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @param {boolean} [options.excludeMainCast=false]
 * @returns {Array<Cameo>}
 */
export function extractCameosFromMovieCast(
  movie,
  { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY, excludeMainCast = false } = {}
) {
  if (!movie) return [];

  const cast = Array.isArray(movie.cast) ? movie.cast : [];
  const mediaTitle = movie.title || '';

  const highlighted = sortCameosByPopularity(
    cast
      .map((actor) => {
        const { charName, isExplicitCameo, isSelf, isVoice } = analyzeCameoRole(actor.name, actor.character);
        const isFamousGuest = (actor.order || 0) >= MAIN_CAST_CUTOFF && (Number(actor.popularity) || 0) >= minPopularity;

        return new Cameo({
          ...actor,
          mediaId: movie.id,
          mediaType: 'movie',
          mediaTitle,
          isCameoHighlight: isExplicitCameo || isSelf || isFamousGuest,
          cameoBadge: resolveCameoBadge(isSelf, isExplicitCameo, isFamousGuest, 'Special Guest Star'),
          isVoiceActor: isVoice,
          character: charName
        });
      })
      .filter((star) => star.isCameoHighlight)
  );

  return excludeMainCast
    ? /** @type {Array<Cameo>} */ (excludeCameosFromCast(highlighted, cast.slice(0, MAIN_CAST_CUTOFF)))
    : highlighted;
}

/**
 * Classify cameos from a hydrated Series model using its already-deduplicated cast.
 * @param {import('../../models/Series.js').Series|Object|null} series
 * @param {Object} [options={}]
 * @param {number} [options.maxEpisodes=MAX_SERIES_CAMEO_EPISODES]
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @returns {Array<Cameo>}
 */
export function extractCameosFromSeriesCast(
  series,
  { maxEpisodes = MAX_SERIES_CAMEO_EPISODES, minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}
) {
  if (!series) return [];

  const cast = Array.isArray(series.cast) ? series.cast : [];
  const mediaId = series.id ?? null;
  const mediaTitle = series.name || '';
  const totalSeriesEpisodes = Number(series.numberOfEpisodes ?? series.number_of_episodes) || 0;
  /** @type {Array<Cameo>} */
  const seriesCameos = [];

  for (const actor of cast) {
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
 * Classify career cameos for an actor from normalized `Person.movieCredits` or `Person.tvCredits`.
 * Item-level entries retain raw TMDB snake_case fields (`episode_count`, `release_date`, `first_air_date`, `vote_average`, `genre_ids`).
 * @param {import('../../models/Person.js').Person|Object|null} person
 * @param {Object} [options={}]
 * @param {'movie'|'tv'} [options.mediaType='tv']
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @returns {Array<Cameo>}
 */
export function extractActorCareerCameos(
  person,
  { mediaType = 'tv', minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}
) {
  if (!person) return [];

  const isMovie = mediaType === 'movie';
  const creditsContainer = isMovie ? person.movieCredits : person.tvCredits;
  const personName = person.name || '';
  const isFamousPerson = (Number(person.popularity) || 0) >= minPopularity;
  const uniqueCredits = dedupeCast((creditsContainer?.cast || []).filter((credit) => !isExcludedMedia(credit)));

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
 * Derive all career cameos (Movie and TV) synchronously from a hydrated Person model,
 * sorted by descending popularity.
 * @param {import('../../models/Person.js').Person|Object|null} person
 * @param {Object} [options={}]
 * @param {number} [options.minPopularity=DEFAULT_CAMEO_MIN_POPULARITY]
 * @returns {Array<Cameo>}
 */
export function extractAllActorCareerCameos(
  person,
  { minPopularity = DEFAULT_CAMEO_MIN_POPULARITY } = {}
) {
  if (!person) return [];
  return sortCameosByPopularity([
    ...extractActorCareerCameos(person, { mediaType: 'movie', minPopularity }),
    ...extractActorCareerCameos(person, { mediaType: 'tv', minPopularity })
  ]);
}

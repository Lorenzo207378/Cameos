const GENERIC_SEASON_NAME_REGEX = /^(stagione|season)\s+\d+$/i;

/** Preserve custom season titles while delegating generic labels to localized UI formatting. */
function normalizeSeasonName(name) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed || GENERIC_SEASON_NAME_REGEX.test(trimmed)) return null;
  return trimmed;
}

/**
 * Identify the next upcoming season (> 1) for a returning TV series.
 * @param {Object} detail
 * @param {string} today
 * @returns {{ seasonNumber: number, name: string|null, airDate: string }|null}
 */
export function findUpcomingSeason(detail, today) {
  if (!detail) return null;

  const futureSeason = (detail.seasons || []).find(
    (season) => (season.season_number ?? season.seasonNumber) > 1 && season.air_date && season.air_date >= today
  );
  if (futureSeason) {
    const seasonNumber = futureSeason.season_number ?? futureSeason.seasonNumber;
    return { seasonNumber, name: normalizeSeasonName(futureSeason.name), airDate: futureSeason.air_date };
  }

  const nextEpisode = detail.next_episode_to_air;
  if (nextEpisode && nextEpisode.episode_number === 1 && nextEpisode.season_number > 1 && nextEpisode.air_date >= today) {
    return {
      seasonNumber: nextEpisode.season_number,
      name: null,
      airDate: nextEpisode.air_date
    };
  }
  return null;
}

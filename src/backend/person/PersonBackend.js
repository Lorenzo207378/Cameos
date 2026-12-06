import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Person, isMediaUpcoming, isExcludedMedia, normalizeMediaMetrics } from '../../models/utils/index.js';

/** Proietta un credito di filmografia in un formato uniforme preservando i campi originali. */
function mapFilmographyCredit(item, mediaType) {
  const isMovie = mediaType === 'movie';
  const releaseDate = item.releaseDate || item.release_date || null;
  const firstAirDate = item.firstAirDate || (isMovie ? releaseDate : item.first_air_date) || null;

  return {
    ...item,
    ...normalizeMediaMetrics(item),
    ...(isMovie ? { name: item.title, first_air_date: item.release_date } : {}),
    media_type: mediaType,
    mediaType,
    releaseDate,
    firstAirDate,
    posterUrl: item.posterUrl || null,
    upcoming: isMediaUpcoming(item)
  };
}

/**
 * Proietta e ordina la filmografia di una persona dal modello `Person` gia' caricato,
 * escludendo media non narrativi (documentari, talk show, reality, news).
 * @param {Person} profile
 * @param {Object} [options={}]
 * @param {string} [options.mediaType='all']
 * @param {string} [options.sortBy='popularity']
 * @returns {{ profile: Person, cast: Array<Object>, crew: Array<Object> }}
 */
export function buildPersonFilmography(profile, { mediaType = 'all', sortBy = 'popularity' } = {}) {
  const cast = [];
  const crew = [];

  for (const [type, credits] of [['tv', profile.tvCredits], ['movie', profile.movieCredits]]) {
    if (mediaType !== 'all' && mediaType !== type) continue;
    const mapCredits = (items = []) => items
      .filter((item) => !isExcludedMedia(item))
      .map((item) => mapFilmographyCredit(item, type));
    cast.push(...mapCredits(credits?.cast || []));
    crew.push(...mapCredits(credits?.crew || []));
  }

  const comparator =
    sortBy === 'date'
      ? (a, b) => (b.firstAirDate || b.first_air_date || b.release_date || '').localeCompare(a.firstAirDate || a.first_air_date || a.release_date || '')
      : (a, b) => (b.popularity || 0) - (a.popularity || 0);

  cast.sort(comparator);
  crew.sort(comparator);

  return { profile, cast, crew };
}

/**
 * PersonBackend
 * Scope: Handles actor profiles, biographies, career filmography, and voice acting credits.
 * Transforms UI parameters into TMDB Person API calls via ApiService and returns typed domain models (Person).
 */
export class PersonBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   */
  constructor(apiService = defaultApiService) {
    this.apiService = apiService;
  }

  /**
   * Search person names without resolving the query to a single individual.
   * @param {Object} [params={}]
   * @param {string} [params.query='']
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Person> }>}
   */
  async searchPeople({ query = '', page = 1, language = undefined } = {}) {
    const trimmedQuery = String(query || '').trim();
    if (!trimmedQuery) return { page: 1, total_pages: 0, total_results: 0, results: [] };
    const data = await this.apiService.searchPeople({ query: trimmedQuery, page, language });
    return {
      page: data.page ?? 1,
      total_pages: data.total_pages ?? 1,
      total_results: data.total_results ?? 0,
      ...data,
      results: (data.results || []).map((item) => new Person(item))
    };
  }

  /**
   * Get person details (biography, birthday, profile image) + complete TV & Movie credits as domain Model
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {boolean} [params.appendCredits=true]
   * @param {string} [params.language]
   * @returns {Promise<Person>}
   */
  async getPersonProfile({ personId, appendCredits = true, language } = {}) {
    if (!personId) throw new Error('personId is required');

    const data = await this.apiService.getPersonDetails(personId, {
      append_to_response: appendCredits ? 'tv_credits,movie_credits' : '',
      language
    });

    return new Person(data);
  }

  /**
   * Get person filmography sorted by popularity or release date.
   * Automatically excludes non-narrative media (documentaries, talk shows, reality, news) to keep only scripted fiction.
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {string} [params.mediaType='all']
   * @param {string} [params.sortBy='popularity']
   * @param {string} [params.language]
   * @returns {Promise<{ profile: Person, cast: Array<Object>, crew: Array<Object> }>}
   */
  async getPersonFilmography({ personId, mediaType = 'all', sortBy = 'popularity', language } = {}) {
    const profile = await this.getPersonProfile({ personId, appendCredits: true, language });
    return buildPersonFilmography(profile, { mediaType, sortBy });
  }
}

export const personBackend = new PersonBackend();
export default PersonBackend;

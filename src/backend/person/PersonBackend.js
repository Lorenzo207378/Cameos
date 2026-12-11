import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Person } from '../../models/Person.js';

/**
 * PersonBackend
 * Scope: Handles TMDB person search and profile retrieval with appended TV & Movie credits.
 * Transforms parameters into TMDB Person API calls via ApiService and returns typed Person domain models.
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
   * Get person details (biography, birthday, profile image) + complete TV & Movie credits as domain Model.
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
}

export const personBackend = new PersonBackend();
export default PersonBackend;

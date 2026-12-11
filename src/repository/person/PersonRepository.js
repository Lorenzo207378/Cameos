import { BaseRepository, STORES } from '../BaseRepository.js';
import { personBackend as defaultPersonBackend } from '../../backend/person/PersonBackend.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';
import { Person } from '../../models/Person.js';

/**
 * PersonRepository
 * Manages Actor/Person search queries and profiles in IndexedDB with Network-First strategy
 * and strict same-language offline fallback.
 */
export class PersonRepository extends BaseRepository {
  /**
   * @param {import('../../backend/person/PersonBackend.js').PersonBackend} [backend]
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   */
  constructor(backend = defaultPersonBackend, storage = defaultStorage) {
    super(storage);
    this.backend = backend;
  }

  /**
   * Search people by name (TTL + Network-First + IndexedDB Fallback)
   * @param {Object} [options={}]
   * @param {string} [options.query='']
   * @param {number} [options.page=1]
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Person> }>}
   */
  async searchPeople({ query = '', page = 1, language = undefined, force = false } = {}) {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) return { page: 1, total_pages: 0, total_results: 0, results: [] };
    const lang = this.normalizeLanguage(language);
    const queryKey = this.buildCacheKey('search_people', { query: trimmedQuery.toLowerCase(), page, language: lang });
    return this._executePaginatedQuery(queryKey,
      () => this.backend.searchPeople({ query: trimmedQuery, page, language: lang }), Person, { force });
  }

  /**
   * @param {number|string} personId
   * @param {string} [language]
   * @returns {string}
   */
  _personKey(personId, language) {
    return `person:${Number(personId)}:${this.normalizeLanguage(language)}`;
  }

  /**
   * Get person details + TV & Movie credits (TTL + Network-First + IndexedDB Fallback)
   * @param {Object} [params={}]
   * @param {number|string} [params.personId]
   * @param {boolean} [params.appendCredits=true]
   * @param {string} [params.language]
   * @param {boolean} [params.force=false]
   * @returns {Promise<Person>}
   */
  async getPersonProfile(params = {}) {
    const { personId, language, force = false } = params;
    if (!personId) throw new Error('personId is required');
    const lang = this.normalizeLanguage(language);

    return this._executeEntityDetails(Person, {
      storeName: STORES.PERSONS,
      entityKey: this._personKey(personId, lang),
      id: personId,
      language: lang,
      isComplete: params.appendCredits !== false,
      force,
      fetchRemote: () => this.backend.getPersonProfile({ ...params, language: lang })
    });
  }
}

export const personRepository = new PersonRepository();
export default PersonRepository;

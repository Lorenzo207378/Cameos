import { BaseRepository, STORES } from '../BaseRepository.js';
import { personBackend as defaultPersonBackend } from '../../backend/person/PersonBackend.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';
import { Person } from '../../models/Person.js';
import { normalizeSearchText } from '../../utils/media/search.js';

/**
 * PersonRepository
 * Manages Actor/Person search (online via TMDB, offline via local `STORES.PERSONS`)
 * and profile details in IndexedDB with Network-First strategy and strict same-language offline fallback.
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
   * Search people by name (online via TMDB without overwriting full cached profiles; offline via local `STORES.PERSONS`).
   * @param {Object} [options={}]
   * @param {string} [options.query='']
   * @param {number} [options.page=1]
   * @param {string} [options.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Person> }>}
   */
  async searchPeople({ query = '', page = 1, language = undefined } = {}) {
    const trimmed = String(query ?? '').trim();
    if (!trimmed) return { page: 1, total_pages: 0, total_results: 0, results: [] };

    const normalizedPage = Math.max(1, Number(page) || 1);
    const lang = this.normalizeLanguage(language);
    const context = this.buildCacheKey('search_people', { query: trimmed.toLowerCase(), page: normalizedPage, language: lang });

    return this._dedupeRequest(`search:${context}`, () => this.executeWithFallback({
      context,
      fetchRemote: () => this.backend.searchPeople({ query: trimmed, page: normalizedPage, language: lang }),
      saveLocal: async () => {},
      getLocal: async () => {
        if (normalizedPage > 1) return null;
        const local = await this._searchLocalPeople(trimmed, lang);
        return !this.isOnline() || local.results.length > 0 ? local : null;
      }
    }));
  }

  /**
   * Search locally cached person profiles strictly within the active language.
   * @protected
   * @param {string} query
   * @param {string} language
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Person> }>}
   */
  async _searchLocalPeople(query, language) {
    const needle = normalizeSearchText(query);
    const byId = new Map();

    for (const record of await this.storage.getByIndex(STORES.PERSONS, 'language', language)) {
      const entity = record?.data;
      if (!entity || !needle || !normalizeSearchText(entity.name).includes(needle)) continue;
      if (!byId.has(entity.id) || record.isComplete) byId.set(entity.id, record);
    }

    const results = [...byId.values()]
      .map((record) => new Person(record.data))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    return { page: 1, total_pages: 1, total_results: results.length, results };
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

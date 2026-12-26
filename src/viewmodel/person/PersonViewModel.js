import { BaseViewModel, isValidNumericParam } from '../base/BaseViewModel.js';
import { personRepository as defaultPersonRepository } from '../../repository/person/PersonRepository.js';
import { buildPersonFilmography } from '../../utils/media/personFilmography.js';

/**
 * @typedef {Object} PersonViewModelState
 * @property {import('../../models/Person.js').Person|null} personProfile
 * @property {Array<import('../../models/Cameo.js').Cameo>} cameos
 * @property {Array<Record<string, any>>} credits
 * @property {Array<Record<string, any>>} creativeCredits
 * @property {number|string|null} requestedPersonId
 * @property {string|null} personError
 * @property {boolean} loading
 * @property {string|null} error
 * @property {string} language
 */

/**
 * PersonViewModel
 * MVVM ViewModel mediating between PersonRepository and Person Detail UI components.
 * Holds observable state for person profile details, isolated route errors, and derived filmography.
 */
export class PersonViewModel extends BaseViewModel {
  static stateSelectors = ['getPersonPageData', 'isPersonLoading'];

  /** @type {import('../../repository/person/PersonRepository.js').PersonRepository} */
  repository;

  /**
   * @param {import('../../repository/person/PersonRepository.js').PersonRepository} [repository]
   * @param {Object} [options={}]
   * @param {string} [options.language='it-IT']
   */
  constructor(repository = defaultPersonRepository, options = {}) {
    super(
      {
        personProfile: null,
        cameos: [],
        credits: [],
        creativeCredits: [],
        requestedPersonId: null,
        personError: null
      },
      options
    );
    this.repository = repository;
    /** @type {Object|null} */
    this._latestPersonRequest = null;
  }

  /**
   * Convenience getter for typed state
   * @override
   * @returns {PersonViewModelState}
   */
  get state() {
    return /** @type {PersonViewModelState} */ (super.state);
  }

  /**
   * Return pre-derived profile, cameos, acting credits and creative credits when they match the active route ID.
   * @param {number|string|null|undefined} personId
   * @returns {{ person: import('../../models/Person.js').Person|null, cameos: Array<import('../../models/Cameo.js').Cameo>, credits: Array<Record<string, any>>, creativeCredits: Array<Record<string, any>> }}
   */
  getPersonPageData = (personId) => {
    const { personProfile, cameos, credits, creativeCredits } = this.state;
    const isMatch = personId !== null && personId !== undefined && String(personProfile?.id) === String(personId);
    return isMatch
      ? { person: personProfile, cameos, credits, creativeCredits }
      : { person: null, cameos: [], credits: [], creativeCredits: [] };
  };

  /**
   * Load person profile from Repository and derive cameos, acting credits and creative credits once.
   * Supports both options-object (`{ personId, id, language, force }`) and positional `(personId, options)` calls.
   * @param {number|string|null|undefined|{ personId?: number|string, id?: number|string, language?: string, force?: boolean }} personIdOrParams
   * @param {Object} [options={}]
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   * @returns {Promise<{ profile: import('../../models/Person.js').Person, cameos: Array<import('../../models/Cameo.js').Cameo>, credits: Array<Record<string, any>>, creativeCredits: Array<Record<string, any>> }|null>}
   */
  loadPersonFilmography = async (
    personIdOrParams,
    { language = this.language, force = false } = {}
  ) => {
    const isOptionsObject = typeof personIdOrParams === 'object' && personIdOrParams !== null;
    const personId = isOptionsObject
      ? (personIdOrParams.personId ?? personIdOrParams.id)
      : personIdOrParams;

    if (personId === null || personId === undefined || !isValidNumericParam(personId)) return null;

    const resolvedForce = isOptionsObject ? Boolean(personIdOrParams.force) : Boolean(force);
    const resolvedLanguage = isOptionsObject ? (personIdOrParams.language || this.language) : language;
    const repoParams = {
      personId,
      language: resolvedLanguage,
      ...(resolvedForce ? { force: true } : {})
    };

    const requestToken = {};
    this._latestPersonRequest = requestToken;
    /** @type {string|null} */
    let requestError = null;
    const result = await this.runAsync(
      'loadPersonFilmography',
      async () => {
        this.setState({ requestedPersonId: personId, personError: null });
        try {
          const profile = await this.repository.getPersonProfile(repoParams);
          return profile ? { profile, ...buildPersonFilmography(profile) } : null;
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (data) => ({
        personProfile: data?.profile || null,
        cameos: data?.cameos || [],
        credits: data?.credits || [],
        creativeCredits: data?.creativeCredits || [],
        personError: null
      })
    );

    if (result === null && this._latestPersonRequest === requestToken && requestError !== null) {
      this.setState({ personError: requestError });
    }
    return result;
  };

  /** Distinguish an unrequested person route from a completed request without waiting for unrelated operations. */
  isPersonLoading = (personId) => this._isEntityDetailLoading('loadPersonFilmography', this.state.requestedPersonId, personId);
}

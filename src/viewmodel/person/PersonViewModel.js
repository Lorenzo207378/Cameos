import { BaseViewModel, isValidNumericParam } from '../base/BaseViewModel.js';
import { personRepository as defaultPersonRepository } from '../../repository/person/PersonRepository.js';
import { isExcludedMedia } from '../../models/utils/mediaLabels.js';
import { selectPersonCredits } from '../../utils/formatters.js';
import { buildPersonFilmography } from './personFilmography.js';

/**
 * @typedef {Object} PersonViewModelState
 * @property {import('../../models/Person.js').Person|null} personProfile
 * @property {{ profile: import('../../models/Person.js').Person|null, cast: Array<any>, crew: Array<any> }} filmography
 * @property {number|string|null} requestedPersonId
 * @property {string|null} personError
 * @property {boolean} loading
 * @property {string|null} error
 * @property {boolean} isOffline
 * @property {string} language
 */

/**
 * PersonViewModel
 * MVVM ViewModel mediating between PersonRepository and Person Detail UI components.
 * Holds observable state for person profile details, isolated route errors, and sorted filmography.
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
        filmography: { profile: null, cast: [], crew: [] },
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
   * Prepare the profile's acting credits, creative credits and filtered cameos without retrieving data from the view.
   * @param {number|string|null|undefined} personId
   * @param {Array<Object>} [actorCameos=[]]
   * @returns {{ person: import('../../models/Person.js').Person|null, cameos: Array<Object>, credits: Array<Object>, creativeCredits: Array<Object> }}
   */
  getPersonPageData = (personId, actorCameos = []) => {
    const { personProfile, filmography } = this.state;
    const person = personId !== null && personId !== undefined && String(personProfile?.id) === String(personId)
      ? personProfile
      : null;
    // Exclude movies/series that appear in cameos from the acting filmography carousel.
    // Creative credits remain visible even when the person also has a cameo in that media.
    const cameos = person ? (actorCameos || []).filter((cameo) => cameo && !isExcludedMedia(cameo)) : [];
    const hasFilmography = Boolean(person && String(filmography.profile?.id) === String(personId));
    const credits = hasFilmography ? selectPersonCredits(filmography, cameos, 'cast') : [];
    const creativeCredits = hasFilmography ? selectPersonCredits(filmography, cameos, 'crew') : [];
    return { person, cameos, credits, creativeCredits };
  };

  /**
   * Load person profile from Repository and derive sorted filmography in memory.
   * Supports both options-object (`{ personId, id, mediaType, sortBy, language, force }`) and positional `(personId, options)` calls.
   * @param {number|string|null|undefined|{ personId?: number|string, id?: number|string, mediaType?: 'all'|'movie'|'tv', sortBy?: 'popularity'|'date', language?: string, force?: boolean }} personIdOrParams
   * @param {Object} [options={}]
   * @param {'all'|'movie'|'tv'} [options.mediaType='all']
   * @param {'popularity'|'date'} [options.sortBy='popularity']
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   * @returns {Promise<{ profile: import('../../models/Person.js').Person|null, cast: Array<Object>, crew: Array<Object> }|null>}
   */
  loadPersonFilmography = async (
    personIdOrParams,
    { mediaType = 'all', sortBy = 'popularity', language = this.language, force = false } = {}
  ) => {
    const isOptionsObject = typeof personIdOrParams === 'object' && personIdOrParams !== null;
    const personId = isOptionsObject
      ? (personIdOrParams.personId ?? personIdOrParams.id)
      : personIdOrParams;

    if (personId === null || personId === undefined || !isValidNumericParam(personId)) return null;

    const resolvedForce = isOptionsObject ? Boolean(personIdOrParams.force) : Boolean(force);
    const resolvedMediaType = isOptionsObject ? (personIdOrParams.mediaType || 'all') : mediaType;
    const resolvedSortBy = isOptionsObject ? (personIdOrParams.sortBy || 'popularity') : sortBy;
    const resolvedLanguage = isOptionsObject ? (personIdOrParams.language || this.language) : language;
    const repoParams = {
      personId,
      appendCredits: true,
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
          return profile
            ? buildPersonFilmography(profile, { mediaType: resolvedMediaType, sortBy: resolvedSortBy })
            : null;
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (filmography) => ({
        personProfile: filmography?.profile || null,
        filmography: filmography || { profile: null, cast: [], crew: [] },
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

export default PersonViewModel;

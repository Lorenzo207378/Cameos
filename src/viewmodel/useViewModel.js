import { useState, useEffect, useSyncExternalStore, useMemo } from 'react';
import { subscribeNetworkStatus } from '../utils/networkStatus.js';
import { normalizeSearchRequest } from '../utils/media/search.js';
import { SeriesViewModel } from './series/SeriesViewModel.js';
import { MovieViewModel } from './movies/MovieViewModel.js';
import { CameoViewModel } from './cameos/CameoViewModel.js';
import { PersonViewModel } from './person/PersonViewModel.js';
import { SearchViewModel } from './search/SearchViewModel.js';
import { UserViewModel } from './user/UserViewModel.js';
import { AuthViewModel } from './auth/AuthViewModel.js';
import { SocialViewModel } from './social/SocialViewModel.js';
import { NotificationViewModel } from './notifications/NotificationViewModel.js';
import { ReviewViewModel } from './reviews/ReviewViewModel.js';

/**
 * useViewModel
 * Hook custom generico per React 18/19 che collega un'istanza BaseViewModel al ciclo di rendering
 * di React tramite `useSyncExternalStore` con listener automatici di connettività online/offline.
 * Ri-associa i selettori elencati in `vm.constructor.stateSelectors` ad ogni snapshot `state` per
 * compatibilità con React Compiler, mantenendo stabile l'identità referenziale delle azioni.
 *
 * @template {import('./base/BaseViewModel.js').BaseViewModel} T
 * @param {() => T} createViewModel
 * @param {Object} [options={}]
 * @param {string} [options.language]
 * @returns {T & Record<string, any> & {state: T['state'], viewModel: T}}
 */
export function useViewModel(createViewModel, { language = undefined } = {}) {
  // The factory and its repository are initialization inputs; re-renders retain the instance.
  const [vm] = useState(createViewModel);

  const state = useSyncExternalStore(vm.subscribe, vm.getSnapshot, vm.getSnapshot);

  // Sincronizza lingua attiva e stato di rete con l'istanza ViewModel.
  useEffect(() => {
    if (language) {
      vm.setLanguage(language);
    }
  }, [vm, language]);

  useEffect(() => subscribeNetworkStatus((online) => {
    vm.updateConnectivity(online);
  }), [vm]);

  // Costruisce il proxy esposto alla View: copia lo snapshot `state` e ri-associa i soli selettori reattivi.
  return useMemo(() => {
    const bound = Object.create(vm);
    /** @type {PropertyDescriptorMap} */
    const descriptors = {
      ...Object.getOwnPropertyDescriptors(state),
      state: { value: state, writable: true, enumerable: true, configurable: true },
      viewModel: { value: vm, writable: true, enumerable: true, configurable: true }
    };
    // Re-bind state-reading selectors per snapshot so React Compiler invalidates memoized
    // render derivations when `state` changes, while keeping action methods referentially stable.
    const stateSelectors = /** @type {{ stateSelectors?: string[] }} */ (vm.constructor)?.stateSelectors;
    if (Array.isArray(stateSelectors)) {
      for (const name of stateSelectors) {
        if (typeof vm[name] === 'function') {
          descriptors[name] = {
            value: (...args) => vm[name](...args),
            writable: true,
            enumerable: true,
            configurable: true
          };
        }
      }
    }
    Object.defineProperties(bound, descriptors);
    return bound;
  }, [vm, state]);
}

// Registro unico per i ViewModel condivisi tra route sorelle (catalogo, ricerca, profilo proprio, recensioni).
/** @type {Map<string, import('./base/BaseViewModel.js').BaseViewModel>} */
const sharedViewModels = new Map();

/**
 * Restituisce (o crea al primo accesso) l'istanza ViewModel condivisa associata a `key`.
 * @template {import('./base/BaseViewModel.js').BaseViewModel} T
 * @param {string} key
 * @param {() => T} create
 * @returns {T}
 */
function getSharedInstance(key, create) {
  let instance = /** @type {T|undefined} */ (sharedViewModels.get(key));
  if (!instance) {
    instance = create();
    sharedViewModels.set(key, instance);
  }
  return instance;
}

export function getSharedSeriesViewModel(options = {}) {
  return getSharedInstance('series', () => new SeriesViewModel(undefined, options));
}

export function getSharedMovieViewModel(options = {}) {
  return getSharedInstance('movie', () => new MovieViewModel(undefined, options));
}

export function getSharedSearchViewModel(options = {}) {
  return getSharedInstance('search', () => new SearchViewModel(undefined, options));
}

export function getSharedPersonViewModel(options = {}) {
  return getSharedInstance('person', () => new PersonViewModel(undefined, options));
}

export function resetSharedViewModels() {
  sharedViewModels.clear();
}

export function useSeriesViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(
    () => (repository ? new SeriesViewModel(repository, { language }) : getSharedSeriesViewModel({ language })),
    { language }
  );
}

export function useMovieViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(
    () => (repository ? new MovieViewModel(repository, { language }) : getSharedMovieViewModel({ language })),
    { language }
  );
}

export function useCameoViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(() => new CameoViewModel(repository, { language }), { language });
}

export function usePersonViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(
    () => (repository ? new PersonViewModel(repository, { language }) : getSharedPersonViewModel({ language })),
    { language }
  );
}

export function useSearchViewModel({ query = '', filter = 'all', language = 'it-IT', repositories = undefined } = {}) {
  const { query: normalizedQuery, filter: normalizedFilter } = normalizeSearchRequest(query, filter);
  const bound = useViewModel(
    () => (repositories ? new SearchViewModel(repositories, { language }) : getSharedSearchViewModel({ language })),
    { language }
  );
  const { search, viewModel } = bound;
  const normalizedLanguage = viewModel.normalizeLanguage(language);

  useEffect(() => {
    const current = viewModel.state;
    const isSameRequest = current.query === normalizedQuery
      && current.filter === normalizedFilter
      && current.searchedLanguage === normalizedLanguage;
    if (isSameRequest && (!normalizedQuery || current.hasSearched || current.loading)) {
      return;
    }
    void search(normalizedQuery, normalizedFilter, normalizedLanguage);
  }, [normalizedQuery, normalizedFilter, normalizedLanguage, search, viewModel]);

  return bound;
}

/**
 * @param {Object} [options={}]
 * @param {string} [options.language='it-IT']
 * @param {import('../repository/user/UserRepository.js').UserRepository} [options.repository]
 * @param {import('../models/User.js').User|Object|null} [options.initialUser]
 * @param {boolean} [options.shared=false]
 */
export function useUserViewModel({
  language = 'it-IT',
  repository = undefined,
  initialUser = undefined,
  shared = false
} = {}) {
  const bound = useViewModel(
    () => {
      const vm = (shared && !repository)
        ? getSharedInstance('user', () => new UserViewModel(undefined, { language }))
        : new UserViewModel(repository, { language });
      if (initialUser) {
        vm.syncFromUser(initialUser);
      }
      return vm;
    },
    { language }
  );

  useEffect(() => {
    if (initialUser !== undefined && initialUser !== bound.viewModel.state.currentUser) {
      bound.viewModel.syncFromUser(initialUser);
    }
  }, [initialUser, bound.viewModel]);

  return bound;
}

/**
 * @param {Object} [options={}]
 * @param {string} [options.language='it-IT']
 * @param {import('../repository/auth/AuthRepository.js').AuthRepository} [options.repository]
 */
export function useAuthViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(() => new AuthViewModel(repository, { language }), { language });
}

/**
 * @param {Object} [options={}]
 * @param {string} [options.language='it-IT']
 * @param {import('../repository/social/SocialRepository.js').SocialRepository} [options.repository]
 */
export function useSocialViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(() => new SocialViewModel(repository, { language }), { language });
}

export function useNotificationViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(() => new NotificationViewModel(repository, { language }), { language });
}

/**
 * @param {Object} [options={}]
 * @param {string} [options.language='it-IT']
 * @param {import('../repository/reviews/ReviewRepository.js').ReviewRepository} [options.repository]
 */
export function useReviewViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(
    () => (repository
      ? new ReviewViewModel(repository, { language })
      : getSharedInstance('review', () => new ReviewViewModel(undefined, { language }))),
    { language }
  );
}

export default useViewModel;

import { useState, useEffect, useEffectEvent, useSyncExternalStore, useMemo, useCallback } from 'react';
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
 *
 * @template {import('./BaseViewModel.js').BaseViewModel} T
 * @param {() => T} createViewModel
 * @param {Object} [options={}]
 * @param {string} [options.language]
 * @returns {T & Record<string, any> & {state: T['state'], viewModel: T}}
 */
export function useViewModel(createViewModel, { language = undefined } = {}) {
  // The factory and its repository are initialization inputs; re-renders retain the instance.
  const [vm] = useState(createViewModel);

  const state = useSyncExternalStore(vm.subscribe, vm.getSnapshot, vm.getSnapshot);

  useEffect(() => {
    if (language) {
      vm.setLanguage(language);
    }
  }, [vm, language]);

  useEffect(() => subscribeNetworkStatus((online) => {
    vm.updateConnectivity(online);
  }), [vm]);

  return useMemo(() => {
    const bound = Object.create(vm);
    Object.defineProperties(bound, {
      ...Object.getOwnPropertyDescriptors(state),
      state: { value: state, writable: true, enumerable: true, configurable: true },
      viewModel: { value: vm, writable: true, enumerable: true, configurable: true }
    });
    return bound;
  }, [vm, state]);
}

// Catalog and detail instances outlive sibling mounts so overview, preferences, search, and reviews share state.
let sharedSeriesVM = null;
let sharedMovieVM = null;
let sharedCatalogCameoVM = null;
let sharedSearchVM = null;
let sharedUserVM = null;
let sharedReviewVM = null;
let sharedSocialVM = null;

export function getSharedSeriesViewModel(options = {}) {
  if (!sharedSeriesVM) {
    sharedSeriesVM = new SeriesViewModel(undefined, options);
  }
  return sharedSeriesVM;
}

export function getSharedMovieViewModel(options = {}) {
  if (!sharedMovieVM) {
    sharedMovieVM = new MovieViewModel(undefined, options);
  }
  return sharedMovieVM;
}

export function getSharedSearchViewModel(options = {}) {
  if (!sharedSearchVM) {
    sharedSearchVM = new SearchViewModel(undefined, options);
  }
  return sharedSearchVM;
}

export function getSharedUserViewModel(options = {}) {
  if (!sharedUserVM) {
    sharedUserVM = new UserViewModel(undefined, options);
  }
  return sharedUserVM;
}

export function resetSharedViewModels() {
  sharedSeriesVM = null;
  sharedMovieVM = null;
  sharedCatalogCameoVM = null;
  sharedSearchVM = null;
  sharedUserVM = null;
  sharedReviewVM = null;
  sharedSocialVM = null;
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

export function useCameoViewModel({ language = 'it-IT', repository = undefined, shared = false } = {}) {
  return useViewModel(() => {
    if (!shared || repository) return new CameoViewModel(repository, { language });
    sharedCatalogCameoVM ||= new CameoViewModel(undefined, { language });
    return sharedCatalogCameoVM;
  }, { language });
}

export function usePersonViewModel({ language = 'it-IT', repository = undefined } = {}) {
  return useViewModel(() => new PersonViewModel(repository, { language }), { language });
}

export function useSearchViewModel({ query = '', filter = 'all', language = 'it-IT', repositories = undefined } = {}) {
  const { query: normalizedQuery, filter: normalizedFilter } = normalizeSearchRequest(query, filter);
  const bound = useViewModel(
    () => (repositories ? new SearchViewModel(repositories, { language }) : getSharedSearchViewModel({ language })),
    { language }
  );
  const { search, viewModel } = bound;
  const runSearch = useEffectEvent((nextQuery, nextFilter) => {
    const current = viewModel.state;
    const isSameRequest = current.query === nextQuery && current.filter === nextFilter;
    if (isSameRequest && (!nextQuery || current.hasSearched || current.loading)) {
      return;
    }
    void search(nextQuery, nextFilter, language);
  });
  useEffect(() => {
    runSearch(normalizedQuery, normalizedFilter);
  }, [normalizedQuery, normalizedFilter]);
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
        ? getSharedUserViewModel({ language })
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
 * Shared profile loader hook for own and visitor profile routes.
 * Reuses `sharedUserVM` for own profile routes (preserving hydrated lists between `Profile` and
 * `ProfileMediaCategory`), isolates visitor profiles on a fresh `UserViewModel`, and performs
 * zero-refetch live language switching via React 19 `useEffectEvent`.
 *
 * @param {Object} options
 * @param {string} [options.routeUid]
 * @param {Object|null} [options.user]
 * @param {Object|null} [options.userProfile]
 * @param {string} options.normalizedLang
 * @param {boolean} [options.enabled=true]
 */
export function useProfileLoader({
  routeUid = undefined,
  user = null,
  userProfile = null,
  normalizedLang,
  enabled = true
}) {
  const isVisitor = Boolean(routeUid && (!user?.uid || routeUid !== user.uid));
  const targetUid = isVisitor ? routeUid : (user?.uid || null);

  const userVm = useUserViewModel({
    language: normalizedLang,
    initialUser: isVisitor ? null : (userProfile || user),
    shared: !isVisitor
  });
  const reviewVm = useReviewViewModel({ language: normalizedLang });
  const {
    userReviews: storedUserReviews,
    userReviewsUid,
    loading: reviewsLoading,
    error: reviewsError,
    loadUserReviews
  } = reviewVm;
  const {
    currentUser,
    loadedUid,
    watchlist,
    favorites,
    watched,
    reviews,
    friends,
    resolvedWatchlist,
    resolvedFavorites,
    resolvedWatched,
    resolvedReviews,
    loading,
    error,
    isOffline,
    loadProfile
  } = userVm;

  const runInitialLoad = useEffectEvent((uidToLoad, visitorMode) => {
    void loadProfile(uidToLoad, { isVisitor: visitorMode, language: normalizedLang });
    void loadUserReviews(uidToLoad);
  });

  useEffect(() => {
    if (!enabled || !user?.uid || !targetUid || loadedUid === targetUid) return;
    runInitialLoad(targetUid, isVisitor);
  }, [enabled, user?.uid, targetUid, isVisitor, loadedUid]);

  useEffect(() => {
    if (!enabled || !user?.uid || !targetUid || userReviewsUid === targetUid) return;
    void loadUserReviews(targetUid);
  }, [enabled, user?.uid, targetUid, userReviewsUid, loadUserReviews]);

  const retry = useCallback(() => {
    if (!enabled || !user?.uid || !targetUid) return;
    void loadProfile(targetUid, { isVisitor, language: normalizedLang, force: true });
    void loadUserReviews(targetUid);
  }, [enabled, user?.uid, targetUid, isVisitor, loadProfile, loadUserReviews, normalizedLang]);

  const isInitialLoading = Boolean(enabled && user?.uid && targetUid && loadedUid !== targetUid && !error);
  const userReviews = userReviewsUid === targetUid ? storedUserReviews : [];
  const userReviewsById = new Map(userReviews.map((review) => [review.id, review]));
  const resolvedReviewItems = resolvedReviews.map(({ media, review }) => ({
    media,
    review: userReviewsById.get(review.id) || review
  }));

  return {
    isVisitor,
    targetUid,
    currentUser,
    watchlist,
    favorites,
    watched,
    reviews,
    friends,
    resolvedWatchlist,
    resolvedFavorites,
    resolvedWatched,
    resolvedReviews: resolvedReviewItems,
    reviewsLoading,
    reviewsError,
    userReviews,
    loading,
    isInitialLoading,
    error,
    isOffline,
    retry,
    userVm
  };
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
  return useViewModel(() => {
    if (repository) return new SocialViewModel(repository, { language });
    sharedSocialVM ||= new SocialViewModel(undefined, { language });
    return sharedSocialVM;
  }, { language });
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
  return useViewModel(() => {
    if (repository) return new ReviewViewModel(repository, { language });
    sharedReviewVM ||= new ReviewViewModel(undefined, { language });
    return sharedReviewVM;
  }, { language });
}

export default useViewModel;

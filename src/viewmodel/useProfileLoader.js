import { useCallback, useEffect, useMemo } from 'react';
import { useReviewViewModel, useUserViewModel } from './useViewModel.js';

/** @type {Array<import('../models/Review.js').Review>} */
const EMPTY_REVIEWS = [];

/**
 * Shared profile loader hook for own and visitor profile routes.
 * Reuses the shared `UserViewModel` for own profile routes (preserving hydrated lists between
 * `Profile` and `ProfileMediaCategory`), isolates visitor profiles on a fresh `UserViewModel`,
 * optionally loads full user review texts via `ReviewViewModel`, and re-hydrates media lists
 * via Repository cache/network when the active language changes.
 *
 * @param {Object} options
 * @param {string} [options.routeUid]
 * @param {Object|null} [options.user]
 * @param {Object|null} [options.userProfile]
 * @param {string} options.normalizedLang
 * @param {boolean} [options.enabled=true]
 * @param {boolean} [options.includeReviews=false]
 */
export function useProfileLoader({
  routeUid = undefined,
  user = null,
  userProfile = null,
  normalizedLang,
  enabled = true,
  includeReviews = false
}) {
  // Distingue il profilo personale (istanza condivisa) da quello visitatore (istanza isolata).
  const isVisitor = Boolean(routeUid && (!user?.uid || routeUid !== user.uid));
  const targetUid = isVisitor ? routeUid : (user?.uid || null);
  const shouldLoadReviews = Boolean(enabled && includeReviews && user?.uid && targetUid);

  const userVm = useUserViewModel({
    language: normalizedLang,
    initialUser: isVisitor ? null : (userProfile || user),
    shared: !isVisitor
  });
  const {
    currentUser,
    loadedUid,
    loadedLanguage,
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

  const {
    userReviews: storedUserReviews,
    userReviewsUid,
    userReviewsLoading: reviewsLoading,
    userReviewsError: reviewsError,
    loadUserReviews
  } = useReviewViewModel({ language: normalizedLang });

  // Carica o re-idrata il profilo solo al cambio di utente target o lingua attiva.
  useEffect(() => {
    if (!enabled || !user?.uid || !targetUid) return;
    if (loadedUid === targetUid && loadedLanguage === normalizedLang) return;
    void loadProfile(targetUid, { isVisitor, language: normalizedLang });
  }, [enabled, user?.uid, targetUid, isVisitor, loadedUid, loadedLanguage, normalizedLang, loadProfile]);

  // Carica i testi completi delle recensioni solo sulle schermate che le espongono.
  useEffect(() => {
    if (!shouldLoadReviews || !targetUid || userReviewsUid === targetUid) return;
    void loadUserReviews(targetUid);
  }, [shouldLoadReviews, targetUid, userReviewsUid, loadUserReviews]);

  // Forza un ricaricamento completo bypassando la cache (usato dal pulsante Riprova).
  const retry = useCallback(() => {
    if (!enabled || !user?.uid || !targetUid) return;
    void loadProfile(targetUid, { isVisitor, language: normalizedLang, force: true });
    if (includeReviews) {
      void loadUserReviews(targetUid);
    }
  }, [enabled, includeReviews, user?.uid, targetUid, isVisitor, loadProfile, loadUserReviews, normalizedLang]);

  const isInitialLoading = Boolean(enabled && user?.uid && targetUid && loadedUid !== targetUid && !error);
  const userReviews = userReviewsUid === targetUid ? storedUserReviews : EMPTY_REVIEWS;

  const resolvedReviewItems = useMemo(() => {
    if (userReviews.length === 0) return resolvedReviews;
    const userReviewsById = new Map(userReviews.map((review) => [review.id, review]));
    return resolvedReviews.map(({ media, review }) => ({
      media,
      review: (review?.id && userReviewsById.get(review.id)) || review
    }));
  }, [resolvedReviews, userReviews]);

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
    reviewsLoading: shouldLoadReviews ? reviewsLoading : false,
    reviewsError: shouldLoadReviews ? reviewsError : null,
    userReviews,
    loading,
    isInitialLoading,
    error,
    isOffline,
    retry,
    userVm
  };
}

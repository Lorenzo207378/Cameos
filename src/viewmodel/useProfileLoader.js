import { useCallback, useEffect } from 'react';
import { useUserViewModel } from './useViewModel.js';

/**
 * Shared profile loader hook for own and visitor profile routes.
 * Reuses the shared `UserViewModel` for own profile routes (preserving hydrated lists between
 * `Profile` and `ProfileMediaCategory`), isolates visitor profiles on a fresh `UserViewModel`,
 * and re-hydrates media lists via Repository cache/network when the active language changes.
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
  // Distingue il profilo personale (istanza condivisa) da quello visitatore (istanza isolata).
  const isVisitor = Boolean(routeUid && (!user?.uid || routeUid !== user.uid));
  const targetUid = isVisitor ? routeUid : (user?.uid || null);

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

  // Carica o re-idrata il profilo solo al cambio di utente target o lingua attiva.
  useEffect(() => {
    if (!enabled || !user?.uid || !targetUid) return;
    if (loadedUid === targetUid && loadedLanguage === normalizedLang) return;
    void loadProfile(targetUid, { isVisitor, language: normalizedLang });
  }, [enabled, user?.uid, targetUid, isVisitor, loadedUid, loadedLanguage, normalizedLang, loadProfile]);

  // Forza un ricaricamento completo bypassando la cache (usato dal pulsante Riprova).
  const retry = useCallback(() => {
    if (!enabled || !user?.uid || !targetUid) return;
    void loadProfile(targetUid, { isVisitor, language: normalizedLang, force: true });
  }, [enabled, user?.uid, targetUid, isVisitor, loadProfile, normalizedLang]);

  const isInitialLoading = Boolean(enabled && user?.uid && targetUid && loadedUid !== targetUid && !error);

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
    resolvedReviews,
    loading,
    isInitialLoading,
    error,
    isOffline,
    retry,
    userVm
  };
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useNetwork } from '../contexts/NetworkContext.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useMovieViewModel, useSeriesViewModel, useUserViewModel } from '../viewmodel/useViewModel.js';
import { PREFERENCE_FIELDS } from '../models/User.js';
import { filterByMediaType } from '../utils/media/mediaLabels.js';
import { useGoBack, useScrollToTop } from '../utils/dom/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import LoadingScreen from '../components/LoadingScreen.jsx';
import ProfileGuestCard from '../components/profile/ProfileGuestCard.jsx';
import ProfileMediaFilter from '../components/profile/ProfileMediaFilter.jsx';
import MediaCategoryLayout from '../components/media/MediaCategoryLayout.jsx';
import PageNotFound from './PageNotFound.jsx';
import '../css/media/mediaCategory.css';
import '../css/common/elements.css';

/** @type {Array<any>} */
const EMPTY_LIST = [];
const VALID_MEDIA_FILTERS = new Set(['movie', 'tv', 'season', 'episode']);

/**
 * ProfileMediaCategory
 * Pagina griglia completa per una collezione del profilo utente (watchlist, favorites, watched),
 * gemella di `MovieCategory.jsx` e `TVSeriesCategory.jsx` su `MediaCategoryLayout`.
 */
export default function ProfileMediaCategory() {
  const { user, userProfile, loading: authLoading } = useAuth();
  const { isOffline } = useNetwork();
  const { t, normalizedLang } = useTranslation();
  const { uid: routeUid, collection } = useParams();
  const [searchParams] = useSearchParams();

  const isValidCollection = typeof collection === 'string' && PREFERENCE_FIELDS.includes(/** @type {any} */ (collection));
  const collectionKey = isValidCollection ? /** @type {'watchlist'|'favorites'|'watched'} */ (collection) : null;
  const isVisitor = Boolean(routeUid && (!user?.uid || routeUid !== user.uid));
  const targetUid = isVisitor ? routeUid : (user?.uid || null);

  const [mediaTypeFilter, setMediaTypeFilter] = useState(() => {
    const initial = searchParams.get('type');
    return /** @type {'movie'|'tv'|'season'|'episode'} */ (
      initial && VALID_MEDIA_FILTERS.has(initial) ? initial : 'movie'
    );
  });

  const {
    currentUser,
    loadedUid,
    error: vmError,
    loadUser
  } = useUserViewModel({
    initialUser: isVisitor ? null : (userProfile || user),
    shared: !isVisitor
  });
  const {
    categoryMovies,
    categoryPagination: moviePagination,
    loadMoviesFromRefs
  } = useMovieViewModel({ language: normalizedLang });
  const {
    categorySeries,
    categoryPagination: seriesPagination,
    loadSeriesMediaFromRefs
  } = useSeriesViewModel({ language: normalizedLang });

  const activeUser = currentUser?.uid === targetUid ? currentUser : null;
  const isMovieFilter = mediaTypeFilter === 'movie';
  const loadMedia = isMovieFilter ? loadMoviesFromRefs : loadSeriesMediaFromRefs;
  const categoryKey = collectionKey && targetUid ? `profile:${targetUid}:${collectionKey}:${mediaTypeFilter}` : '';
  const filteredRawRefs = useMemo(
    () => filterByMediaType(collectionKey ? (activeUser?.[collectionKey] || EMPTY_LIST) : EMPTY_LIST, mediaTypeFilter),
    [activeUser, collectionKey, mediaTypeFilter]
  );

  useEffect(() => {
    if (!collectionKey || !user?.uid || !targetUid || loadedUid === targetUid) return;
    void loadUser(targetUid, { isVisitor });
  }, [collectionKey, user?.uid, targetUid, isVisitor, loadedUid, loadUser]);

  useEffect(() => {
    if (!collectionKey || !user?.uid || !targetUid || loadedUid !== targetUid || !activeUser) return;
    void loadMedia(categoryKey, filteredRawRefs, { page: 1, language: normalizedLang });
  }, [collectionKey, user?.uid, targetUid, loadedUid, activeUser, categoryKey, filteredRawRefs, normalizedLang, loadMedia]);

  const mediaItems = (activeUser && categoryKey
    ? (isMovieFilter ? categoryMovies[categoryKey] : categorySeries[categoryKey])
    : EMPTY_LIST) || EMPTY_LIST;
  const pagination = activeUser && categoryKey
    ? (isMovieFilter ? moviePagination[categoryKey] : seriesPagination[categoryKey])
    : undefined;
  const hasMore = Boolean(pagination?.hasMore);
  const isLoadingMore = Boolean(pagination?.loadingMore);
  const isWrongLanguage = Boolean(pagination?.language && pagination.language !== normalizedLang);

  const isUserLoading = Boolean(collectionKey && user?.uid && targetUid && loadedUid !== targetUid && !vmError);
  const isInitialLoading = isUserLoading || Boolean(
    collectionKey
    && user?.uid
    && targetUid
    && loadedUid === targetUid
    && !vmError
    && filteredRawRefs.length > 0
    && mediaItems.length === 0
    && (!pagination || pagination.loading)
  );

  const goBack = useGoBack(APP_ROUTES.profileOf(isVisitor ? routeUid : undefined));
  useScrollToTop(`${targetUid || 'me'}-${collection || 'invalid'}`, !authLoading && !isInitialLoading);

  const handleLoadMore = useCallback(async () => {
    if (!collectionKey || !activeUser || !categoryKey || isLoadingMore || !hasMore) return;
    const params = isWrongLanguage
      ? { page: 1, language: normalizedLang, force: true }
      : { append: true, language: normalizedLang };
    await loadMedia(categoryKey, filteredRawRefs, params);
  }, [collectionKey, activeUser, categoryKey, isLoadingMore, hasMore, isWrongLanguage, filteredRawRefs, normalizedLang, loadMedia]);

  const handleRetry = useCallback(async () => {
    if (!collectionKey || !user?.uid || !targetUid || !categoryKey) return;
    const loaded = await loadUser(targetUid, { isVisitor, force: true });
    if (!loaded) return;
    const freshRefs = filterByMediaType(loaded[collectionKey] || EMPTY_LIST, mediaTypeFilter);
    await loadMedia(categoryKey, freshRefs, { page: 1, language: normalizedLang, force: true });
  }, [collectionKey, user?.uid, targetUid, categoryKey, isVisitor, mediaTypeFilter, normalizedLang, loadUser, loadMedia]);

  if (!collectionKey) {
    return <PageNotFound />;
  }

  if (authLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <ProfileGuestCard onBack={goBack} />;
  }

  if (isInitialLoading) {
    return <LoadingScreen />;
  }

  const profileData = currentUser || (isVisitor ? null : userProfile);
  if (isVisitor && !profileData && !vmError) {
    return <PageNotFound />;
  }

  const pageTitle = collectionKey === 'favorites'
    ? t('profile.favoritesTab')
    : collectionKey === 'watched'
      ? t('profile.watchedTab')
      : t('profile.watchlistTab');

  const collectionEmptyMessage = collectionKey === 'favorites'
    ? t('profile.noFavorites')
    : collectionKey === 'watched'
      ? t('profile.noWatched')
      : t('profile.noWatchlist');

  return (
    <MediaCategoryLayout
      title={pageTitle}
      subtitle={t('profile.title')}
      items={mediaItems}
      type="mixed"
      showRating={false}
      showCameos={false}
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
      error={vmError || pagination?.error || null}
      isOffline={isOffline}
      emptyMessage={(profileData?.[collectionKey]?.length ?? 0) > 0 ? t('profile.noFilteredMedia') : collectionEmptyMessage}
      headerActions={
        <ProfileMediaFilter
          value={mediaTypeFilter}
          onChange={setMediaTypeFilter}
        />
      }
      onBack={goBack}
      onLoadMore={handleLoadMore}
      onRetry={handleRetry}
    />
  );
}

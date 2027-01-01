import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useNetwork } from '../contexts/NetworkContext.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useProfileMediaViewModel, useUserViewModel } from '../viewmodel/useViewModel.js';
import { filterByMediaType } from '../utils/media/mediaLabels.js';
import { PREFERENCE_FIELDS } from '../models/User.js';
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
/** @type {Array<import('../utils/media/mediaReference.js').MediaReference>} */
const EMPTY_REFS = [];
const VALID_MEDIA_FILTERS = new Set(['all', 'movie', 'tv', 'season', 'episode']);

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
    return /** @type {'all'|'movie'|'tv'|'season'|'episode'} */ (
      initial && VALID_MEDIA_FILTERS.has(initial) ? initial : 'all'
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
    categoryMedia,
    categoryPagination,
    loadMediaFromRefs
  } = useProfileMediaViewModel({
    language: normalizedLang,
    shared: !isVisitor
  });

  const activeUser = /** @type {import('../models/User.js').User|null} */ (currentUser?.uid === targetUid ? currentUser : null);
  const categoryKey = collectionKey && targetUid ? `profile:${targetUid}:${collectionKey}:${mediaTypeFilter}` : '';
  const collectionRefs = collectionKey ? (activeUser?.[collectionKey] ?? EMPTY_REFS) : EMPTY_REFS;
  const filteredTargets = useMemo(
    () => filterByMediaType(collectionRefs, mediaTypeFilter),
    [collectionRefs, mediaTypeFilter]
  );

  useEffect(() => {
    if (!collectionKey || !user?.uid || !targetUid || loadedUid === targetUid) return;
    void loadUser(targetUid, { isVisitor });
  }, [collectionKey, user?.uid, targetUid, isVisitor, loadedUid, loadUser]);

  useEffect(() => {
    if (!collectionKey || !user?.uid || !targetUid || loadedUid !== targetUid || !activeUser) return;
    void loadMediaFromRefs(categoryKey, filteredTargets, { page: 1, language: normalizedLang });
  }, [collectionKey, user?.uid, targetUid, loadedUid, activeUser, categoryKey, filteredTargets, normalizedLang, isOffline, loadMediaFromRefs]);

  const pagination = activeUser && categoryKey ? categoryPagination[categoryKey] : undefined;
  const isWrongLanguage = Boolean(pagination?.language && pagination.language !== normalizedLang);
  const mediaItems = (activeUser && categoryKey && !isWrongLanguage ? categoryMedia[categoryKey] : EMPTY_LIST) || EMPTY_LIST;
  const hasMore = !vmError && !isWrongLanguage && Boolean(pagination?.hasMore);
  const isLoadingMore = Boolean(pagination?.loadingMore);

  const isUserLoading = Boolean(collectionKey && user?.uid && targetUid && loadedUid !== targetUid && !vmError);
  const isCollectionLoading = Boolean(
    !vmError
    && loadedUid === targetUid
    && filteredTargets.length > 0
    && (!pagination || pagination.loading || (isWrongLanguage && !pagination.error))
  );

  const goBack = useGoBack(APP_ROUTES.profileOf(isVisitor ? routeUid : undefined));
  useScrollToTop(`${targetUid || 'me'}-${collection || 'invalid'}`, !authLoading && !isUserLoading);

  const handleLoadMore = useCallback(() => {
    if (!hasMore || isLoadingMore) return;
    void loadMediaFromRefs(categoryKey, filteredTargets, { append: true, language: normalizedLang });
  }, [hasMore, isLoadingMore, categoryKey, filteredTargets, normalizedLang, loadMediaFromRefs]);

  const handleRetryUser = useCallback(() => {
    if (!collectionKey || !user?.uid || !targetUid) return;
    void loadUser(targetUid, { isVisitor, force: true });
  }, [collectionKey, user?.uid, targetUid, isVisitor, loadUser]);

  const handleRetryMedia = useCallback(() => {
    if (!activeUser || !categoryKey) return;
    void loadMediaFromRefs(categoryKey, filteredTargets, { page: 1, language: normalizedLang, force: true });
  }, [activeUser, categoryKey, filteredTargets, normalizedLang, loadMediaFromRefs]);

  if (!collectionKey) {
    return <PageNotFound />;
  }

  if (authLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <ProfileGuestCard onBack={goBack} className="flex-grow-1" />;
  }

  if (isUserLoading) {
    return <LoadingScreen />;
  }

  if (isVisitor && !currentUser && !vmError) {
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
      loading={isCollectionLoading}
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
      error={vmError || pagination?.error || null}
      isOffline={isOffline}
      emptyMessage={
        collectionRefs.length > 0 && filteredTargets.length === 0
          ? t('profile.noFilteredMedia')
          : collectionEmptyMessage
      }
      headerActions={
        <ProfileMediaFilter
          value={mediaTypeFilter}
          onChange={setMediaTypeFilter}
        />
      }
      onBack={goBack}
      onLoadMore={handleLoadMore}
      onRetry={vmError ? handleRetryUser : handleRetryMedia}
    />
  );
}

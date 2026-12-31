import {useEffect, useMemo} from 'react';
import {useSearchParams} from 'react-router-dom';
import {useTranslation} from '../contexts/LanguageContext.jsx';
import {useNetwork} from '../contexts/NetworkContext.jsx';
import {useSearchViewModel} from '../viewmodel/useViewModel.js';
import {useGoBack, useScrollToTop} from '../utils/dom/domUtils.js';
import {APP_ROUTES} from '../utils/appRoutes.js';
import {normalizeSearchRequest} from '../utils/media/search.js';
import MediaCarousel from '../components/media/MediaCarousel.jsx';
import CastCarousel from '../components/media/CastCarousel.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import '../css/pages/searchPage.css';
import '../css/common/text.css';

/** @type {Array<Object>} */
const EMPTY_ITEMS = [];

export default function Search() {
  const [params] = useSearchParams();
  const { t, normalizedLang } = useTranslation();
  const { isOffline } = useNetwork();
  const goBack = useGoBack(APP_ROUTES.movies);
  const { query, filter } = normalizeSearchRequest(params.get('q') || '', params.get('filter') || 'all');

  const {
    query: stateQuery, filter: stateFilter, sections, categoryResults, categoryPagination,
    loading, error, hasSearched, search, searchMedia, searchPeople, retrySearch
  } = useSearchViewModel({ language: normalizedLang });

  useEffect(() => {
    void search({ query, filter, language: normalizedLang });
  }, [query, filter, normalizedLang, isOffline, search]);

  const loadMoreBySection = useMemo(() => {
    const opts = { query, append: true, language: normalizedLang };
    return {
      movie: () => {
        void searchMedia('movie', opts);
      },
      tv: () => {
        void searchMedia('tv', opts);
      },
      actor: () => {
        void searchPeople('actor', opts);
      },
      director: () => {
        void searchPeople('director', opts);
      }
    };
  }, [query, normalizedLang, searchMedia, searchPeople]);

  const isRouteSynced = stateQuery === query && stateFilter === filter;
  const isLoading = Boolean(query) && (loading || !isRouteSynced);
  const visibleSections = isRouteSynced
    ? sections.filter((s) => (categoryResults?.[s.id]?.length || 0) > 0 || Boolean(categoryPagination?.[s.id]?.hasMore))
    : [];
  const hasError = isRouteSynced && Boolean(error || sections.some((s) => Boolean(categoryPagination?.[s.id]?.error)));

  useScrollToTop(`${query}:${filter}`, !isLoading);

  if (isLoading) return <LoadingScreen />;

  return (
    <div className="search-page w-100 carousel-page-padding carousel-page-padding-compact">
      <div className="d-flex flex-column align-items-start mb-4">
        <button
          type="button"
          onClick={goBack}
          className="btn btn-dark rounded-circle shadow-lg d-flex align-items-center justify-content-center border border-secondary border-opacity-50 back-btn flex-shrink-0 mb-2 mb-md-3"
          aria-label={t('detail.goBack')}
          title={t('detail.goBack')}
        >
          <i className="bi bi-arrow-left text-white" aria-hidden="true" />
        </button>
        <h1 className="search-page-title text-white fw-bold mb-2 min-w-0">{t('search.title')}</h1>
        {query && <p className="search-page-query text-white-50 text-break mb-0">{query}</p>}
      </div>
      {isOffline && (
        <div className="alert alert-warning d-flex align-items-center gap-2 mb-4" role="status">
          <i className="bi bi-wifi-off flex-shrink-0" aria-hidden="true" />
          <span>{t('search.offlineNotice')}</span>
        </div>
      )}
      {hasError && (
        <div className="d-flex align-items-center gap-3 mb-4" role="alert">
          <span className="text-warning">{t('common.error')}</span>
          <button type="button" className="btn btn-outline-success rounded-pill" onClick={retrySearch}>{t('common.retry')}</button>
        </div>
      )}
      {!hasError && (!isRouteSynced || !hasSearched) && <p className="text-white-50">{t('search.prompt')}</p>}
      {!hasError && isRouteSynced && hasSearched && !visibleSections.length && <p className="text-white-50">{t('common.noResults')}</p>}
      {visibleSections.map(/** @returns {import('react').JSX.Element} */ (section) => {
        const items = categoryResults?.[section.id] || EMPTY_ITEMS;
        const { hasMore = false, loadingMore = false } = categoryPagination?.[section.id] || {};
        const title = t(section.titleKey);
        const onLoadMore = loadMoreBySection[section.id];
        if (section.kind === 'people' && !items.length && hasMore) {
          return (
            <section key={section.id} className="mb-4 text-white" aria-label={title}>
              <h2 className="h5">{title}</h2>
              <button type="button" className="btn btn-outline-success rounded-pill d-inline-flex align-items-center gap-2" onClick={onLoadMore} disabled={loadingMore}>
                {loadingMore && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
                {loadingMore ? t('common.loading') : t('search.more')}
              </button>
            </section>
          );
        }
        return (
          <div key={section.id} className="mb-4">
            {section.kind === 'people'
              ? <CastCarousel title={title} cast={items} showRoles={false} onLoadMore={onLoadMore} hasMore={hasMore} isLoadingMore={loadingMore} />
              : <MediaCarousel title={title} items={items} type={section.type || undefined} onLoadMore={onLoadMore} hasMore={hasMore} isLoadingMore={loadingMore} />}
          </div>
        );
      })}
    </div>
  );
}

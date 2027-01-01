import { useCallback, useEffect, useMemo } from 'react';
import LoadingScreen from '../components/LoadingScreen.jsx';
import TrendingMediaCardSlider from '../components/media/TrendingMediaCardSlider.jsx';
import MediaCarousel from '../components/media/MediaCarousel.jsx';
import { useScrollToTop } from '../utils/dom/domUtils.js';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { SERIES_CATEGORY_CONFIG } from '../utils/media/mediaCategoryConfig.js';
import { getSeriesCarouselSections } from '../utils/media/mediaCategoryPresentation.js';
import { useSeriesViewModel } from '../viewmodel/useViewModel.js';
import '../css/common/carouselControls.css';
import '../css/common/text.css';
import '../css/common/moviesAndSeries.css';

const SERIES_CATEGORY_KEYS = Object.keys(SERIES_CATEGORY_CONFIG);

export default function TVSeries() {
  const { t, normalizedLang } = useTranslation();

  const seriesViewModel = useSeriesViewModel({ language: normalizedLang });

  const {
    trendingSeries,
    categorySeries,
    categoryPagination,
    feedLoaded,
    error: seriesError,
    loadSeriesFeed,
    loadTrendingSeries,
    loadSeriesFromCategory
  } = seriesViewModel;

  const isInitialLoading = !feedLoaded && trendingSeries.length === 0 && !seriesError;

  useScrollToTop('tv-series', !isInitialLoading);

  // Fetch feed serie TV (trending + upcoming + categories) from ViewModel on mount
  useEffect(() => {
    void loadSeriesFeed({ language: normalizedLang });
  }, [loadSeriesFeed, normalizedLang]);

  const carouselSections = useMemo(
    () => getSeriesCarouselSections({ categorySeries }, t),
    [categorySeries, t]
  );

  const loadMoreByCategory = useMemo(() => {
    /** @type {Record<string, () => void>} */
    const handlers = {};
    for (const key of SERIES_CATEGORY_KEYS) {
      handlers[key] = () => { void loadSeriesFromCategory(key, { append: true, language: normalizedLang }); };
    }
    return handlers;
  }, [loadSeriesFromCategory, normalizedLang]);

  const retryByCategory = useMemo(() => {
    /** @type {Record<string, () => void>} */
    const handlers = {};
    for (const key of SERIES_CATEGORY_KEYS) {
      handlers[key] = () => { void loadSeriesFromCategory(key, { language: normalizedLang, force: true }); };
    }
    return handlers;
  }, [loadSeriesFromCategory, normalizedLang]);

  const handleRetryTrending = useCallback(() => {
    void loadTrendingSeries({ language: normalizedLang, force: true });
  }, [loadTrendingSeries, normalizedLang]);

  if (isInitialLoading) {
    return <LoadingScreen />;
  }

  return (
    <div className="catalog-page position-relative w-100">
      <div className="main-page w-100">
        <h1 className="visually-hidden">{t('nav.tvSeries')}</h1>
        <TrendingMediaCardSlider
          items={trendingSeries}
          loading={!feedLoaded}
          error={seriesError}
          onRetry={handleRetryTrending}
          className="mb-3"
        />

        {carouselSections.map(/** @returns {import('react').JSX.Element} */ (section) => {
          const pagination = categoryPagination?.[section.key];
          return (
            <MediaCarousel
              key={section.key}
              categoryKey={section.key}
              title={section.title}
              subtitle={section.subtitle}
              items={section.items}
              loading={!pagination || pagination.loading}
              error={pagination?.error}
              type="tv"
              upcoming={Boolean(SERIES_CATEGORY_CONFIG[section.key]?.isUpcoming)}
              onLoadMore={loadMoreByCategory[section.key]}
              onRetry={retryByCategory[section.key]}
              hasMore={pagination?.language === normalizedLang && pagination.hasMore}
              isLoadingMore={pagination?.loadingMore}
              className="mb-3 mb-md-4"
            />
          );
        })}
      </div>
    </div>
  );
}

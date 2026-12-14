import { useCallback, useEffect, useMemo } from 'react';
import LoadingScreen from '../components/LoadingScreen.jsx';
import TrendingMediaCardSlider from '../components/media/TrendingMediaCardSlider.jsx';
import MediaCarousel from '../components/media/MediaCarousel.jsx';
import { useScrollToTop } from '../utils/dom/domUtils.js';
import ReviewSection from '../components/ReviewSection.jsx';
import { INITIAL_COMMUNITY_REVIEWS } from '../data/catalogData.js';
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
    loadSeriesFromCategory,
    loadUpcomingSeries
  } = seriesViewModel;

  const isInitialLoading = !feedLoaded && trendingSeries.length === 0 && !seriesError;

  useScrollToTop('tv-series', !isInitialLoading);

  // Fetch feed serie TV (trending + upcoming + categories) from ViewModel on mount
  useEffect(() => {
    void loadSeriesFeed({ language: normalizedLang });
  }, [loadSeriesFeed, normalizedLang]);

  const tvReviews = useMemo(
    () => INITIAL_COMMUNITY_REVIEWS.filter((r) => r.mediaType === 'tv' || r.mediaType === 'episode'),
    []
  );

  const carouselSections = useMemo(
    () => getSeriesCarouselSections({ categorySeries }, t),
    [categorySeries, t]
  );

  const loadMoreByCategory = useMemo(() => {
    /** @type {Record<string, () => void>} */
    const handlers = {};
    for (const key of SERIES_CATEGORY_KEYS) {
      handlers[key] = key === 'upcoming'
        ? () => { void loadUpcomingSeries({ append: true, language: normalizedLang }); }
        : () => { void loadSeriesFromCategory(key, { append: true, language: normalizedLang }); };
    }
    return handlers;
  }, [loadSeriesFromCategory, loadUpcomingSeries, normalizedLang]);

  const retryByCategory = useMemo(() => {
    /** @type {Record<string, () => void>} */
    const handlers = {};
    for (const key of SERIES_CATEGORY_KEYS) {
      handlers[key] = key === 'upcoming'
        ? () => { void loadUpcomingSeries({ language: normalizedLang, force: true }); }
        : () => { void loadSeriesFromCategory(key, { language: normalizedLang, force: true }); };
    }
    return handlers;
  }, [loadSeriesFromCategory, loadUpcomingSeries, normalizedLang]);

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
          type="tv"
          className="mb-3"
          loading={!feedLoaded}
          error={seriesError}
          onRetry={handleRetryTrending}
        />

        {carouselSections.map((section) => (
          <MediaCarousel
            key={section.key}
            categoryKey={section.key}
            title={section.title}
            subtitle={section.subtitle}
            items={section.items}
            loading={!categoryPagination?.[section.key] || Boolean(categoryPagination[section.key].loading)}
            error={categoryPagination?.[section.key]?.error}
            type="tv"
            upcoming={Boolean(SERIES_CATEGORY_CONFIG[section.key]?.isUpcoming)}
            onLoadMore={loadMoreByCategory[section.key]}
            onRetry={retryByCategory[section.key]}
            hasMore={categoryPagination?.[section.key]?.hasMore}
            isLoadingMore={categoryPagination?.[section.key]?.loadingMore}
          />
        ))}

        {/* SEZIONE: RECENSIONI DELLA COMMUNITY */}
        <ReviewSection
          initialReviews={tvReviews}
          targetKey="tv:1418"
          title={t('reviews.sectionTitle')}
        />
      </div>
    </div>
  );
}

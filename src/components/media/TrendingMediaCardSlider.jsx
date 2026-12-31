import PropTypes from 'prop-types';
import { useState, useEffect, useCallback } from 'react';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import TrendingMediaCardLateral from './TrendingMediaCardLateral.jsx';
import TrendingMediaCardMain from './TrendingMediaCardMain.jsx';
import { useHorizontalSwipe } from '../../utils/dom/domUtils.js';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import '../../css/common/carouselControls.css';
import '../../css/common/text.css';
import '../../css/media/trendingMediaCardSlider.css';

/**
 * Prepara i soli dati usati dalle card dal modello nella lingua attiva.
 * @param {import('../../models/Movie.js').Movie|import('../../models/Series.js').Series} item
 * @param {(path: string) => string} t
 * @param {(text: string, params?: Object<string, *>) => string} formatTranslation
 * @returns {Object|null}
 */
function extractMediaPresentation(item, t, formatTranslation) {
  if (!item) return null;

  const isMovie = 'title' in item;
  const itemId = item.id ?? '';
  const extraBadge = !isMovie && item.numberOfSeasons
    ? formatTranslation(t(item.numberOfSeasons === 1 ? 'slider.seasonsCountSingle' : 'slider.seasonsCount'), { count: item.numberOfSeasons })
    : ((isMovie ? item.releaseDate : item.firstAirDate)?.slice(0, 4) || '');

  return {
    detailPath: isMovie ? APP_ROUTES.movie(itemId) : APP_ROUTES.seriesOf(itemId),
    title: (isMovie ? item.title : item.name) || t('slider.unknownTitle'),
    backdropSrc: item.getBackdropUrl(),
    rating: item.voteAverage,
    extraBadge,
    overviewSnippet: item.overview || t('slider.plotUpdating')
  };
}

/** @type {Array<any>} */
const EMPTY_ITEMS = [];

/**
 * TrendingMediaCardSlider
 * Slider / Carousel superiore per i top trend con rotazione automatica (7s) e supporto sliding touch.
 * @param {Object} props
 * @param {Array<import('../../models/Movie.js').Movie|import('../../models/Series.js').Series>} [props.items=[]] - Top 10 titoli
 * @param {boolean} [props.loading=false]
 * @param {Error|string|Object|null} [props.error=null]
 * @param {() => void} [props.onRetry]
 */
export default function TrendingMediaCardSlider({ items = EMPTY_ITEMS, loading = false, error = null, onRetry }) {
  const { isDesktop } = useDevice();
  const { t, formatTranslation } = useTranslation();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState('');
  const [isFlipped, setIsFlipped] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const isPaused = isHovered || isFocused || isFlipped;

  const total = Math.min(items.length, 10);
  const safeCurrentIndex = total > 0 ? currentIndex % total : 0;
  const showPreviews = isDesktop && total > 1;

  const stepSlide = useCallback((delta) => {
    if (total <= 1) return;
    setIsFlipped(false);
    setSlideDirection(delta > 0 ? 'next' : 'prev');
    setCurrentIndex((prev) => (prev + delta + total) % total);
  }, [total]);

  const nextSlide = useCallback(() => stepSlide(1), [stepSlide]);
  const prevSlide = () => stepSlide(-1);

  const selectSlide = (index) => {
    if (index === safeCurrentIndex) return;
    setIsFlipped(false);
    setSlideDirection(index > safeCurrentIndex ? 'next' : 'prev');
    setCurrentIndex(index);
  };

  const swipeHandlers = useHorizontalSwipe({
    onSwipeLeft: total > 1 ? nextSlide : undefined,
    onSwipeRight: total > 1 ? prevSlide : undefined
  });

  useEffect(() => {
    if (total <= 1 || isPaused) return undefined;
    const interval = setInterval(nextSlide, 7000);
    return () => clearInterval(interval);
  }, [total, isPaused, nextSlide]);

  if (total === 0) {
    if (!loading && !error) return null;
    return (
      <section className="trending-carousel-wrapper mb-3" aria-busy={loading} data-catalog-loading={loading && !error}>
        <div className={`trending-card-active ${error ? '' : 'catalog-placeholder '}mx-auto d-flex flex-column align-items-center justify-content-center gap-2 text-center px-3`.trim()}>
          <span role={error ? 'alert' : 'status'} className={error ? 'text-warning' : 'text-white'}>
            {t(error ? 'common.error' : 'common.loading')}
          </span>
          {error && onRetry && (
            <button type="button" className="btn btn-outline-success rounded-pill" onClick={onRetry}>
              {t('common.retry')}
            </button>
          )}
        </div>
        <div className="trending-carousel-controls" aria-hidden="true" />
      </section>
    );
  }

  const prevIndex = (safeCurrentIndex - 1 + total) % total;
  const nextIndex = (safeCurrentIndex + 1) % total;
  const currentMedia = extractMediaPresentation(items[safeCurrentIndex], t, formatTranslation);
  const prevMedia = showPreviews ? extractMediaPresentation(items[prevIndex], t, formatTranslation) : null;
  const nextMedia = showPreviews ? extractMediaPresentation(items[nextIndex], t, formatTranslation) : null;

  return (
    <section
      className="trending-carousel-wrapper position-relative mb-3"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false);
      }}
      {...swipeHandlers}
      aria-label={t('slider.carouselAria')}
    >
      <div className="trending-carousel-track d-flex align-items-center justify-content-center w-100">
        {showPreviews && (
          <TrendingMediaCardLateral
            media={prevMedia}
            rank={prevIndex + 1}
            side="left"
            animationClass={slideDirection === 'next' ? 'side-anim-left-next' : ''}
            onSelect={prevSlide}
          />
        )}

        <TrendingMediaCardMain
          media={currentMedia}
          rank={safeCurrentIndex + 1}
          slideDirection={slideDirection}
          isFlipped={isFlipped}
          onToggleFlip={() => setIsFlipped((prev) => !prev)}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) setSlideDirection('');
          }}
        />

        {showPreviews && (
          <TrendingMediaCardLateral
            media={nextMedia}
            rank={nextIndex + 1}
            side="right"
            animationClass={slideDirection === 'prev' ? 'side-anim-right-prev' : ''}
            onSelect={nextSlide}
          />
        )}
      </div>

      {total > 1 && (
        <div className="trending-carousel-controls mx-auto">
          <div className="trending-navigation d-flex align-items-center justify-content-center">
            <button
              type="button"
              className="rounded-circle d-flex align-items-center justify-content-center carousel-nav-btn"
              onClick={prevSlide}
              aria-label={t('slider.prevSlide')}
            >
              <i className="bi bi-chevron-left text-white" aria-hidden="true" />
            </button>
          </div>

          <div className="trending-dots d-flex justify-content-center align-items-center flex-wrap">
            {items.slice(0, total).map((item, idx) => (
              <button
                key={item?.id ?? idx}
                type="button"
                className={`hero-dot p-0 ${idx === safeCurrentIndex ? 'active' : ''}`}
                onClick={() => selectSlide(idx)}
                aria-label={formatTranslation(t('slider.goToSlide'), { index: idx + 1 })}
                aria-current={idx === safeCurrentIndex ? 'true' : undefined}
              />
            ))}
          </div>

          <div className="trending-navigation d-flex align-items-center justify-content-center">
            <button
              type="button"
              className="rounded-circle d-flex align-items-center justify-content-center carousel-nav-btn"
              onClick={nextSlide}
              aria-label={t('slider.nextSlide')}
            >
              <i className="bi bi-chevron-right text-white" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

TrendingMediaCardSlider.propTypes = {
  items: PropTypes.array,
  loading: PropTypes.bool,
  error: PropTypes.oneOfType([
    PropTypes.instanceOf(Error),
    PropTypes.string,
    PropTypes.object
  ]),
  onRetry: PropTypes.func
};

import { useRef, useState, useEffect, useLayoutEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { useHorizontalSwipe } from '../../utils/dom/domUtils.js';
import '../../css/common/carouselControls.css';
import '../../css/tv/tvSeasonsSection.css';

// Calcola una larghezza che mostri solo pillole intere senza tagliarne nessuna a metà.
function computePillViewport(wrapper, track, container, leftBtn, rightBtn, overrideContentWidth = 0) {
  if (!wrapper || !track) return null;

  let availableContentWidth = overrideContentWidth;
  if (typeof availableContentWidth !== 'number' || availableContentWidth <= 0) {
    const style = window.getComputedStyle(wrapper);
    availableContentWidth = Math.max(
      0,
      wrapper.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
    );
  }

  const children = Array.from(track.children);
  if (children.length === 0 || availableContentWidth <= 0) return null;

  let widths;
  track.dataset.measuring = 'true';
  try {
    widths = children.map((el) => Math.ceil(el.getBoundingClientRect().width));
  } finally {
    delete track.dataset.measuring;
  }
  if (widths.some((w) => w <= 0)) return null;

  const trackGap = parseFloat(window.getComputedStyle(track).gap) || 8;
  const totalWidth = widths.reduce((sum, w) => sum + w, 0) + (widths.length - 1) * trackGap;
  if (totalWidth <= availableContentWidth) {
    return { needsNavigation: false, viewportWidth: Math.floor(totalWidth), pillWidth: null };
  }

  const containerGap = container ? parseFloat(window.getComputedStyle(container).gap) || 10 : 10;
  const buttonsSpace =
    (leftBtn?.getBoundingClientRect().width || 32) +
    (rightBtn?.getBoundingClientRect().width || 32) +
    containerGap * 2;
  const maxViewportWidth = Math.max(0, Math.floor(availableContentWidth - buttonsSpace));
  const maxPillWidth = Math.max(...widths);

  const visibleCount = Math.max(
    1,
    Math.floor((maxViewportWidth + trackGap) / (maxPillWidth + trackGap))
  );
  const totalGaps = (visibleCount - 1) * trackGap;
  const pillWidth = Math.max(
    visibleCount === 1 ? Math.min(maxPillWidth, maxViewportWidth) : maxPillWidth,
    Math.floor((maxViewportWidth - totalGaps) / visibleCount)
  );
  const fittedWidth = visibleCount * pillWidth + totalGaps;

  return { needsNavigation: true, viewportWidth: Math.floor(fittedWidth), pillWidth };
}

/**
 * Barra orizzontale di selezione delle stagioni per desktop e tablet.
 * @param {Object} props
 * @param {number} props.seasonsCount
 * @param {number} [props.selectedSeasonNumber=1]
 * @param {(seasonNumber: number) => void} props.onSelectSeason
 * @param {string} [props.className='']
 */
export default function TVSeasonSelection({
  seasonsCount,
  selectedSeasonNumber = 1,
  onSelectSeason,
  className = ''
}) {
  const { t, langKey, formatTranslation } = useTranslation();
  const wrapperRef = useRef(/** @type {HTMLDivElement|null} */ (null));
  const containerRef = useRef(/** @type {HTMLDivElement|null} */ (null));
  const leftBtnRef = useRef(/** @type {HTMLButtonElement|null} */ (null));
  const rightBtnRef = useRef(/** @type {HTMLButtonElement|null} */ (null));
  const trackRef = useRef(/** @type {HTMLDivElement|null} */ (null));

  const [viewportWidth, setViewportWidth] = useState(/** @type {number|null} */ (null));
  const [pillWidth, setPillWidth] = useState(/** @type {number|null} */ (null));
  const [needsNavigation, setNeedsNavigation] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    setCanScrollLeft(track.scrollLeft > 2);
    setCanScrollRight(track.scrollLeft + track.clientWidth < track.scrollWidth - 2);
  }, []);

  const updatePillGeometry = useCallback((overrideContentWidth = 0) => {
    const layout = computePillViewport(
      wrapperRef.current,
      trackRef.current,
      containerRef.current,
      leftBtnRef.current,
      rightBtnRef.current,
      overrideContentWidth
    );
    if (!layout) return;

    setNeedsNavigation(layout.needsNavigation);
    setViewportWidth(layout.viewportWidth);
    setPillWidth(layout.pillWidth);
    if (!layout.needsNavigation && trackRef.current && trackRef.current.scrollLeft !== 0) {
      trackRef.current.scrollLeft = 0;
    }
    updateScrollState();
  }, [updateScrollState]);

  useLayoutEffect(() => {
    updatePillGeometry();
  }, [updatePillGeometry, seasonsCount, langKey, needsNavigation]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) updatePillGeometry(entry.contentRect.width);
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [updatePillGeometry]);

  // Centra la stagione attiva nel viewport orizzontale senza spostare lo scroll verticale della pagina
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const selectedBtn = track.children[selectedSeasonNumber - 1];
    if (selectedBtn instanceof HTMLElement && track.clientWidth > 0) {
      const btnLeft = selectedBtn.offsetLeft;
      const btnRight = btnLeft + selectedBtn.offsetWidth;
      if (btnLeft < track.scrollLeft || btnRight > track.scrollLeft + track.clientWidth) {
        const targetLeft = Math.max(0, btnLeft - Math.max(0, (track.clientWidth - selectedBtn.offsetWidth) / 2));
        track.scrollTo({ left: targetLeft, behavior: 'smooth' });
      }
    }
    updateScrollState();
  }, [selectedSeasonNumber, viewportWidth, updateScrollState]);

  const scrollByPage = (direction) => {
    const track = trackRef.current;
    if (!track) return;
    const trackGap = parseFloat(window.getComputedStyle(track).gap) || 8;
    const scrollAmount = (viewportWidth || track.clientWidth) + trackGap;
    track.scrollBy({ left: direction * scrollAmount, behavior: 'smooth' });
  };

  const swipeHandlers = useHorizontalSwipe({
    onSwipeLeft: () => scrollByPage(1),
    onSwipeRight: () => scrollByPage(-1)
  });

  if (!seasonsCount || seasonsCount <= 0) return null;

  const seasonNumbers = Array.from({ length: seasonsCount }, (_, idx) => idx + 1);

  return (
    <div ref={wrapperRef} className={`tv-season-selection-wrapper d-flex ${className}`.trim()}>
      <div ref={containerRef} className="tv-season-selection-container d-inline-flex align-items-center justify-content-center gap-2 mw-100">
        {needsNavigation && (
          <button
            ref={leftBtnRef}
            type="button"
            className="rounded-circle d-flex align-items-center justify-content-center carousel-nav-btn flex-shrink-0"
            onClick={() => scrollByPage(-1)}
            disabled={!canScrollLeft}
            aria-label={t('carousels.scrollLeft')}
          >
            <i className="bi bi-chevron-left text-white" aria-hidden="true" />
          </button>
        )}

        <div
          className="tv-season-selection-viewport overflow-hidden flex-shrink-0"
          style={viewportWidth ? { width: `${viewportWidth}px` } : {}}
          {...(needsNavigation ? swipeHandlers : {})}
        >
          <div
            ref={trackRef}
            onScroll={needsNavigation ? updateScrollState : undefined}
            className={`tv-season-selection-track position-relative d-flex gap-2 overflow-x-auto scrollbar-none py-1 ${needsNavigation ? 'tv-season-scroll-snap' : ''}`}
          >
            {seasonNumbers.map((seasonNum) => (
              <button
                key={seasonNum}
                type="button"
                onClick={() => onSelectSeason(seasonNum)}
                aria-pressed={selectedSeasonNumber === seasonNum}
                style={pillWidth ? { width: `${pillWidth}px` } : undefined}
                className={`btn rounded-pill px-3 px-lg-4 py-2 text-nowrap fw-semibold small flex-shrink-0 tv-season-pill ${
                  selectedSeasonNumber === seasonNum
                    ? 'btn-success shadow-sm'
                    : 'btn-dark text-white-50 border border-secondary border-opacity-25'
                }`}
              >
                {formatTranslation(t('detail.seasonLabel'), { number: seasonNum })}
              </button>
            ))}
          </div>
        </div>

        {needsNavigation && (
          <button
            ref={rightBtnRef}
            type="button"
            className="rounded-circle d-flex align-items-center justify-content-center carousel-nav-btn flex-shrink-0"
            onClick={() => scrollByPage(1)}
            disabled={!canScrollRight}
            aria-label={t('carousels.scrollRight')}
          >
            <i className="bi bi-chevron-right text-white" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

TVSeasonSelection.propTypes = {
  seasonsCount: PropTypes.number.isRequired,
  selectedSeasonNumber: PropTypes.number,
  onSelectSeason: PropTypes.func.isRequired,
  className: PropTypes.string
};

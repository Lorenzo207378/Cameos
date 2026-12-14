import { useEffect, useEffectEvent, useRef, useState } from 'react';

const END_TOLERANCE = 2;

/** @param {HTMLElement} track */
const getRemaining = (track) => track.scrollWidth - track.clientWidth - track.scrollLeft;

/** Check whether scrolling to `track.scrollLeft + delta` crosses the prefetch threshold.
 * @param {HTMLElement} track
 * @param {number} delta
 * @param {boolean} canLoadMore
 */
const shouldTriggerLoadMore = (track, delta, canLoadMore) =>
  canLoadMore
  && track.scrollWidth > track.clientWidth + END_TOLERANCE
  && getRemaining(track) - delta <= Math.max(600, track.clientWidth * 0.75);

/** Manage horizontal carousel navigation, button states and single-step pagination prefetch.
 * @param {Object} options
 * @param {number} options.itemCount
 * @param {() => *} [options.onLoadMore]
 * @param {boolean} [options.hasMore=false]
 * @param {boolean} [options.isLoadingMore=false]
 */
export function useCarouselNavigation({ itemCount, onLoadMore = undefined, hasMore = false, isLoadingMore = false }) {
  /** @type {import('react').RefObject<HTMLDivElement|null>} */
  const scrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  // True quando l'utente clicca "avanti" già a fondo corsa: fa scorrere appena arriva la nuova pagina.
  const scrollAfterLoadRef = useRef(false);
  const canLoadMore = Boolean(onLoadMore && hasMore && !isLoadingMore);
  const triggerLoadMore = useEffectEvent(() => onLoadMore?.());

  const handleNavClick = (direction) => {
    const track = scrollRef.current;
    if (!track) return;
    const delta = track.clientWidth || 400;

    if (direction === 'left') {
      scrollAfterLoadRef.current = false;
      if (track.scrollLeft > END_TOLERANCE) track.scrollBy({ left: -delta, behavior: 'smooth' });
      return;
    }

    if (getRemaining(track) > END_TOLERANCE) {
      track.scrollBy({ left: delta, behavior: 'smooth' });
      if (shouldTriggerLoadMore(track, delta, canLoadMore)) onLoadMore?.();
    } else if (canLoadMore) {
      scrollAfterLoadRef.current = true;
      onLoadMore?.();
    }
  };

  useEffect(() => {
    const track = scrollRef.current;
    if (!track) return undefined;

    const updateButtons = () => {
      setCanScrollLeft(track.scrollLeft > END_TOLERANCE);
      setCanScrollRight(getRemaining(track) > END_TOLERANCE);
    };

    const handleScroll = () => {
      updateButtons();
      if (shouldTriggerLoadMore(track, 0, canLoadMore)) triggerLoadMore();
    };

    const frame = requestAnimationFrame(() => {
      if (scrollAfterLoadRef.current && !isLoadingMore) {
        scrollAfterLoadRef.current = false;
        if (getRemaining(track) > END_TOLERANCE) {
          track.scrollBy({ left: track.clientWidth || 400, behavior: 'smooth' });
        }
      }
      updateButtons();
    });

    const resizeObserver = new ResizeObserver(updateButtons);
    resizeObserver.observe(track);
    track.addEventListener('scroll', handleScroll, { passive: true });
    track.addEventListener('scrollend', updateButtons, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      track.removeEventListener('scroll', handleScroll);
      track.removeEventListener('scrollend', updateButtons);
    };
  }, [itemCount, isLoadingMore, canLoadMore]);

  return { scrollRef, canScrollLeft, canScrollRight, canLoadMore, handleNavClick };
}

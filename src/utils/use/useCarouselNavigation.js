import { useEffect, useEffectEvent, useRef, useState } from 'react';

/** Check whether scrolling to `track.scrollLeft + delta` crosses the prefetch threshold. */
function shouldTriggerLoadMore(track, delta, canLoadMore) {
  // Prefetch solo se il carosello straborda e restano pochi px a destra dopo lo spostamento `delta`.
  if (!canLoadMore || track.scrollWidth <= track.clientWidth + 1) return false;
  const remaining = track.scrollWidth - track.clientWidth - (track.scrollLeft + delta);
  const threshold = Math.max(600, track.clientWidth * 0.75);
  return remaining <= threshold;
}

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
  const triggerLoadMore = useEffectEvent(() => {
    onLoadMore?.();
  });

  const handleNavClick = (direction) => {
    const track = scrollRef.current;
    if (!track) return;
    const delta = track.clientWidth || 400;

    // Freccia sinistra: annulla eventuale scroll in attesa e arretra di una schermata.
    if (direction === 'left') {
      scrollAfterLoadRef.current = false;
      if (track.scrollLeft > 2) {
        track.scrollBy({ left: -delta, behavior: 'smooth' });
      }
      return;
    }

    // Freccia destra: se c'è spazio scorre (con prefetch anticipato); se è in fondo carica 1 pagina.
    const remaining = track.scrollWidth - track.clientWidth - track.scrollLeft;
    if (remaining > 1) {
      track.scrollBy({ left: delta, behavior: 'smooth' });
      if (shouldTriggerLoadMore(track, delta, canLoadMore)) {
        onLoadMore?.();
      }
    } else if (canLoadMore) {
      scrollAfterLoadRef.current = true;
      onLoadMore?.();
    }
  };

  useEffect(() => {
    const track = scrollRef.current;
    if (!track) return undefined;

    // Abilita/disabilita le frecce in base ai margini scrollabili a sinistra e destra.
    const updateButtons = () => {
      setCanScrollLeft(track.scrollLeft > 1);
      setCanScrollRight(track.scrollWidth - track.clientWidth - track.scrollLeft > 1);
    };

    // Scroll manuale/touch: aggiorna frecce e avvia il prefetch vicino al bordo destro.
    const handleScroll = () => {
      updateButtons();
      if (shouldTriggerLoadMore(track, 0, canLoadMore)) {
        triggerLoadMore();
      }
    };

    // Dopo il render delle nuove card, completa lo scroll richiesto a fondo corsa e ricalcola le frecce.
    const frame = requestAnimationFrame(() => {
      if (scrollAfterLoadRef.current && !isLoadingMore) {
        scrollAfterLoadRef.current = false;
        if (track.scrollWidth - track.clientWidth - track.scrollLeft > 1) {
          track.scrollBy({ left: track.clientWidth || 400, behavior: 'smooth' });
        }
      }
      updateButtons();
    });

    // Osserva resize del contenitore e ascolta lo scroll in modo passivo.
    const resizeObserver = new ResizeObserver(updateButtons);
    resizeObserver.observe(track);
    track.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      track.removeEventListener('scroll', handleScroll);
    };
  }, [itemCount, isLoadingMore, canLoadMore]);

  return { scrollRef, canScrollLeft, canScrollRight, canLoadMore, handleNavClick };
}

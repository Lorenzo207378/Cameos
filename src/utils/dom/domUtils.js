import { useLayoutEffect, useEffect, useCallback, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const openDialogs = new Set();
let bodyOverflow = '';

/**
 * Control a native dialog. The browser manages focus trapping; cleanup restores focus.
 * Escape and clicks on the dialog backdrop request closure through onClose.
 * @param {boolean} isOpen
 * @param {() => void} [onClose]
 * @returns {import('react').RefObject<HTMLDialogElement|null>}
 */
export function useModal(isOpen, onClose) {
  const dialogRef = useRef(/** @type {HTMLDialogElement|null} */ (null));
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return undefined;

    const cancel = (event) => {
      event.preventDefault();
      closeRef.current?.();
    };
    const click = (event) => {
      if (event.target === dialog) closeRef.current?.();
    };
    const previousFocus = document.activeElement;
    dialog.showModal();
    if (!openDialogs.size) bodyOverflow = document.body.style.overflow;
    openDialogs.add(dialog);
    document.body.style.overflow = 'hidden';
    dialog.addEventListener('cancel', cancel);
    dialog.addEventListener('click', click);

    return () => {
      dialog.removeEventListener('cancel', cancel);
      dialog.removeEventListener('click', click);
      dialog.close();
      openDialogs.delete(dialog);
      if (!openDialogs.size) document.body.style.overflow = bodyOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [isOpen]);

  return dialogRef;
}


/** Return to the previous app route, or use the fallback after opening a page directly. */
export function useGoBack(fallbackPath) {
  const navigate = useNavigate();
  return useCallback(() => {
    navigate(window.history.state?.idx > 0 ? -1 : fallbackPath);
  }, [navigate, fallbackPath]);
}

/**
 * Centralized hook to reset window scroll position to (0, 0).
 * Handles:
 * 1. Disabling automatic browser scroll restoration on SPAs (prevents clamped offsets on POP).
 * 2. Scrolling to top on trigger change (e.g. route, media ID) once `isReady` is true.
 *
 * @param {any} [trigger] - Dependency whose change triggers a scroll to top.
 * @param {boolean} [isReady=true] - Gate flag; scrolls only when true (e.g. when image/page is ready).
 */
export function useScrollToTop(trigger, isReady = true) {
  useEffect(() => {
    if (typeof window === 'undefined' || !('scrollRestoration' in window.history)) return undefined;
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  useEffect(() => {
    if (isReady && typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [trigger, isReady]);
}

/**
 * Track single-finger horizontal touch swipes and invoke the matching direction callback.
 * @param {Object} options
 * @param {() => void} [options.onSwipeLeft]
 * @param {() => void} [options.onSwipeRight]
 * @param {number} [options.threshold=35]
 * @returns {{
 *   onTouchStart: (event: import('react').TouchEvent) => void,
 *   onTouchMove: (event: import('react').TouchEvent) => void,
 *   onTouchEnd: () => void,
 *   onTouchCancel: () => void
 * }}
 */
export function useHorizontalSwipe({ onSwipeLeft = undefined, onSwipeRight = undefined, threshold = 35 } = {}) {
  const gestureRef = useRef(/** @type {{ startX: number, startY: number, deltaX: number, deltaY: number }|null} */ (null));

  const cancelGesture = () => {
    gestureRef.current = null;
  };

  const onTouchStart = (event) => {
    if (event.touches.length !== 1) {
      cancelGesture();
      return;
    }
    gestureRef.current = {
      startX: event.touches[0].clientX,
      startY: event.touches[0].clientY,
      deltaX: 0,
      deltaY: 0
    };
  };

  const onTouchMove = (event) => {
    if (event.touches.length !== 1) {
      cancelGesture();
      return;
    }
    if (!gestureRef.current) return;
    gestureRef.current.deltaX = event.touches[0].clientX - gestureRef.current.startX;
    gestureRef.current.deltaY = event.touches[0].clientY - gestureRef.current.startY;
  };

  const onTouchEnd = () => {
    const gesture = gestureRef.current;
    cancelGesture();
    if (!gesture) return;
    const { deltaX, deltaY } = gesture;
    if (Math.abs(deltaX) > threshold && Math.abs(deltaX) > Math.abs(deltaY) * 1.1) {
      if (deltaX < 0) onSwipeLeft?.();
      else onSwipeRight?.();
    }
  };

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: cancelGesture };
}

/**
 * Measure the live outer height (border-box height + bottom margin) of a DOM element matching `selector`.
 * Useful for viewport-locked layouts (`calc(100dvh - offset)`) so inner scroll containers fill the exact
 * remaining height below a sticky/fixed navbar without triggering an outer document scrollbar.
 * @param {string} selector
 * @param {boolean} [enabled=true]
 * @returns {number}
 */
export function useElementOuterHeight(selector, enabled = true) {
  const [height, setHeight] = useState(0);

  useIsomorphicLayoutEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined;

    const element = /** @type {HTMLElement|null} */ (document.querySelector(selector));
    const measure = () => {
      if (!element) {
        setHeight((prev) => (prev !== 0 ? 0 : prev));
        return;
      }
      const marginBottom = parseFloat(window.getComputedStyle(element).marginBottom) || 0;
      const nextHeight = Math.ceil(element.getBoundingClientRect().height + marginBottom);
      setHeight((prev) => (prev !== nextHeight ? nextHeight : prev));
    };

    measure();
    if (!element || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selector, enabled]);

  return enabled ? height : 0;
}

/**
 * Standard accessible dropdown menu behavior: open/close state, outside click/touch dismissal,
 * Escape closing with trigger focus restoration, and ArrowUp/ArrowDown/Home/End option navigation.
 */
export function useDropdownMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(/** @type {HTMLDivElement|null} */ (null));
  const triggerRef = useRef(/** @type {HTMLButtonElement|null} */ (null));
  const optionRefs = useRef(/** @type {Array<HTMLButtonElement|null>} */ ([]));
  const listboxId = useId();

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;

    const container = containerRef.current;

    /** @param {MouseEvent|TouchEvent|FocusEvent} event */
    const handleOutsideInteraction = (event) => {
      if (container && event.target instanceof Node && !container.contains(event.target)) {
        setIsOpen(false);
      }
    };

    /** @param {KeyboardEvent} event */
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
        return;
      }

      const items = optionRefs.current.filter(Boolean);
      if (items.length === 0) return;

      const currentIndex = items.findIndex((el) => el === document.activeElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        items[currentIndex >= 0 ? (currentIndex + 1) % items.length : 0]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        items[currentIndex >= 0 ? (currentIndex - 1 + items.length) % items.length : items.length - 1]?.focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        items[items.length - 1]?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutsideInteraction);
    document.addEventListener('touchstart', handleOutsideInteraction);
    document.addEventListener('focusin', handleOutsideInteraction);
    container?.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideInteraction);
      document.removeEventListener('touchstart', handleOutsideInteraction);
      document.removeEventListener('focusin', handleOutsideInteraction);
      container?.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);
  const close = useCallback((restoreFocus = false) => {
    setIsOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  return { isOpen, toggle, close, containerRef, triggerRef, optionRefs, listboxId };
}

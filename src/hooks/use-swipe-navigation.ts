import { useEffect, useRef, type RefObject } from 'react';
import { swipeDirection, type SwipeDirection } from '@/lib/swipe';

const IGNORED_TARGETS = 'button, a, input, select, textarea';
/** Native video controls (seek bar, buttons) sit in this strip at the bottom of the video. */
const VIDEO_CONTROLS_HEIGHT = 72;

function startsOnControl(target: Element | null, y: number) {
  if (!target) return false;
  if (target.closest(IGNORED_TARGETS)) return true;
  const video = target.closest('video');
  return Boolean(video && y > video.getBoundingClientRect().bottom - VIDEO_CONTROLS_HEIGHT);
}

/** Horizontal swipe with one finger, or a mouse drag on desktop; pinch and zoomed panning are left alone. */
export function useSwipeNavigation(
  targetRef: RefObject<HTMLElement | null>,
  { enabled, onSwipe }: { enabled: boolean; onSwipe: (direction: SwipeDirection) => void },
) {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;
    let start: { x: number; y: number; time: number } | null = null;

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (
        event.touches.length !== 1 ||
        !enabledRef.current ||
        startsOnControl(event.target as Element | null, touch.clientY)
      ) {
        start = null;
        return;
      }
      start = { x: touch.clientX, y: touch.clientY, time: performance.now() };
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 1) start = null;
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (!start || event.touches.length > 0 || !enabledRef.current) {
        if (event.touches.length === 0) start = null;
        return;
      }
      const touch = event.changedTouches[0];
      const direction = touch
        ? swipeDirection(touch.clientX - start.x, touch.clientY - start.y, performance.now() - start.time)
        : null;
      start = null;
      if (direction) onSwipeRef.current(direction);
    };

    const onTouchCancel = () => {
      start = null;
    };

    // The same gesture with a mouse, so the showroom also pages on a laptop or desktop.
    let mouseStart: { x: number; y: number } | null = null;
    const onMouseDown = (event: MouseEvent) => {
      mouseStart =
        event.button === 0 && enabledRef.current && !startsOnControl(event.target as Element | null, event.clientY)
          ? { x: event.clientX, y: event.clientY }
          : null;
    };
    const onMouseUp = (event: MouseEvent) => {
      if (!mouseStart || !enabledRef.current) {
        mouseStart = null;
        return;
      }
      // A mouse drag is slower than a finger flick, so only distance and direction count.
      const direction = swipeDirection(event.clientX - mouseStart.x, event.clientY - mouseStart.y, 0);
      mouseStart = null;
      if (direction) onSwipeRef.current(direction);
    };
    // Dragging an image would otherwise start the browser's own image drag.
    const onDragStart = (event: DragEvent) => {
      if (enabledRef.current) event.preventDefault();
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchCancel);
    el.addEventListener('mousedown', onMouseDown);
    el.addEventListener('mouseup', onMouseUp);
    el.addEventListener('dragstart', onDragStart);
    return () => {
      el.removeEventListener('mousedown', onMouseDown);
      el.removeEventListener('mouseup', onMouseUp);
      el.removeEventListener('dragstart', onDragStart);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [targetRef]);
}

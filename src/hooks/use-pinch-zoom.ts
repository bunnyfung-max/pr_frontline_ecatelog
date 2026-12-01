import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const MIN_SCALE = 1;
const MAX_SCALE = 3;

type Point = { x: number; y: number };

function touchDistance(touches: TouchList) {
  const a = touches[0];
  const b = touches[1];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function touchMidpoint(touches: TouchList): Point {
  const a = touches[0];
  const b = touches[1];
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
}

/** Top-left of the visible pages, as drawn (zoom transform included). */
function contentOrigin(scroller: HTMLElement): Point | null {
  const papers = Array.from(scroller.querySelectorAll<HTMLElement>('.paper'));
  const rects = papers.map((paper) => paper.getBoundingClientRect()).filter((rect) => rect.width && rect.height);
  if (!rects.length) return null;
  return { x: Math.min(...rects.map((rect) => rect.left)), y: Math.min(...rects.map((rect) => rect.top)) };
}

/**
 * Two-finger pinch zoom for touch devices (tablet / phone). The point between the
 * fingers stays under them, so moving both fingers also pans the zoomed picture.
 */
export function usePinchZoom(resetKey: number | string) {
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);
  const targetRef = useRef<HTMLDivElement>(null);
  const pinchStart = useRef<{ distance: number; scale: number; anchor: Point | null } | null>(null);

  const applyScale = useCallback((value: number) => {
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
    scaleRef.current = next;
    setScale(next);
  }, []);

  useEffect(() => {
    applyScale(1);
  }, [resetKey, applyScale]);

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const mid = touchMidpoint(event.touches);
      const origin = contentOrigin(el);
      const current = scaleRef.current;
      pinchStart.current = {
        distance: touchDistance(event.touches),
        scale: current,
        // The spot under the fingers, in unzoomed picture coordinates.
        anchor: origin ? { x: (mid.x - origin.x) / current, y: (mid.y - origin.y) / current } : null,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      const start = pinchStart.current;
      if (event.touches.length !== 2 || !start) return;
      event.preventDefault();
      const ratio = touchDistance(event.touches) / start.distance;
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, start.scale * ratio));
      scaleRef.current = next;
      // Render the new size now so the scroll position can be corrected in the same frame.
      flushSync(() => setScale(next));
      if (!start.anchor || next <= MIN_SCALE) return;
      const origin = contentOrigin(el);
      if (!origin) return;
      const mid = touchMidpoint(event.touches);
      el.scrollLeft += origin.x + start.anchor.x * next - mid.x;
      el.scrollTop += origin.y + start.anchor.y * next - mid.y;
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinchStart.current = null;
      if (event.touches.length === 0 && scaleRef.current < 1.05) applyScale(1);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [applyScale]);

  return { scale, setScale: applyScale, targetRef };
}

import { useEffect, type RefObject } from 'react';
import type { Viewport } from './types';
import { zoomAt } from './viewport';

/** Wheel pans the canvas; ctrl/cmd + wheel (and trackpad pinch) zooms around the pointer. */
export function useWheelNavigation(
  ref: RefObject<HTMLElement | null>,
  getViewport: () => Viewport,
  setViewport: (vp: Viewport) => void,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const vp = getViewport();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        // Clamp so a mouse-wheel notch (~100px) zooms ~25%, while trackpad pinch stays smooth.
        const delta = Math.max(-30, Math.min(30, e.deltaY * unit));
        setViewport(zoomAt(vp, Math.exp(-delta * 0.01), e.clientX - r.left, e.clientY - r.top));
      } else {
        setViewport({ ...vp, x: vp.x - e.deltaX * unit, y: vp.y - e.deltaY * unit });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref, getViewport, setViewport]);
}

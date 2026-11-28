import type { Bounds } from './layout';
import type { Viewport } from './types';

export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 3;

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** Zoom by `factor`, keeping the screen point (sx, sy) fixed. */
export function zoomAt(vp: Viewport, factor: number, sx: number, sy: number): Viewport {
  const zoom = clampZoom(vp.zoom * factor);
  const k = zoom / vp.zoom;
  return { zoom, x: sx - (sx - vp.x) * k, y: sy - (sy - vp.y) * k };
}

export function fitBounds(b: Bounds, cw: number, ch: number, pad = Math.min(96, Math.min(cw, ch) * 0.08)): Viewport {
  const bw = Math.max(1, b.maxX - b.minX);
  const bh = Math.max(1, b.maxY - b.minY);
  const zoom = clampZoom(Math.min(1.1, (cw - pad * 2) / bw, (ch - pad * 2) / bh));
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  return { zoom, x: cw / 2 - cx * zoom, y: ch / 2 - cy * zoom };
}

/** Returns a panned viewport if the rect is outside the visible area, else null. */
export function ensureVisible(
  vp: Viewport,
  r: { x: number; y: number; w: number; h: number },
  cw: number,
  ch: number,
): Viewport | null {
  const mx = 48;
  const top = 80;
  const bottom = 80;
  const sx = r.x * vp.zoom + vp.x;
  const sy = r.y * vp.zoom + vp.y;
  const sw = r.w * vp.zoom;
  const sh = r.h * vp.zoom;
  let dx = 0;
  let dy = 0;
  if (sx < mx) dx = mx - sx;
  else if (sx + sw > cw - mx) dx = Math.max(mx - sx, cw - mx - (sx + sw));
  if (sy < top) dy = top - sy;
  else if (sy + sh > ch - bottom) dy = Math.max(top - sy, ch - bottom - (sy + sh));
  if (!dx && !dy) return null;
  return { ...vp, x: vp.x + dx, y: vp.y + dy };
}

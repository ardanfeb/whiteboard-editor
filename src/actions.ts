import { computeLayout } from './layout';
import { useEditor } from './store';
import { fitBounds, zoomAt } from './viewport';

export function canvasSize() {
  const el = document.getElementById('canvas');
  return el ? { w: el.clientWidth, h: el.clientHeight } : { w: window.innerWidth, h: window.innerHeight };
}

export function fitView() {
  const { map, setViewport } = useEditor.getState();
  const { w, h } = canvasSize();
  setViewport(fitBounds(computeLayout(map).bounds, w, h));
}

export function zoomBy(factor: number) {
  const { viewport, setViewport } = useEditor.getState();
  const { w, h } = canvasSize();
  setViewport(zoomAt(viewport, factor, w / 2, h / 2));
}

export function resetZoom() {
  const { viewport } = useEditor.getState();
  zoomBy(1 / viewport.zoom);
}

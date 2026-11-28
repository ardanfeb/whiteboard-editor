import { canvasSize } from '../actions';
import { fitBounds, zoomAt } from '../viewport';
import { diagramBounds } from './geometry';
import { useDiagram } from './store';

export function fitDiagram() {
  const { doc, setViewport } = useDiagram.getState();
  const { w, h } = canvasSize();
  setViewport(fitBounds(diagramBounds(doc), w, h));
}

export function zoomDiagram(factor: number) {
  const { viewport, setViewport } = useDiagram.getState();
  const { w, h } = canvasSize();
  setViewport(zoomAt(viewport, factor, w / 2, h / 2));
}

export const resetDiagramZoom = () => zoomDiagram(1 / useDiagram.getState().viewport.zoom);

import { useEffect } from 'react';
import { fitDiagram, resetDiagramZoom, zoomDiagram } from './actions';
import { useDiagram, type Tool } from './store';

export const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  r: 'rect',
  u: 'rounded',
  o: 'ellipse',
  d: 'diamond',
  s: 'sticky',
  t: 'text',
  l: 'connector',
};

const NUDGE: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function onKeyDown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

  const s = useDiagram.getState();
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key;
  const lower = key.toLowerCase();
  const handled = () => e.preventDefault();
  const sel = s.selection;
  const hasSel = sel.shapes.length + sel.connectors.length > 0;

  if (mod) {
    if (lower === 'z') return handled(), e.shiftKey ? s.redo() : s.undo();
    if (lower === 'y') return handled(), s.redo();
    if (lower === 'a') return handled(), s.selectAll();
    if (lower === 'c') return s.copy();
    if (lower === 'x') return s.cut();
    if (lower === 'v') return handled(), s.paste();
    if (lower === 'd') return handled(), s.duplicate();
    if (key === '=' || key === '+') return handled(), zoomDiagram(1.2);
    if (key === '-') return handled(), zoomDiagram(1 / 1.2);
    if (key === '0') return handled(), resetDiagramZoom();
    return;
  }
  if (e.shiftKey && key === '!') return handled(), fitDiagram();
  if (key === '?') return handled(), s.toggleHelp();
  if (key === 'Escape') {
    if (s.showHelp) return s.toggleHelp(false);
    if (s.tool !== 'select') return s.setTool('select');
    return s.select({ shapes: [], connectors: [] });
  }
  if (key === 'Delete' || key === 'Backspace') return handled(), s.deleteSelection();

  const nudge = NUDGE[key];
  if (nudge && hasSel) {
    handled();
    const step = e.shiftKey ? 20 : 1;
    return s.nudge(nudge[0] * step, nudge[1] * step);
  }
  if (key === ']') return s.reorderSelection('front');
  if (key === '[') return s.reorderSelection('back');

  // A single selected item: Enter/F2 edits, typing replaces its text.
  const single =
    sel.shapes.length === 1 && !sel.connectors.length
      ? ({ type: 'shape', id: sel.shapes[0] } as const)
      : sel.connectors.length === 1 && !sel.shapes.length
        ? ({ type: 'connector', id: sel.connectors[0] } as const)
        : null;
  if (single && (key === 'Enter' || key === 'F2')) return handled(), s.startEdit(single.type, single.id);
  if (single && key.length === 1 && key !== ' ' && !e.altKey) return handled(), s.startEdit(single.type, single.id, key);

  const tool = TOOL_KEYS[lower];
  if (tool && !e.altKey) {
    handled();
    s.setTool(tool);
  }
}

export function useDiagramKeyboard() {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

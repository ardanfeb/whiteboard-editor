import { useEffect } from 'react';
import { fitView, resetZoom, zoomBy } from './actions';
import { computeLayout } from './layout';
import { navigate, type Direction } from './navigation';
import { useEditor } from './store';

const ARROWS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

function onKeyDown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

  const s = useEditor.getState();
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key;
  const handled = () => e.preventDefault();

  // Global shortcuts
  if (mod && key.toLowerCase() === 'z') return handled(), e.shiftKey ? s.redo() : s.undo();
  if (mod && key.toLowerCase() === 'y') return handled(), s.redo();
  if (mod && (key === '=' || key === '+')) return handled(), zoomBy(1.2);
  if (mod && key === '-') return handled(), zoomBy(1 / 1.2);
  if (mod && key === '0') return handled(), resetZoom();
  if (e.shiftKey && key === '!') return handled(), fitView();
  if (key === '?') return handled(), s.toggleHelp();
  if (key === 'Escape') {
    if (s.showHelp) s.toggleHelp(false);
    else s.select(null);
    return;
  }
  if (mod || (e.altKey && !ARROWS[key])) return;

  const id = s.selectedId && s.map.nodes[s.selectedId] ? s.selectedId : null;
  if (!id) {
    if (ARROWS[key] || key === 'Enter' || key === 'Tab') {
      handled();
      s.select(s.map.rootId);
    }
    return;
  }

  switch (key) {
    case 'Tab':
      handled();
      return e.shiftKey ? s.addSibling(id) : s.addChild(id);
    case 'Enter':
      handled();
      return s.addSibling(id, e.shiftKey);
    case 'Delete':
    case 'Backspace':
      handled();
      return s.deleteNode(id);
    case 'F2':
      handled();
      return s.startEdit(id);
    case ' ':
      handled();
      return s.toggleCollapse(id);
  }

  const dir = ARROWS[key];
  if (dir) {
    handled();
    if (e.altKey) {
      if (dir === 'up' || dir === 'down') s.reorder(id, dir === 'up' ? -1 : 1);
      return;
    }
    const next = navigate(s.map, computeLayout(s.map), id, dir);
    if (next) s.select(next);
    return;
  }

  // Any printable character starts editing, replacing the text.
  if (key.length === 1 && !e.altKey) {
    handled();
    s.startEdit(id, key);
  }
}

export function useKeyboard() {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { computeLayout, edgePath } from '../layout';
import { collectSubtree, useEditor } from '../store';
import type { NodeId, Side, Viewport } from '../types';
import { useWheelNavigation } from '../useWheel';
import { ensureVisible, fitBounds } from '../viewport';
import { NodeView } from './NodeView';

type Gesture =
  | { kind: 'pan'; startX: number; startY: number; vpX: number; vpY: number; moved: boolean; onBackground: boolean }
  | { kind: 'node'; id: NodeId; startX: number; startY: number; moved: boolean; forbidden: Set<NodeId> };

interface DragPreview {
  id: NodeId;
  wx: number;
  wy: number;
  targetId: NodeId | null;
  side?: Side;
}

const GRID = 22;
const getViewport = () => useEditor.getState().viewport;
const setViewport = (vp: Viewport) => useEditor.getState().setViewport(vp);

export function Canvas() {
  const map = useEditor((s) => s.map);
  const editing = useEditor((s) => s.editing);
  const selectedId = useEditor((s) => s.selectedId);
  const viewport = useEditor((s) => s.viewport);

  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const dragRef = useRef<DragPreview | null>(null);
  const [drag, setDragState] = useState<DragPreview | null>(null);
  const [panning, setPanning] = useState(false);
  const setDrag = (d: DragPreview | null) => {
    dragRef.current = d;
    setDragState(d);
  };

  const editId = editing?.id;
  const editText = editing?.text;
  const layout = useMemo(
    () => computeLayout(map, editId !== undefined && editText !== undefined ? { id: editId, text: editText } : undefined),
    [map, editId, editText],
  );

  // Fit the map to the screen on first mount.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { bounds } = computeLayout(useEditor.getState().map);
    const vp = fitBounds(bounds, el.clientWidth, el.clientHeight);
    // On small screens a full fit gets unreadable: center the root at a legible zoom instead.
    const MIN_INITIAL = 0.6;
    useEditor
      .getState()
      .setViewport(vp.zoom >= MIN_INITIAL ? vp : { zoom: MIN_INITIAL, x: el.clientWidth / 2, y: el.clientHeight / 2 });
  }, []);

  // Keep the selected node on screen (after navigation, adding nodes, typing).
  useEffect(() => {
    const el = ref.current;
    const n = selectedId ? layout.nodes.get(selectedId) : undefined;
    if (!el || !n) return;
    const s = useEditor.getState();
    const next = ensureVisible(s.viewport, n, el.clientWidth, el.clientHeight);
    if (next) s.setViewport(next);
  }, [selectedId, layout]);

  useWheelNavigation(ref, getViewport, setViewport);

  const toWorld = (clientX: number, clientY: number) => {
    const r = ref.current!.getBoundingClientRect();
    const vp = useEditor.getState().viewport;
    return { x: (clientX - r.left - vp.x) / vp.zoom, y: (clientY - r.top - vp.y) / vp.zoom };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('textarea, button')) return;
    const s = useEditor.getState();
    const nodeEl = e.button === 0 ? target.closest<HTMLElement>('[data-node-id]') : null;
    const id = nodeEl?.dataset.nodeId;

    if (id) s.select(id);
    if (id && id !== s.map.rootId) {
      gesture.current = {
        kind: 'node',
        id,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        forbidden: new Set(collectSubtree(s.map, id)),
      };
    } else {
      gesture.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        vpX: s.viewport.x,
        vpY: s.viewport.y,
        moved: false,
        onBackground: !id,
      };
    }
    ref.current!.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    g.moved = true;

    if (g.kind === 'pan') {
      if (!panning) setPanning(true);
      const s = useEditor.getState();
      s.setViewport({ ...s.viewport, x: g.vpX + dx, y: g.vpY + dy });
      return;
    }

    const w = toWorld(e.clientX, e.clientY);
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-node-id]');
    const hitId = hit?.dataset.nodeId;
    const targetId = hitId && !g.forbidden.has(hitId) ? hitId : null;
    const side = targetId === map.rootId ? (w.x < 0 ? 'left' : 'right') : undefined;
    setDrag({ id: g.id, wx: w.x, wy: w.y, targetId, side });
  };

  const endGesture = (cancelled: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    setPanning(false);
    if (!g) return;
    const s = useEditor.getState();
    if (g.kind === 'pan' && !g.moved && g.onBackground && !cancelled) s.select(null);
    const d = dragRef.current;
    if (g.kind === 'node' && d?.targetId && !cancelled) s.moveNode(g.id, d.targetId, d.side);
    setDrag(null);
  };

  // Edges, plus a dashed preview edge while dragging onto a new parent.
  const edges: React.ReactNode[] = [];
  for (const id of layout.order) {
    const n = layout.nodes.get(id)!;
    if (!n.parentId) continue;
    const p = layout.nodes.get(n.parentId)!;
    edges.push(
      <path
        key={id}
        d={edgePath(p, n)}
        stroke={n.color}
        strokeWidth={n.depth === 1 ? 3 : 2}
        className={drag?.id === id ? 'edge dim' : 'edge'}
      />,
    );
  }
  const dropTarget = drag?.targetId ? layout.nodes.get(drag.targetId) : undefined;
  if (drag && dropTarget) {
    const side = drag.side ?? (dropTarget.side === 'left' ? 'left' : 'right');
    edges.push(
      <path
        key="__preview"
        className="edge preview"
        d={edgePath(dropTarget, { x: drag.wx, y: drag.wy, w: 0, h: 0, depth: dropTarget.depth + 1, side })}
      />,
    );
  }

  const zoom = viewport.zoom;
  return (
    <div
      id="canvas"
      ref={ref}
      className={`canvas${panning ? ' panning' : ''}${drag ? ' dragging-node' : ''}`}
      style={{
        backgroundSize: `${GRID * zoom}px ${GRID * zoom}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => endGesture(false)}
      onPointerCancel={() => endGesture(true)}
      onScroll={(e) => {
        // Focusing inputs can scroll an overflow:hidden box; undo that.
        e.currentTarget.scrollTop = 0;
        e.currentTarget.scrollLeft = 0;
      }}
    >
      <div className="world" style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${zoom})` }}>
        <svg className="edges" width="1" height="1" aria-hidden>
          {edges}
        </svg>
        {layout.order.map((id) => (
          <NodeView
            key={id}
            n={layout.nodes.get(id)!}
            selected={id === selectedId}
            editing={editing?.id === id ? editing : null}
            dropTarget={drag?.targetId === id}
            dragging={drag?.id === id}
          />
        ))}
        {drag && (
          <div className="drag-ghost" style={{ left: drag.wx + 10, top: drag.wy + 10 }}>
            {map.nodes[drag.id]?.text || 'Tanpa teks'}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { textWidth } from '../measure';
import type { Viewport } from '../types';
import { useWheelNavigation } from '../useWheel';
import { fitBounds } from '../viewport';
import {
  DEFAULT_SIZE,
  GRID,
  HANDLES,
  LABEL_FONT,
  SIDES,
  TEXT_STYLE,
  anchorPoint,
  connectorGeometry,
  diagramBounds,
  geometryFor,
  handlePoint,
  intersects,
  normRect,
  outlinePath,
  resizeRect,
  resolveEnds,
  shapeLines,
  snap,
  textBox,
  type Handle,
} from './geometry';
import { isShapeTool, useDiagram, type DiagramEditing } from './store';
import { isAttached, type End, type Point, type Rect, type Selection, type Shape, type ShapeKind, type Side4 } from './types';

type Gesture =
  | { kind: 'pan'; sx: number; sy: number; vpX: number; vpY: number }
  | { kind: 'marquee'; start: Point; additive: boolean; base: Selection; moved: boolean }
  | {
      kind: 'move';
      start: Point;
      ids: string[];
      orig: Record<string, Point>;
      conns: Record<string, { from?: Point; to?: Point }>;
      moved: boolean;
      clickedId: string;
      collapseToClicked: boolean;
    }
  | { kind: 'resize'; id: string; handle: Handle; orig: Rect }
  | { kind: 'connect'; id: string; side: Side4; sx: number; sy: number; moved: boolean }
  | { kind: 'endpoint'; id: string; which: 'from' | 'to' }
  | { kind: 'create'; shape: ShapeKind; start: Point }
  | { kind: 'draw'; from: End; sx: number; sy: number };

interface Preview {
  marquee?: Rect;
  create?: Rect & { kind: ShapeKind };
  link?: { from: End; to: End };
  target?: string | null;
}

const getViewport = () => useDiagram.getState().viewport;
const setViewport = (vp: Viewport) => useDiagram.getState().setViewport(vp);
const st = useDiagram.getState;

const NORMALS: Record<Side4, Point> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };
const inRect = (p: Point, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** Topmost shape under the pointer (ignores overlays and the excluded shape). */
function shapeIdAt(clientX: number, clientY: number, exclude?: string): string | null {
  for (const el of document.elementsFromPoint(clientX, clientY)) {
    const id = el.closest('[data-shape-id]')?.getAttribute('data-shape-id');
    if (id && id !== exclude) return id;
  }
  return null;
}

export function DiagramCanvas() {
  const doc = useDiagram((s) => s.doc);
  const selection = useDiagram((s) => s.selection);
  const editing = useDiagram((s) => s.editing);
  const tool = useDiagram((s) => s.tool);
  const viewport = useDiagram((s) => s.viewport);

  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const spaceRef = useRef(false);
  const [space, setSpace] = useState(false);
  const [panning, setPanning] = useState(false);
  const [busy, setBusy] = useState(false); // a drag gesture is in progress
  const [hover, setHover] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview>({});

  useWheelNavigation(ref, getViewport, setViewport);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vp = fitBounds(diagramBounds(st().doc), el.clientWidth, el.clientHeight);
    const MIN_INITIAL = 0.6;
    setViewport(vp.zoom >= MIN_INITIAL ? vp : { ...vp, zoom: MIN_INITIAL, x: el.clientWidth / 2 - ((el.clientWidth / 2 - vp.x) / vp.zoom) * MIN_INITIAL, y: el.clientHeight / 2 - ((el.clientHeight / 2 - vp.y) / vp.zoom) * MIN_INITIAL });
  }, []);

  // Hold space to pan.
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]');
    const down = (e: KeyboardEvent) => {
      if (e.key !== ' ' || isTyping(e.target)) return;
      e.preventDefault();
      spaceRef.current = true;
      setSpace(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== ' ') return;
      spaceRef.current = false;
      setSpace(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const geoms = useMemo(() => {
    const out = new Map<string, NonNullable<ReturnType<typeof geometryFor>>>();
    for (const c of Object.values(doc.connectors)) {
      const g = geometryFor(c, doc.shapes);
      if (g) out.set(c.id, g);
    }
    return out;
  }, [doc.connectors, doc.shapes]);

  const toWorld = (clientX: number, clientY: number): Point => {
    const r = ref.current!.getBoundingClientRect();
    const vp = getViewport();
    return { x: (clientX - r.left - vp.x) / vp.zoom, y: (clientY - r.top - vp.y) / vp.zoom };
  };

  // ---------- Pointer handling ----------

  const onPointerDown = (e: RPointerEvent) => {
    const el = e.target as Element;
    if (el.closest('textarea, button')) return;
    const s = st();
    const w = toWorld(e.clientX, e.clientY);

    if (e.button === 1 || (e.button === 0 && (spaceRef.current || s.tool === 'hand'))) {
      gesture.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, vpX: s.viewport.x, vpY: s.viewport.y };
      setPanning(true);
      ref.current!.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    ref.current!.setPointerCapture(e.pointerId);
    s.commitEdit();

    const handle = el.closest('[data-handle]')?.getAttribute('data-handle');
    const shapeId = el.closest('[data-shape-id]')?.getAttribute('data-shape-id') ?? null;
    const connId = el.closest('[data-conn-id]')?.getAttribute('data-conn-id') ?? null;

    if (isShapeTool(s.tool)) {
      const p = { x: snap(w.x), y: snap(w.y) };
      gesture.current = { kind: 'create', shape: s.tool, start: p };
      return;
    }
    if (s.tool === 'connector') {
      const from: End = shapeId ? { shapeId, side: 'auto' } : { x: snap(w.x), y: snap(w.y) };
      gesture.current = { kind: 'draw', from, sx: e.clientX, sy: e.clientY };
      setBusy(true);
      return;
    }

    if (handle) {
      const [type, id, arg] = handle.split(':');
      if (type === 'resize') {
        const sh = s.doc.shapes[id];
        s.beginGesture();
        gesture.current = { kind: 'resize', id, handle: arg as Handle, orig: { x: sh.x, y: sh.y, w: sh.w, h: sh.h } };
      } else if (type === 'connect') {
        gesture.current = { kind: 'connect', id, side: arg as Side4, sx: e.clientX, sy: e.clientY, moved: false };
      } else if (type === 'endpoint') {
        s.beginGesture();
        gesture.current = { kind: 'endpoint', id, which: arg as 'from' | 'to' };
      }
      setBusy(true);
      return;
    }

    if (shapeId) {
      const already = s.selection.shapes.includes(shapeId);
      let sel = s.selection;
      if (e.shiftKey) {
        sel = already
          ? { ...sel, shapes: sel.shapes.filter((x) => x !== shapeId) }
          : { ...sel, shapes: [...sel.shapes, shapeId] };
      } else if (!already) {
        sel = { shapes: [shapeId], connectors: [] };
      }
      s.select(sel);
      if (!sel.shapes.includes(shapeId)) return;

      const conns: Record<string, { from?: Point; to?: Point }> = {};
      for (const cid of sel.connectors) {
        const c = s.doc.connectors[cid];
        if (!c) continue;
        conns[cid] = {
          from: isAttached(c.from) ? undefined : { ...c.from },
          to: isAttached(c.to) ? undefined : { ...c.to },
        };
      }
      s.beginGesture();
      gesture.current = {
        kind: 'move',
        start: w,
        ids: sel.shapes,
        orig: Object.fromEntries(sel.shapes.map((id) => [id, { x: s.doc.shapes[id].x, y: s.doc.shapes[id].y }])),
        conns,
        moved: false,
        clickedId: shapeId,
        collapseToClicked: already && !e.shiftKey && sel.shapes.length + sel.connectors.length > 1,
      };
      return;
    }

    if (connId) {
      const already = s.selection.connectors.includes(connId);
      if (e.shiftKey) {
        s.select({
          ...s.selection,
          connectors: already ? s.selection.connectors.filter((x) => x !== connId) : [...s.selection.connectors, connId],
        });
      } else if (!already) {
        s.select({ shapes: [], connectors: [connId] });
      }
      return;
    }

    gesture.current = { kind: 'marquee', start: w, additive: e.shiftKey, base: s.selection, moved: false };
  };

  const onPointerMove = (e: RPointerEvent) => {
    const g = gesture.current;
    const w = toWorld(e.clientX, e.clientY);
    const s = st();

    if (!g) {
      // Hover tracking; keep the hovered shape while the pointer is near it so its handles stay reachable.
      const hit = shapeIdAt(e.clientX, e.clientY);
      if (hit) {
        if (hit !== hover) setHover(hit);
      } else if (hover) {
        const sh = s.doc.shapes[hover];
        const m = 34 / s.viewport.zoom;
        if (!sh || !inRect(w, { x: sh.x - m, y: sh.y - m, w: sh.w + m * 2, h: sh.h + m * 2 })) setHover(null);
      }
      return;
    }

    switch (g.kind) {
      case 'pan':
        setViewport({ ...s.viewport, x: g.vpX + e.clientX - g.sx, y: g.vpY + e.clientY - g.sy });
        return;

      case 'create': {
        const r = normRect(g.start, { x: snap(w.x), y: snap(w.y) });
        setPreview({ create: { ...r, kind: g.shape } });
        return;
      }

      case 'draw': {
        const over = shapeIdAt(e.clientX, e.clientY, isAttached(g.from) ? g.from.shapeId : undefined);
        setPreview({ link: { from: g.from, to: over ? { shapeId: over, side: 'auto' } : w }, target: over });
        return;
      }

      case 'connect': {
        if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) return;
        g.moved = true;
        const over = shapeIdAt(e.clientX, e.clientY, g.id);
        setPreview({ link: { from: { shapeId: g.id, side: g.side }, to: over ? { shapeId: over, side: 'auto' } : w }, target: over });
        return;
      }

      case 'move': {
        const dx = w.x - g.start.x;
        const dy = w.y - g.start.y;
        if (!g.moved && Math.hypot(dx, dy) * s.viewport.zoom < 3) return;
        if (!g.moved) {
          g.moved = true;
          setBusy(true);
        }
        const first = g.orig[g.ids[0]];
        const ddx = e.altKey ? dx : snap(first.x + dx) - first.x;
        const ddy = e.altKey ? dy : snap(first.y + dy) - first.y;
        s.updateLive((d) => {
          for (const id of g.ids) {
            const o = g.orig[id];
            d.shapes[id] = { ...d.shapes[id], x: o.x + ddx, y: o.y + ddy };
          }
          for (const [cid, o] of Object.entries(g.conns)) {
            const c = { ...d.connectors[cid] };
            if (o.from) c.from = { x: o.from.x + ddx, y: o.from.y + ddy };
            if (o.to) c.to = { x: o.to.x + ddx, y: o.to.y + ddy };
            d.connectors[cid] = c;
          }
        });
        return;
      }

      case 'resize': {
        const r = resizeRect(g.orig, g.handle, w, e.shiftKey, !e.altKey);
        s.updateLive((d) => {
          d.shapes[g.id] = { ...d.shapes[g.id], ...r };
        });
        return;
      }

      case 'endpoint': {
        const c = s.doc.connectors[g.id];
        const other = g.which === 'from' ? c.to : c.from;
        const over = shapeIdAt(e.clientX, e.clientY, isAttached(other) ? other.shapeId : undefined);
        const end: End = over ? { shapeId: over, side: 'auto' } : { x: w.x, y: w.y };
        s.updateLive((d) => {
          d.connectors[g.id] = { ...d.connectors[g.id], [g.which]: end };
        });
        setPreview({ target: over });
        return;
      }

      case 'marquee': {
        if (!g.moved && Math.hypot(w.x - g.start.x, w.y - g.start.y) * s.viewport.zoom < 3) return;
        g.moved = true;
        const r = normRect(g.start, w);
        setPreview({ marquee: r });
        const shapes = s.doc.order.filter((id) => intersects(s.doc.shapes[id], r));
        const conns = [...geoms.entries()].filter(([, gm]) => gm.points.every((p) => inRect(p, r))).map(([id]) => id);
        s.select(
          g.additive
            ? { shapes: [...new Set([...g.base.shapes, ...shapes])], connectors: [...new Set([...g.base.connectors, ...conns])] }
            : { shapes, connectors: conns },
        );
        return;
      }
    }
  };

  const endGesture = (e: RPointerEvent, cancelled: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    setPanning(false);
    setBusy(false);
    setPreview({});
    if (!g) return;
    const s = st();
    const w = toWorld(e.clientX, e.clientY);

    switch (g.kind) {
      case 'create': {
        if (cancelled) return;
        const r = normRect(g.start, { x: snap(w.x), y: snap(w.y) });
        const size = DEFAULT_SIZE[g.shape];
        const rect = r.w < 20 && r.h < 20 ? { x: g.start.x - size.w / 2, y: g.start.y - size.h / 2, ...size } : r;
        s.addShape(g.shape, rect, { edit: true });
        s.setTool('select');
        return;
      }
      case 'draw': {
        if (cancelled || Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 8) return;
        const over = shapeIdAt(e.clientX, e.clientY, isAttached(g.from) ? g.from.shapeId : undefined);
        s.addConnector(g.from, over ? { shapeId: over, side: 'auto' } : { x: snap(w.x), y: snap(w.y) });
        s.setTool('select');
        return;
      }
      case 'connect': {
        if (cancelled) return;
        if (!g.moved) return s.quickAdd(g.id, g.side);
        const over = shapeIdAt(e.clientX, e.clientY, g.id);
        return s.connectTo(g.id, g.side, over ?? w);
      }
      case 'move':
        s.endGesture();
        if (!g.moved && g.collapseToClicked) s.select({ shapes: [g.clickedId], connectors: [] });
        return;
      case 'resize':
      case 'endpoint':
        s.endGesture();
        return;
      case 'marquee':
        if (!g.moved && !g.additive) s.select({ shapes: [], connectors: [] });
        return;
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const s = st();
    if (s.tool !== 'select') return;
    // Pointer capture retargets click events to the canvas, so hit-test by position instead.
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el.closest('textarea, button, [data-handle]')) return;
    const shapeId = el.closest('[data-shape-id]')?.getAttribute('data-shape-id');
    const connId = el.closest('[data-conn-id]')?.getAttribute('data-conn-id');
    if (shapeId) return s.startEdit('shape', shapeId);
    if (connId) return s.startEdit('connector', connId);
    const w = toWorld(e.clientX, e.clientY);
    const { w: sw, h: sh } = DEFAULT_SIZE.rounded;
    s.addShape('rounded', { x: w.x - sw / 2, y: w.y - sh / 2, w: sw, h: sh }, { edit: true });
  };

  // ---------- Render ----------

  const z = viewport.zoom;
  const px = (n: number) => n / z; // screen pixels → world units
  const singleShape = selection.shapes.length === 1 && selection.connectors.length === 0 ? doc.shapes[selection.shapes[0]] : undefined;
  const idle = tool === 'select' && !busy && !space;
  const connectShape = idle ? (hover && doc.shapes[hover]) || singleShape : undefined;
  const showConnect = connectShape && !(editing?.type === 'shape' && editing.id === connectShape.id);

  const linkPreview = preview.link ? resolveEnds(preview.link.from, preview.link.to, doc.shapes) : null;
  const linkGeom = linkPreview ? connectorGeometry(linkPreview, 'elbow', false, true) : null;
  const target = preview.target ? doc.shapes[preview.target] : undefined;

  const cls = ['canvas', 'diagram-canvas', `tool-${tool}`, space && 'space', panning && 'panning'].filter(Boolean).join(' ');

  return (
    <div
      id="canvas"
      ref={ref}
      className={cls}
      style={{ backgroundSize: `${GRID * z}px ${GRID * z}px`, backgroundPosition: `${viewport.x}px ${viewport.y}px` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endGesture(e, false)}
      onPointerCancel={(e) => endGesture(e, true)}
      onPointerLeave={() => !gesture.current && setHover(null)}
      onDoubleClick={onDoubleClick}
      onScroll={(e) => {
        e.currentTarget.scrollTop = 0;
        e.currentTarget.scrollLeft = 0;
      }}
    >
      <div className="world" style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${z})` }}>
        {/* Shapes and connectors */}
        <svg className="layer" width="1" height="1" aria-hidden>
          {doc.order.map((id) => {
            const s = doc.shapes[id];
            return (
              <path
                key={id}
                d={outlinePath(s)}
                data-shape-id={id}
                className={`shape kind-${s.kind}${hover === id ? ' hovered' : ''}`}
                style={{ '--c': s.color } as CSSProperties}
              />
            );
          })}
          {Object.values(doc.connectors).map((c) => {
            const g = geoms.get(c.id);
            if (!g) return null;
            return (
              <g key={c.id} data-conn-id={c.id} className="conn">
                <path d={g.d} className="conn-hit" />
                <path d={g.d} className="conn-line" stroke={c.color} />
                {g.arrows.map((a, i) => (
                  <path key={i} d={a} fill={c.color} />
                ))}
              </g>
            );
          })}
        </svg>

        {/* Text (HTML so it wraps and edits naturally) */}
        {doc.order.map((id) => {
          const s = doc.shapes[id];
          const ed = editing?.type === 'shape' && editing.id === id ? editing : null;
          return <ShapeText key={id} s={s} editing={ed} />;
        })}
        {Object.values(doc.connectors).map((c) => {
          const g = geoms.get(c.id);
          const ed = editing?.type === 'connector' && editing.id === c.id ? editing : null;
          if (!g || (!c.label && !ed)) return null;
          return (
            <div
              key={c.id}
              className={`conn-label${selection.connectors.includes(c.id) ? ' selected' : ''}`}
              data-conn-id={c.id}
              style={{ left: g.labelAt.x, top: g.labelAt.y }}
            >
              {ed ? <TextEditor editing={ed} className="label-editor" style={{ width: textWidth(ed.text || ' ', LABEL_FONT) + 16 }} /> : c.label}
            </div>
          );
        })}

        {/* Overlay: selection, handles, previews */}
        <svg className="layer handles-layer" width="1" height="1" aria-hidden>
          {selection.connectors.map((id) => {
            const g = geoms.get(id);
            if (!g) return null;
            const a = g.points[0];
            const b = g.points[g.points.length - 1];
            return (
              <g key={id}>
                <path d={g.d} className="sel-conn" strokeWidth={px(6)} />
                {!busy &&
                  ([['from', a], ['to', b]] as const).map(([which, p]) => (
                    <circle
                      key={which}
                      cx={p.x}
                      cy={p.y}
                      r={px(6)}
                      strokeWidth={px(2)}
                      className="handle endpoint"
                      data-handle={`endpoint:${id}:${which}`}
                    />
                  ))}
              </g>
            );
          })}

          {selection.shapes.map((id) => {
            const s = doc.shapes[id];
            if (!s) return null;
            const m = px(4);
            return <rect key={id} x={s.x - m} y={s.y - m} width={s.w + m * 2} height={s.h + m * 2} rx={px(4)} className="sel-box" strokeWidth={px(1.5)} />;
          })}

          {singleShape && idle && !editing &&
            HANDLES.map((h) => {
              const p = handlePoint(singleShape, h);
              const hs = px(9);
              return (
                <rect
                  key={h}
                  x={p.x - hs / 2}
                  y={p.y - hs / 2}
                  width={hs}
                  height={hs}
                  rx={px(2)}
                  strokeWidth={px(1.5)}
                  className="handle"
                  style={{ cursor: `${h}-resize` }}
                  data-handle={`resize:${singleShape.id}:${h}`}
                />
              );
            })}

          {showConnect &&
            SIDES.map((side) => {
              const a = anchorPoint(connectShape, side);
              const off = px(selection.shapes.includes(connectShape.id) ? 22 : 18);
              const c = { x: a.x + NORMALS[side].x * off, y: a.y + NORMALS[side].y * off };
              return (
                <g key={side} className="connect-handle" data-handle={`connect:${connectShape.id}:${side}`}>
                  <circle cx={c.x} cy={c.y} r={px(11)} className="connect-hit" />
                  <circle cx={c.x} cy={c.y} r={px(6)} strokeWidth={px(1.5)} className="connect-dot" />
                </g>
              );
            })}

          {target && <path d={outlinePath(target)} className="target-box" strokeWidth={px(3)} />}
          {linkGeom && (
            <g className="link-preview">
              <path d={linkGeom.d} strokeWidth={px(2)} strokeDasharray={`${px(6)} ${px(5)}`} />
              {linkGeom.arrows.map((a, i) => (
                <path key={i} d={a} className="arrow" />
              ))}
            </g>
          )}
          {preview.create && preview.create.w > 0 && (
            <path d={outlinePath(preview.create)} className="create-preview" strokeWidth={px(1.5)} strokeDasharray={`${px(5)} ${px(4)}`} />
          )}
          {preview.marquee && (
            <rect
              x={preview.marquee.x}
              y={preview.marquee.y}
              width={preview.marquee.w}
              height={preview.marquee.h}
              className="marquee"
              strokeWidth={px(1)}
            />
          )}
        </svg>
      </div>
    </div>
  );
}

function ShapeText({ s, editing }: { s: Shape; editing: DiagramEditing | null }) {
  const box = textBox(s);
  const lines = shapeLines(s, editing ? editing.text : s.text);
  const empty = !editing && !s.text;
  return (
    <div className={`shape-text kind-${s.kind}`} style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
      {editing ? (
        <TextEditor editing={editing} className="shape-editor" style={{ height: lines.length * TEXT_STYLE.lineHeight }} />
      ) : empty && s.kind === 'text' ? (
        <div className="placeholder">Teks</div>
      ) : (
        lines.map((l, i) => (
          <div key={i} className="line">
            {l || ' '}
          </div>
        ))
      )}
    </div>
  );
}

function TextEditor({ editing, className, style }: { editing: DiagramEditing; className: string; style?: CSSProperties }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { id, caret } = editing;
  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus({ preventScroll: true });
    if (caret === 'select') t.select();
    else t.setSelectionRange(t.value.length, t.value.length);
  }, [id, caret]);

  return (
    <textarea
      ref={ref}
      className={className}
      style={style}
      value={editing.text}
      rows={1}
      spellCheck={false}
      onChange={(e) => st().updateEdit(e.target.value)}
      onBlur={() => {
        if (st().editing?.id === id) st().commitEdit();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault();
          st().commitEdit();
        }
      }}
    />
  );
}

import { create } from 'zustand';
import { nanoid } from 'nanoid';
import type { Viewport } from '../types';
import {
  DEFAULT_LINE_COLOR,
  DEFAULT_SHAPE_COLOR,
  DEFAULT_SIZE,
  DEFAULT_STICKY_COLOR,
  OPPOSITE,
  fittedHeight,
  intersects,
  snap,
} from './geometry';
import {
  isAttached,
  type Connector,
  type Diagram,
  type End,
  type LineStyle,
  type Point,
  type Rect,
  type Selection,
  type Shape,
  type ShapeKind,
  type Side4,
} from './types';

const STORAGE_KEY = 'benak:diagram:v1';
const HISTORY_LIMIT = 200;

export type Tool = 'select' | 'hand' | 'connector' | ShapeKind;
export const isShapeTool = (t: Tool): t is ShapeKind => t !== 'select' && t !== 'hand' && t !== 'connector';

export interface DiagramEditing {
  type: 'shape' | 'connector';
  id: string;
  text: string;
  original: string;
  caret: 'select' | 'end';
}

const EMPTY: Selection = { shapes: [], connectors: [] };

export interface DiagramState {
  doc: Diagram;
  selection: Selection;
  editing: DiagramEditing | null;
  tool: Tool;
  past: Diagram[];
  future: Diagram[];
  viewport: Viewport;
  showHelp: boolean;
  /** Snapshot taken when a drag gesture starts; committed to history when it ends. */
  gestureBase: Diagram | null;

  setTool: (t: Tool) => void;
  select: (sel: Selection) => void;
  selectAll: () => void;

  beginGesture: () => void;
  updateLive: (fn: (draft: Diagram) => void) => void;
  endGesture: () => void;

  addShape: (kind: ShapeKind, rect: Rect, opts?: { edit?: boolean; color?: string; text?: string }) => string;
  addConnector: (from: End, to: End) => string;
  quickAdd: (fromId: string, side: Side4) => void;
  connectTo: (fromId: string, side: Side4, target: string | Point) => void;
  updateShapes: (ids: string[], patch: Partial<Pick<Shape, 'kind' | 'color'>>) => void;
  updateConnectors: (ids: string[], patch: Partial<Pick<Connector, 'style' | 'arrowStart' | 'arrowEnd' | 'color'>>) => void;
  deleteSelection: () => void;
  nudge: (dx: number, dy: number) => void;
  reorderSelection: (where: 'front' | 'back') => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  duplicate: () => void;

  startEdit: (type: DiagramEditing['type'], id: string, initial?: string) => void;
  updateEdit: (text: string) => void;
  commitEdit: () => void;

  setTitle: (title: string) => void;
  undo: () => void;
  redo: () => void;
  newDoc: () => void;
  loadDoc: (doc: Diagram) => void;
  setViewport: (vp: Viewport) => void;
  toggleHelp: (open?: boolean) => void;
}

const newId = () => nanoid(10);
const clone = (d: Diagram): Diagram => structuredClone(d);
const shallowDraft = (d: Diagram): Diagram => ({ ...d, shapes: { ...d.shapes }, connectors: { ...d.connectors }, order: [...d.order] });

export const blankDiagram = (): Diagram => ({ version: 1, kind: 'diagram', title: 'Tanpa judul', shapes: {}, connectors: {}, order: [] });

function sampleDiagram(): Diagram {
  const d = blankDiagram();
  d.title = 'Alur Pendaftaran';
  const shape = (kind: ShapeKind, x: number, y: number, text: string, w = DEFAULT_SIZE[kind].w, h = DEFAULT_SIZE[kind].h, color?: string) => {
    const id = newId();
    d.shapes[id] = { id, kind, x, y, w, h, text, color: color ?? (kind === 'sticky' ? DEFAULT_STICKY_COLOR : DEFAULT_SHAPE_COLOR) };
    d.order.push(id);
    return id;
  };
  const link = (from: string, fs: Side4, to: string, ts: Side4, label = '') => {
    const id = newId();
    d.connectors[id] = {
      id,
      from: { shapeId: from, side: fs },
      to: { shapeId: to, side: ts },
      label,
      style: 'elbow',
      arrowStart: false,
      arrowEnd: true,
      color: DEFAULT_LINE_COLOR,
    };
  };
  const start = shape('ellipse', 0, 0, 'Mulai', 160, 60, '#10b981');
  const form = shape('rounded', 0, 120, 'Isi formulir pendaftaran', 160, 70, '#3b82f6');
  const valid = shape('diamond', 0, 250, 'Data valid?', 160, 110, '#f97316');
  const save = shape('rect', 0, 420, 'Simpan ke database', 160, 70, '#3b82f6');
  const end = shape('ellipse', 0, 550, 'Selesai', 160, 60, '#10b981');
  const err = shape('rect', 280, 270, 'Tampilkan pesan error', 180, 70, '#ef4444');
  shape('sticky', -280, 250, 'Catatan: cek format email dan nomor HP', 180, 130);
  link(start, 'bottom', form, 'top');
  link(form, 'bottom', valid, 'top');
  link(valid, 'bottom', save, 'top', 'Ya');
  link(save, 'bottom', end, 'top');
  link(valid, 'right', err, 'left', 'Tidak');
  link(err, 'top', form, 'right');
  return d;
}

/** Validates and normalizes untrusted input (imports, localStorage). */
export function sanitizeDiagram(raw: unknown): Diagram | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Diagram>;
  if (r.kind !== 'diagram' || !r.shapes || typeof r.shapes !== 'object') return null;
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const kinds: ShapeKind[] = ['rect', 'rounded', 'ellipse', 'diamond', 'sticky', 'text'];
  const sides = ['top', 'right', 'bottom', 'left', 'auto'];

  const d = blankDiagram();
  d.title = typeof r.title === 'string' ? r.title : 'Tanpa judul';
  for (const [id, s] of Object.entries(r.shapes)) {
    if (!s || typeof s !== 'object') continue;
    const kind = kinds.includes(s.kind) ? s.kind : 'rect';
    d.shapes[id] = {
      id,
      kind,
      x: num(s.x),
      y: num(s.y),
      w: Math.max(20, num(s.w, DEFAULT_SIZE[kind].w)),
      h: Math.max(20, num(s.h, DEFAULT_SIZE[kind].h)),
      text: typeof s.text === 'string' ? s.text : '',
      color: hex(s.color, kind === 'sticky' ? DEFAULT_STICKY_COLOR : DEFAULT_SHAPE_COLOR),
    };
  }
  const order = Array.isArray(r.order) ? r.order.filter((id): id is string => typeof id === 'string' && !!d.shapes[id]) : [];
  d.order = [...new Set([...order, ...Object.keys(d.shapes)])];

  const end = (e: unknown): End | null => {
    if (!e || typeof e !== 'object') return null;
    const v = e as Record<string, unknown>;
    if (typeof v.shapeId === 'string') {
      if (!d.shapes[v.shapeId]) return null;
      return { shapeId: v.shapeId, side: (sides.includes(v.side as string) ? v.side : 'auto') as Side4 | 'auto' };
    }
    return { x: num(v.x), y: num(v.y) };
  };
  for (const [id, c] of Object.entries(r.connectors ?? {})) {
    if (!c || typeof c !== 'object') continue;
    const from = end(c.from);
    const to = end(c.to);
    if (!from || !to) continue;
    d.connectors[id] = {
      id,
      from,
      to,
      label: typeof c.label === 'string' ? c.label : '',
      style: (['elbow', 'curve', 'straight'] as LineStyle[]).includes(c.style) ? c.style : 'elbow',
      arrowStart: !!c.arrowStart,
      arrowEnd: c.arrowEnd !== false,
      color: hex(c.color, DEFAULT_LINE_COLOR),
    };
  }
  return d;
}

function loadInitial(): Diagram {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const d = sanitizeDiagram(JSON.parse(raw));
      if (d) return d;
    }
  } catch {
    /* storage unavailable or corrupt */
  }
  return sampleDiagram();
}

// Clipboard lives outside the store: it isn't part of the document or history.
let clipboard: { shapes: Shape[]; connectors: Connector[] } | null = null;
let pasteCount = 0;

export const useDiagram = create<DiagramState>()((set, get) => {
  const commit = (next: Diagram, extra: Partial<DiagramState> = {}) => {
    const { doc, past } = get();
    set({ doc: next, past: [...past, doc].slice(-HISTORY_LIMIT), future: [], ...extra });
  };
  const mutate = (fn: (d: Diagram) => void, extra: Partial<DiagramState> = {}) => {
    get().commitEdit();
    const next = clone(get().doc);
    fn(next);
    commit(next, extra);
  };
  const editNew = (id: string): Partial<DiagramState> => ({
    selection: { shapes: [id], connectors: [] },
    editing: { type: 'shape', id, text: '', original: '', caret: 'end' },
  });
  const makeShape = (kind: ShapeKind, rect: Rect, color?: string, text = ''): Shape => ({
    id: newId(),
    kind,
    x: snap(rect.x),
    y: snap(rect.y),
    w: Math.max(20, snap(rect.w)),
    h: Math.max(20, snap(rect.h)),
    text,
    color: color ?? (kind === 'sticky' ? DEFAULT_STICKY_COLOR : DEFAULT_SHAPE_COLOR),
  });
  const makeConnector = (from: End, to: End): Connector => ({
    id: newId(),
    from,
    to,
    label: '',
    style: 'elbow',
    arrowStart: false,
    arrowEnd: true,
    color: DEFAULT_LINE_COLOR,
  });

  /** Places a copy of `src` next to it on `side`, sliding sideways until it doesn't overlap anything. */
  const placeBeside = (d: Diagram, src: Shape, side: Side4): Shape => {
    const kind: ShapeKind = src.kind === 'text' || src.kind === 'sticky' ? 'rounded' : src.kind;
    const { w, h } = src.kind === 'text' || src.kind === 'sticky' ? DEFAULT_SIZE.rounded : src;
    const GAP = 80;
    let x = side === 'right' ? src.x + src.w + GAP : side === 'left' ? src.x - GAP - w : src.x + src.w / 2 - w / 2;
    let y = side === 'bottom' ? src.y + src.h + GAP : side === 'top' ? src.y - GAP - h : src.y + src.h / 2 - h / 2;
    const horizontal = side === 'left' || side === 'right';
    for (let i = 0; i < 12; i++) {
      const probe = { x: x - 10, y: y - 10, w: w + 20, h: h + 20 };
      if (!Object.values(d.shapes).some((s) => intersects(s, probe))) break;
      if (horizontal) y += h + 40;
      else x += w + 40;
    }
    return makeShape(kind, { x, y, w, h }, src.kind === 'sticky' ? DEFAULT_SHAPE_COLOR : src.color);
  };

  const pasteFrom = (data: { shapes: Shape[]; connectors: Connector[] }, offset: number) => {
    const ids = new Map<string, string>();
    mutate(
      (d) => {
        for (const s of data.shapes) {
          const id = newId();
          ids.set(s.id, id);
          d.shapes[id] = { ...s, id, x: s.x + offset, y: s.y + offset };
          d.order.push(id);
        }
        for (const c of data.connectors) {
          const remap = (e: End): End => (isAttached(e) ? { ...e, shapeId: ids.get(e.shapeId)! } : { x: e.x + offset, y: e.y + offset });
          const id = newId();
          ids.set(c.id, id);
          d.connectors[id] = { ...c, id, from: remap(c.from), to: remap(c.to) };
        }
      },
      {
        selection: {
          shapes: data.shapes.map((s) => ids.get(s.id)!),
          connectors: data.connectors.map((c) => ids.get(c.id)!),
        },
      },
    );
  };

  const copySelection = () => {
    const { doc, selection } = get();
    const shapes = selection.shapes.map((id) => doc.shapes[id]).filter(Boolean);
    const inSet = new Set(shapes.map((s) => s.id));
    const endOk = (e: End) => !isAttached(e) || inSet.has(e.shapeId);
    // Include explicitly selected connectors plus any connector fully inside the copied shapes.
    const connectors = Object.values(doc.connectors).filter(
      (c) => endOk(c.from) && endOk(c.to) && (selection.connectors.includes(c.id) || (isAttached(c.from) && isAttached(c.to))),
    );
    return { shapes: structuredClone(shapes), connectors: structuredClone(connectors) };
  };

  return {
    doc: loadInitial(),
    selection: EMPTY,
    editing: null,
    tool: 'select',
    past: [],
    future: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    showHelp: false,
    gestureBase: null,

    setTool: (tool) => {
      get().commitEdit();
      set({ tool });
    },
    select: (selection) => {
      const { editing } = get();
      if (editing) {
        const stillSelected = editing.type === 'shape' ? selection.shapes.includes(editing.id) : selection.connectors.includes(editing.id);
        if (!stillSelected) get().commitEdit();
      }
      set({ selection });
    },
    selectAll: () => {
      const { doc } = get();
      set({ selection: { shapes: [...doc.order], connectors: Object.keys(doc.connectors) } });
    },

    beginGesture: () => {
      get().commitEdit();
      set({ gestureBase: get().doc });
    },
    updateLive: (fn) => {
      const draft = shallowDraft(get().doc);
      fn(draft);
      set({ doc: draft });
    },
    endGesture: () => {
      const { gestureBase, doc, past } = get();
      if (gestureBase && gestureBase !== doc) {
        set({ past: [...past, gestureBase].slice(-HISTORY_LIMIT), future: [] });
      }
      set({ gestureBase: null });
    },

    addShape: (kind, rect, opts = {}) => {
      const s = makeShape(kind, rect, opts.color, opts.text);
      mutate(
        (d) => {
          d.shapes[s.id] = s;
          d.order.push(s.id);
        },
        opts.edit ? editNew(s.id) : { selection: { shapes: [s.id], connectors: [] } },
      );
      return s.id;
    },

    addConnector: (from, to) => {
      const c = makeConnector(from, to);
      mutate((d) => (d.connectors[c.id] = c), { selection: { shapes: [], connectors: [c.id] } });
      return c.id;
    },

    quickAdd: (fromId, side) => {
      const src = get().doc.shapes[fromId];
      if (!src) return;
      const s = placeBeside(get().doc, src, side);
      const c = makeConnector({ shapeId: fromId, side }, { shapeId: s.id, side: OPPOSITE[side] });
      mutate((d) => {
        d.shapes[s.id] = s;
        d.order.push(s.id);
        d.connectors[c.id] = c;
      }, editNew(s.id));
    },

    connectTo: (fromId, side, target) => {
      const src = get().doc.shapes[fromId];
      if (!src) return;
      if (typeof target === 'string') {
        const c = makeConnector({ shapeId: fromId, side }, { shapeId: target, side: 'auto' });
        mutate((d) => (d.connectors[c.id] = c), { selection: { shapes: [], connectors: [c.id] } });
        return;
      }
      // Dropped on empty canvas: create a matching shape there.
      const proto = placeBeside(get().doc, src, side);
      const s = { ...proto, x: snap(target.x - proto.w / 2), y: snap(target.y - proto.h / 2) };
      const c = makeConnector({ shapeId: fromId, side }, { shapeId: s.id, side: 'auto' });
      mutate((d) => {
        d.shapes[s.id] = s;
        d.order.push(s.id);
        d.connectors[c.id] = c;
      }, editNew(s.id));
    },

    updateShapes: (ids, patch) =>
      mutate((d) => {
        for (const id of ids) if (d.shapes[id]) Object.assign(d.shapes[id], patch);
      }),

    updateConnectors: (ids, patch) =>
      mutate((d) => {
        for (const id of ids) if (d.connectors[id]) Object.assign(d.connectors[id], patch);
      }),

    deleteSelection: () => {
      const { selection } = get();
      if (!selection.shapes.length && !selection.connectors.length) return;
      mutate(
        (d) => {
          const gone = new Set(selection.shapes);
          for (const id of gone) delete d.shapes[id];
          d.order = d.order.filter((id) => !gone.has(id));
          for (const c of Object.values(d.connectors)) {
            const dangling = (e: End) => isAttached(e) && gone.has(e.shapeId);
            if (selection.connectors.includes(c.id) || dangling(c.from) || dangling(c.to)) delete d.connectors[c.id];
          }
        },
        { selection: EMPTY },
      );
    },

    nudge: (dx, dy) => {
      const { selection } = get();
      if (!selection.shapes.length && !selection.connectors.length) return;
      mutate((d) => {
        for (const id of selection.shapes) {
          d.shapes[id].x += dx;
          d.shapes[id].y += dy;
        }
        for (const id of selection.connectors) {
          const c = d.connectors[id];
          for (const e of [c.from, c.to]) {
            if (!isAttached(e)) {
              e.x += dx;
              e.y += dy;
            }
          }
        }
      });
    },

    reorderSelection: (where) => {
      const ids = new Set(get().selection.shapes);
      if (!ids.size) return;
      mutate((d) => {
        const picked = d.order.filter((id) => ids.has(id));
        const rest = d.order.filter((id) => !ids.has(id));
        d.order = where === 'front' ? [...rest, ...picked] : [...picked, ...rest];
      });
    },

    copy: () => {
      const data = copySelection();
      if (data.shapes.length || data.connectors.length) {
        clipboard = data;
        pasteCount = 0;
      }
    },
    cut: () => {
      get().copy();
      get().deleteSelection();
    },
    paste: () => {
      if (!clipboard) return;
      pasteCount++;
      pasteFrom(clipboard, pasteCount * 20);
    },
    duplicate: () => {
      const data = copySelection();
      if (data.shapes.length || data.connectors.length) pasteFrom(data, 20);
    },

    startEdit: (type, id, initial) => {
      get().commitEdit();
      const { doc } = get();
      const item = type === 'shape' ? doc.shapes[id] : doc.connectors[id];
      if (!item) return;
      const original = type === 'shape' ? (item as Shape).text : (item as Connector).label;
      set({
        selection: type === 'shape' ? { shapes: [id], connectors: [] } : { shapes: [], connectors: [id] },
        editing:
          initial === undefined
            ? { type, id, text: original, original, caret: 'select' }
            : { type, id, text: initial, original, caret: 'end' },
      });
    },
    updateEdit: (text) => {
      const e = get().editing;
      if (e) set({ editing: { ...e, text } });
    },
    commitEdit: () => {
      const { editing, doc } = get();
      if (!editing) return;
      const exists = editing.type === 'shape' ? doc.shapes[editing.id] : doc.connectors[editing.id];
      // A text box left empty disappears (it would be invisible otherwise).
      if (editing.type === 'shape' && exists && doc.shapes[editing.id].kind === 'text' && !editing.text.trim()) {
        const next = clone(doc);
        delete next.shapes[editing.id];
        next.order = next.order.filter((id) => id !== editing.id);
        for (const c of Object.values(next.connectors)) {
          if ([c.from, c.to].some((e) => isAttached(e) && e.shapeId === editing.id)) delete next.connectors[c.id];
        }
        commit(next, { editing: null, selection: EMPTY });
        return;
      }
      if (!exists || editing.text === editing.original) {
        set({ editing: null });
        return;
      }
      const next = clone(doc);
      if (editing.type === 'shape') {
        const s = next.shapes[editing.id];
        s.text = editing.text;
        s.h = fittedHeight(s, editing.text);
      } else {
        next.connectors[editing.id].label = editing.text;
      }
      commit(next, { editing: null });
    },

    setTitle: (title) => set({ doc: { ...get().doc, title } }),

    undo: () => {
      const { past, doc, future } = get();
      const prev = past[past.length - 1];
      if (!prev) return;
      set({ doc: prev, past: past.slice(0, -1), future: [doc, ...future].slice(0, HISTORY_LIMIT), editing: null, selection: EMPTY });
    },
    redo: () => {
      const { past, doc, future } = get();
      const next = future[0];
      if (!next) return;
      set({ doc: next, past: [...past, doc].slice(-HISTORY_LIMIT), future: future.slice(1), editing: null, selection: EMPTY });
    },
    newDoc: () => {
      get().commitEdit();
      commit(blankDiagram(), { selection: EMPTY });
    },
    loadDoc: (doc) => {
      get().commitEdit();
      commit(doc, { selection: EMPTY });
    },
    setViewport: (viewport) => set({ viewport }),
    toggleHelp: (open) => set({ showHelp: open ?? !get().showHelp }),
  };
});

// Autosave (debounced).
let saveTimer: number | undefined;
const save = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(useDiagram.getState().doc));
  } catch {
    /* ignore */
  }
};
useDiagram.subscribe((s, prev) => {
  if (s.doc === prev.doc) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(save, 400);
});
window.addEventListener('beforeunload', save);

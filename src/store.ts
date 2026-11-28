import { create } from 'zustand';
import { nanoid } from 'nanoid';
import type { MindMap, MindNode, NodeId, Side, Viewport } from './types';

const STORAGE_KEY = 'benak:mindmap:v1';
const HISTORY_LIMIT = 200;

export interface EditingState {
  id: NodeId;
  text: string;
  original: string;
  /** 'select' selects all text on focus, 'end' puts caret at the end. */
  caret: 'select' | 'end';
}

export interface EditorState {
  map: MindMap;
  selectedId: NodeId | null;
  editing: EditingState | null;
  past: MindMap[];
  future: MindMap[];
  viewport: Viewport;
  showHelp: boolean;

  select: (id: NodeId | null) => void;
  startEdit: (id: NodeId, initial?: string) => void;
  updateEdit: (text: string) => void;
  commitEdit: () => void;

  addChild: (parentId?: NodeId) => void;
  addSibling: (id?: NodeId, before?: boolean) => void;
  deleteNode: (id?: NodeId) => void;
  toggleCollapse: (id?: NodeId) => void;
  setColor: (id: NodeId, color: string | undefined) => void;
  moveNode: (id: NodeId, targetId: NodeId, side?: Side) => void;
  reorder: (id: NodeId, delta: -1 | 1) => void;
  setTitle: (title: string) => void;

  undo: () => void;
  redo: () => void;
  newMap: () => void;
  loadMap: (map: MindMap) => void;
  setViewport: (vp: Viewport) => void;
  toggleHelp: (open?: boolean) => void;
}

const newId = () => nanoid(10);
const clone = (m: MindMap): MindMap => structuredClone(m);

export function collectSubtree(map: MindMap, id: NodeId): NodeId[] {
  const out: NodeId[] = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    out.push(cur);
    stack.push(...map.nodes[cur].children);
  }
  return out;
}

function pickSide(map: MindMap): Side {
  let left = 0;
  let right = 0;
  for (const id of map.nodes[map.rootId].children) {
    if (map.nodes[id].side === 'left') left++;
    else right++;
  }
  return right <= left ? 'right' : 'left';
}

function buildMap(title: string, rootText: string, branches: [string, Side, string[]][]): MindMap {
  const rootId = newId();
  const nodes: Record<NodeId, MindNode> = { [rootId]: { id: rootId, text: rootText, parentId: null, children: [] } };
  for (const [text, side, kids] of branches) {
    const id = newId();
    nodes[id] = { id, text, parentId: rootId, children: [], side };
    nodes[rootId].children.push(id);
    for (const kidText of kids) {
      const kid = newId();
      nodes[kid] = { id: kid, text: kidText, parentId: id, children: [] };
      nodes[id].children.push(kid);
    }
  }
  return { version: 1, title, rootId, nodes };
}

export const blankMap = () => buildMap('Tanpa judul', 'Ide utama', []);

const sampleMap = () =>
  buildMap('Rencana Proyek', 'Rencana Proyek', [
    ['Tujuan', 'right', ['Rilis MVP', 'Validasi ke pengguna']],
    ['Tim', 'right', ['Desain', 'Frontend', 'Backend']],
    ['Riset', 'left', ['Analisis kompetitor', 'Wawancara pengguna']],
    ['Jadwal', 'left', ['Sprint 1', 'Sprint 2']],
  ]);

/** Validates and normalizes untrusted input (imports, localStorage). */
export function sanitizeMap(raw: unknown): MindMap | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { title?: unknown; rootId?: unknown; nodes?: Record<string, Partial<MindNode>> };
  if (typeof r.rootId !== 'string' || !r.nodes || typeof r.nodes !== 'object' || !r.nodes[r.rootId]) return null;
  const src = r.nodes;
  const nodes: Record<NodeId, MindNode> = {};

  const visit = (id: string, parentId: NodeId | null, depth: number): boolean => {
    const n = src[id];
    if (!n || typeof n !== 'object' || nodes[id]) return false;
    const node: MindNode = { id, text: typeof n.text === 'string' ? n.text : '', parentId, children: [] };
    if (depth === 1 && (n.side === 'left' || n.side === 'right')) node.side = n.side;
    if (depth > 0 && n.collapsed) node.collapsed = true;
    if (typeof n.color === 'string' && /^#[0-9a-f]{6}$/i.test(n.color)) node.color = n.color;
    nodes[id] = node;
    for (const k of Array.isArray(n.children) ? n.children : []) {
      if (typeof k === 'string' && visit(k, id, depth + 1)) node.children.push(k);
    }
    return true;
  };
  visit(r.rootId, null, 0);

  const map: MindMap = { version: 1, title: typeof r.title === 'string' ? r.title : 'Tanpa judul', rootId: r.rootId, nodes };
  for (const k of nodes[r.rootId].children) {
    if (!nodes[k].side) nodes[k].side = pickSide(map);
  }
  return map;
}

function loadInitial(): MindMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const m = sanitizeMap(JSON.parse(raw));
      if (m) return m;
    }
  } catch {
    /* storage unavailable or corrupt: fall through */
  }
  return sampleMap();
}

export const useEditor = create<EditorState>()((set, get) => {
  /** Replace the document and record the previous version for undo. */
  const commit = (next: MindMap, extra: Partial<EditorState> = {}) => {
    const { map, past } = get();
    set({ map: next, past: [...past, map].slice(-HISTORY_LIMIT), future: [], ...extra });
  };
  const finishEdit = () => get().commitEdit();
  const insertNew = (next: MindMap, node: MindNode) => {
    next.nodes[node.id] = node;
    commit(next, { selectedId: node.id, editing: { id: node.id, text: '', original: '', caret: 'end' } });
  };

  return {
    map: loadInitial(),
    selectedId: null,
    editing: null,
    past: [],
    future: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    showHelp: false,

    select: (id) => {
      const { editing } = get();
      if (editing && editing.id !== id) finishEdit();
      set({ selectedId: id });
    },

    startEdit: (id, initial) => {
      finishEdit();
      const n = get().map.nodes[id];
      if (!n) return;
      set({
        selectedId: id,
        editing:
          initial === undefined
            ? { id, text: n.text, original: n.text, caret: 'select' }
            : { id, text: initial, original: n.text, caret: 'end' },
      });
    },

    updateEdit: (text) => {
      const e = get().editing;
      if (e) set({ editing: { ...e, text } });
    },

    commitEdit: () => {
      const { editing, map } = get();
      if (!editing) return;
      const node = map.nodes[editing.id];
      if (!node || node.text === editing.text) {
        set({ editing: null });
        return;
      }
      const next = clone(map);
      next.nodes[editing.id].text = editing.text;
      commit(next, { editing: null });
    },

    addChild: (parentId) => {
      finishEdit();
      const { map, selectedId } = get();
      const pid = parentId ?? selectedId;
      if (!pid || !map.nodes[pid]) return;
      const next = clone(map);
      const node: MindNode = { id: newId(), text: '', parentId: pid, children: [] };
      if (pid === next.rootId) node.side = pickSide(next);
      next.nodes[pid].children.push(node.id);
      next.nodes[pid].collapsed = false;
      insertNew(next, node);
    },

    addSibling: (id, before = false) => {
      finishEdit();
      const { map, selectedId } = get();
      const sid = id ?? selectedId;
      const n = sid ? map.nodes[sid] : undefined;
      if (!n) return;
      if (!n.parentId) return get().addChild(n.id);
      const next = clone(map);
      const parent = next.nodes[n.parentId];
      const node: MindNode = { id: newId(), text: '', parentId: n.parentId, children: [] };
      if (n.side) node.side = n.side;
      const idx = parent.children.indexOf(n.id);
      parent.children.splice(before ? idx : idx + 1, 0, node.id);
      insertNew(next, node);
    },

    deleteNode: (id) => {
      finishEdit();
      const { map, selectedId } = get();
      const did = id ?? selectedId;
      const n = did ? map.nodes[did] : undefined;
      if (!n || !n.parentId) return;
      const next = clone(map);
      const parent = next.nodes[n.parentId];
      const group = parent.id === next.rootId ? parent.children.filter((c) => next.nodes[c].side === n.side) : parent.children;
      const gi = group.indexOf(n.id);
      const newSel = group[gi + 1] ?? group[gi - 1] ?? parent.id;
      parent.children = parent.children.filter((c) => c !== n.id);
      for (const x of collectSubtree(next, n.id)) delete next.nodes[x];
      commit(next, { selectedId: newSel });
    },

    toggleCollapse: (id) => {
      finishEdit();
      const { map, selectedId } = get();
      const tid = id ?? selectedId;
      const n = tid ? map.nodes[tid] : undefined;
      if (!n || !n.parentId || n.children.length === 0) return;
      const next = clone(map);
      next.nodes[n.id].collapsed = !n.collapsed;
      const hidesSelection = !n.collapsed && selectedId && selectedId !== n.id && collectSubtree(map, n.id).includes(selectedId);
      commit(next, hidesSelection ? { selectedId: n.id } : {});
    },

    setColor: (id, color) => {
      const { map } = get();
      if (!map.nodes[id] || map.nodes[id].color === color) return;
      const next = clone(map);
      if (color) next.nodes[id].color = color;
      else delete next.nodes[id].color;
      commit(next);
    },

    moveNode: (id, targetId, side) => {
      finishEdit();
      const { map } = get();
      const n = map.nodes[id];
      if (!n || !n.parentId || !map.nodes[targetId]) return;
      if (collectSubtree(map, id).includes(targetId)) return;
      const toRoot = targetId === map.rootId;
      if (n.parentId === targetId && (!toRoot || side === n.side)) return;

      const next = clone(map);
      const old = next.nodes[n.parentId];
      old.children = old.children.filter((c) => c !== id);
      const moved = next.nodes[id];
      if (toRoot) moved.side = side ?? pickSide(next);
      else delete moved.side;
      moved.parentId = targetId;
      next.nodes[targetId].children.push(id);
      next.nodes[targetId].collapsed = false;
      commit(next, { selectedId: id });
    },

    reorder: (id, delta) => {
      const { map } = get();
      const n = map.nodes[id];
      if (!n || !n.parentId) return;
      const parent = map.nodes[n.parentId];
      const group = parent.id === map.rootId ? parent.children.filter((c) => map.nodes[c].side === n.side) : parent.children;
      const other = group[group.indexOf(id) + delta];
      if (!other) return;
      const next = clone(map);
      const kids = next.nodes[parent.id].children;
      const a = kids.indexOf(id);
      const b = kids.indexOf(other);
      [kids[a], kids[b]] = [kids[b], kids[a]];
      commit(next);
    },

    setTitle: (title) => set({ map: { ...get().map, title } }),

    undo: () => {
      const { past, map, future, selectedId } = get();
      const prev = past[past.length - 1];
      if (!prev) return;
      set({
        map: prev,
        past: past.slice(0, -1),
        future: [map, ...future].slice(0, HISTORY_LIMIT),
        editing: null,
        selectedId: selectedId && prev.nodes[selectedId] ? selectedId : null,
      });
    },

    redo: () => {
      const { past, map, future, selectedId } = get();
      const nextMap = future[0];
      if (!nextMap) return;
      set({
        map: nextMap,
        past: [...past, map].slice(-HISTORY_LIMIT),
        future: future.slice(1),
        editing: null,
        selectedId: selectedId && nextMap.nodes[selectedId] ? selectedId : null,
      });
    },

    newMap: () => {
      finishEdit();
      const m = blankMap();
      commit(m, { selectedId: m.rootId });
    },

    loadMap: (m) => {
      finishEdit();
      commit(m, { selectedId: m.rootId });
    },

    setViewport: (viewport) => set({ viewport }),
    toggleHelp: (open) => set({ showHelp: open ?? !get().showHelp }),
  };
});

// Autosave to localStorage (debounced).
let saveTimer: number | undefined;
const save = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(useEditor.getState().map));
  } catch {
    /* quota or privacy mode: ignore */
  }
};
useEditor.subscribe((s, prev) => {
  if (s.map === prev.map) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(save, 300);
});
window.addEventListener('beforeunload', save);

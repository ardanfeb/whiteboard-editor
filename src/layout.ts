import { measureNode, type Measured } from './measure';
import type { MindMap, NodeId, Side } from './types';

export const ROOT_GAP = 72;
export const H_GAP = 52;
export const V_GAP = 14;

export const BRANCH_COLORS = [
  '#6366f1', // indigo
  '#ec4899', // pink
  '#f59e0b', // amber
  '#10b981', // emerald
  '#0ea5e9', // sky
  '#8b5cf6', // violet
  '#ef4444', // red
  '#14b8a6', // teal
];

export interface LayoutNode {
  id: NodeId;
  parentId: NodeId | null;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  side: Side | 'center';
  lines: string[];
  color: string;
  hasChildren: boolean;
  collapsed: boolean;
  hiddenCount: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Layout {
  nodes: Map<NodeId, LayoutNode>;
  /** Visible nodes, parents before children. */
  order: NodeId[];
  bounds: Bounds;
}

export function computeLayout(map: MindMap, override?: { id: NodeId; text: string }): Layout {
  const nodes = new Map<NodeId, LayoutNode>();
  const order: NodeId[] = [];
  const size = new Map<NodeId, Measured>();
  const subtreeH = new Map<NodeId, number>();

  const textOf = (id: NodeId) => (override && override.id === id ? override.text : map.nodes[id].text);
  const visibleKids = (id: NodeId) => (map.nodes[id].collapsed ? [] : map.nodes[id].children);
  const groupHeight = (ids: NodeId[]) =>
    ids.reduce((sum, k, i) => sum + subtreeH.get(k)! + (i ? V_GAP : 0), 0);

  const countDescendants = (id: NodeId): number =>
    map.nodes[id].children.reduce((n, k) => n + 1 + countDescendants(k), 0);

  function measure(id: NodeId, depth: number): number {
    const m = measureNode(textOf(id), depth);
    size.set(id, m);
    const kids = visibleKids(id);
    kids.forEach((k) => measure(k, depth + 1));
    const h = Math.max(m.height, groupHeight(kids));
    subtreeH.set(id, h);
    return h;
  }

  function add(id: NodeId, depth: number, x: number, y: number, side: Side | 'center', color: string) {
    const n = map.nodes[id];
    const m = size.get(id)!;
    nodes.set(id, {
      id,
      parentId: n.parentId,
      x,
      y,
      w: m.width,
      h: m.height,
      depth,
      side,
      lines: m.lines,
      color,
      hasChildren: n.children.length > 0,
      collapsed: !!n.collapsed && n.children.length > 0,
      hiddenCount: n.collapsed ? countDescendants(id) : 0,
    });
    order.push(id);
  }

  function placeGroup(ids: NodeId[], depth: number, edgeX: number, centerY: number, side: Side, colorFor: (id: NodeId) => string) {
    let y = centerY - groupHeight(ids) / 2;
    for (const k of ids) {
      const sh = subtreeH.get(k)!;
      place(k, depth, edgeX, y + sh / 2, side, colorFor(k));
      y += sh + V_GAP;
    }
  }

  function place(id: NodeId, depth: number, edgeX: number, cy: number, side: Side, color: string) {
    const m = size.get(id)!;
    const x = side === 'right' ? edgeX : edgeX - m.width;
    add(id, depth, x, cy - m.height / 2, side, color);
    placeGroup(
      visibleKids(id),
      depth + 1,
      side === 'right' ? x + m.width + H_GAP : x - H_GAP,
      cy,
      side,
      (k) => map.nodes[k].color ?? color,
    );
  }

  // Root sits at the origin; its children split into left and right groups.
  const root = map.nodes[map.rootId];
  const rm = measureNode(textOf(root.id), 0);
  size.set(root.id, rm);
  add(root.id, 0, -rm.width / 2, -rm.height / 2, 'center', root.color ?? '#334155');

  root.children.forEach((k) => measure(k, 1));
  const branchColor = (k: NodeId) =>
    map.nodes[k].color ?? BRANCH_COLORS[root.children.indexOf(k) % BRANCH_COLORS.length];
  const right = root.children.filter((k) => map.nodes[k].side !== 'left');
  const left = root.children.filter((k) => map.nodes[k].side === 'left');
  placeGroup(right, 1, rm.width / 2 + ROOT_GAP, 0, 'right', branchColor);
  placeGroup(left, 1, -rm.width / 2 - ROOT_GAP, 0, 'left', branchColor);

  const bounds: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const n of nodes.values()) {
    bounds.minX = Math.min(bounds.minX, n.x);
    bounds.minY = Math.min(bounds.minY, n.y);
    bounds.maxX = Math.max(bounds.maxX, n.x + n.w);
    bounds.maxY = Math.max(bounds.maxY, n.y + n.h);
  }

  return { nodes, order, bounds };
}

type EdgeEnd = Pick<LayoutNode, 'x' | 'y' | 'w' | 'h' | 'depth' | 'side'>;

/** Smooth horizontal bezier from the parent's outer edge to the child's inner edge. */
export function edgePath(p: EdgeEnd, c: EdgeEnd): string {
  const pcy = p.y + p.h / 2;
  const ccy = c.y + c.h / 2;
  const fromRoot = p.depth === 0;
  const sx = c.side === 'left' ? (fromRoot ? p.x + p.w / 2 : p.x) : fromRoot ? p.x + p.w / 2 : p.x + p.w;
  const ex = c.side === 'left' ? c.x + c.w : c.x;
  const mx = fromRoot ? sx + (ex - sx) * 0.6 : (sx + ex) / 2;
  return `M ${sx} ${pcy} C ${mx} ${pcy}, ${mx} ${ccy}, ${ex} ${ccy}`;
}

import type { Layout, LayoutNode } from './layout';
import type { MindMap, NodeId } from './types';

export type Direction = 'left' | 'right' | 'up' | 'down';

const cy = (n: LayoutNode) => n.y + n.h / 2;
const cx = (n: LayoutNode) => n.x + n.w / 2;

function closestByY(layout: Layout, ids: NodeId[], y: number): NodeId | null {
  let best: NodeId | null = null;
  let bestD = Infinity;
  for (const id of ids) {
    const n = layout.nodes.get(id);
    if (!n) continue;
    const d = Math.abs(cy(n) - y);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

/** Tree-aware keyboard navigation, with a spatial fallback for up/down. */
export function navigate(map: MindMap, layout: Layout, fromId: NodeId, dir: Direction): NodeId | null {
  const cur = layout.nodes.get(fromId);
  if (!cur) return map.rootId;
  const node = map.nodes[fromId];
  const visibleKids = node.collapsed ? [] : node.children;

  if (dir === 'left' || dir === 'right') {
    if (cur.side === 'center') {
      const group = visibleKids.filter((k) => (map.nodes[k].side === 'left') === (dir === 'left'));
      return closestByY(layout, group, cy(cur));
    }
    const outward = cur.side === dir;
    return outward ? closestByY(layout, visibleKids, cy(cur)) : node.parentId;
  }

  // Up / down: siblings first.
  if (node.parentId) {
    const parent = map.nodes[node.parentId];
    const group = parent.id === map.rootId ? parent.children.filter((c) => map.nodes[c].side === node.side) : parent.children;
    const sib = group[group.indexOf(fromId) + (dir === 'up' ? -1 : 1)];
    if (sib) return sib;
  }

  // Spatial fallback: nearest visible node above/below.
  let best: NodeId | null = null;
  let bestScore = Infinity;
  for (const n of layout.nodes.values()) {
    const dy = cy(n) - cy(cur);
    if (n.id === fromId || (dir === 'up' ? dy >= 0 : dy <= 0)) continue;
    const score = Math.abs(dy) + Math.abs(cx(n) - cx(cur)) * 2;
    if (score < bestScore) {
      bestScore = score;
      best = n.id;
    }
  }
  return best;
}

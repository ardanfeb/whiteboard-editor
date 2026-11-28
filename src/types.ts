export type NodeId = string;
export type Side = 'left' | 'right';

export interface MindNode {
  id: NodeId;
  text: string;
  parentId: NodeId | null;
  children: NodeId[];
  /** Only meaningful for direct children of the root. */
  side?: Side;
  collapsed?: boolean;
  /** Optional color override (hex). Descendants inherit it. */
  color?: string;
}

export interface MindMap {
  version: 1;
  title: string;
  rootId: NodeId;
  nodes: Record<NodeId, MindNode>;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

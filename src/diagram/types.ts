export type ShapeKind = 'rect' | 'rounded' | 'ellipse' | 'diamond' | 'sticky' | 'text';
export type Side4 = 'top' | 'right' | 'bottom' | 'left';
export type LineStyle = 'elbow' | 'curve' | 'straight';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Shape extends Rect {
  id: string;
  kind: ShapeKind;
  text: string;
  color: string;
}

/** A connector end is either attached to a shape side ('auto' picks the best side) or a free point. */
export type AttachedEnd = { shapeId: string; side: Side4 | 'auto' };
export type End = AttachedEnd | Point;

export interface Connector {
  id: string;
  from: End;
  to: End;
  label: string;
  style: LineStyle;
  arrowStart: boolean;
  arrowEnd: boolean;
  color: string;
}

export interface Diagram {
  version: 1;
  kind: 'diagram';
  title: string;
  shapes: Record<string, Shape>;
  connectors: Record<string, Connector>;
  /** Shape z-order, back to front. */
  order: string[];
}

export interface Selection {
  shapes: string[];
  connectors: string[];
}

export const isAttached = (e: End): e is AttachedEnd => 'shapeId' in e;

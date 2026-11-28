import { FONT_FAMILY, wrapText } from '../measure';
import { isAttached, type Connector, type Diagram, type End, type LineStyle, type Point, type Rect, type Shape, type ShapeKind, type Side4 } from './types';

export const GRID = 20;
export const SNAP = 10;
export const snap = (v: number) => Math.round(v / SNAP) * SNAP;

export const DEFAULT_SIZE: Record<ShapeKind, { w: number; h: number }> = {
  rect: { w: 160, h: 80 },
  rounded: { w: 160, h: 80 },
  ellipse: { w: 160, h: 90 },
  diamond: { w: 160, h: 110 },
  sticky: { w: 160, h: 160 },
  text: { w: 160, h: 40 },
};

export const SHAPE_COLORS = ['#64748b', '#3b82f6', '#10b981', '#eab308', '#f97316', '#ef4444', '#8b5cf6', '#ec4899'];
export const DEFAULT_SHAPE_COLOR = '#64748b';
export const DEFAULT_STICKY_COLOR = '#eab308';
export const DEFAULT_LINE_COLOR = '#64748b';

// ---------- Text ----------

export const TEXT_STYLE = { fontSize: 15, fontWeight: 500, lineHeight: 21 };
export const TEXT_FONT = `${TEXT_STYLE.fontWeight} ${TEXT_STYLE.fontSize}px ${FONT_FAMILY}`;
export const LABEL_STYLE = { fontSize: 13, fontWeight: 500, lineHeight: 18 };
export const LABEL_FONT = `${LABEL_STYLE.fontWeight} ${LABEL_STYLE.fontSize}px ${FONT_FAMILY}`;

const PAD = 10;
/** Fraction of the bounding box usable for text, per shape kind. */
const INNER: Record<ShapeKind, number> = { rect: 1, rounded: 1, sticky: 1, text: 1, ellipse: 0.74, diamond: 0.56 };

export function textBox(s: Rect & { kind: ShapeKind }): Rect {
  const f = INNER[s.kind];
  if (f === 1) return { x: s.x + PAD, y: s.y + PAD, w: Math.max(0, s.w - PAD * 2), h: Math.max(0, s.h - PAD * 2) };
  const w = s.w * f;
  const h = s.h * f;
  return { x: s.x + (s.w - w) / 2, y: s.y + (s.h - h) / 2, w, h };
}

export const shapeLines = (s: Shape, text = s.text) => wrapText(text, TEXT_FONT, Math.max(1, textBox(s).w));

/** Height the shape needs so its text fits (never shrinks). */
export function fittedHeight(s: Shape, text: string): number {
  const need = shapeLines(s, text).length * TEXT_STYLE.lineHeight;
  const f = INNER[s.kind];
  const required = f === 1 ? need + PAD * 2 : need / f;
  return Math.max(s.h, Math.ceil(required / SNAP) * SNAP);
}

// ---------- Shape outlines ----------

export function outlinePath(s: Rect & { kind: ShapeKind }): string {
  const { x, y, w, h } = s;
  switch (s.kind) {
    case 'ellipse': {
      const rx = w / 2;
      const ry = h / 2;
      return `M ${x} ${y + ry} A ${rx} ${ry} 0 1 0 ${x + w} ${y + ry} A ${rx} ${ry} 0 1 0 ${x} ${y + ry} Z`;
    }
    case 'diamond':
      return `M ${x + w / 2} ${y} L ${x + w} ${y + h / 2} L ${x + w / 2} ${y + h} L ${x} ${y + h / 2} Z`;
    case 'rounded':
    case 'sticky': {
      const r = Math.min(s.kind === 'rounded' ? 14 : 4, w / 2, h / 2);
      return `M ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} H ${x + r} Q ${x} ${y + h} ${x} ${y + h - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
    }
    default:
      return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
  }
}

/** Fill / stroke for a shape, given the surface color to tint against. */
export function shapePaint(s: Shape, surface: string, mixFn: (a: string, b: string, t: number) => string) {
  switch (s.kind) {
    case 'text':
      return { fill: 'transparent', stroke: 'none' };
    case 'sticky':
      return { fill: mixFn(s.color, surface, 0.35), stroke: 'none' };
    default:
      return { fill: mixFn(s.color, surface, 0.1), stroke: s.color };
  }
}

// ---------- Anchors ----------

const NORMAL: Record<Side4, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
export const OPPOSITE: Record<Side4, Side4> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
export const SIDES: Side4[] = ['top', 'right', 'bottom', 'left'];

export const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

export function anchorPoint(r: Rect, side: Side4): Point {
  const c = center(r);
  return { x: c.x + (NORMAL[side].x * r.w) / 2, y: c.y + (NORMAL[side].y * r.h) / 2 };
}

/** The side of `r` that best faces `toward`. */
export function facingSide(r: Rect, toward: Point): Side4 {
  const c = center(r);
  const dx = (toward.x - c.x) / Math.max(1, r.w / 2);
  const dy = (toward.y - c.y) / Math.max(1, r.h / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}

const dominant = (v: Point): Point =>
  Math.abs(v.x) >= Math.abs(v.y) ? { x: Math.sign(v.x) || 1, y: 0 } : { x: 0, y: Math.sign(v.y) || 1 };

export interface ResolvedEnds {
  a: Point;
  an: Point;
  b: Point;
  bn: Point;
}

/** Turns connector ends into concrete points with outward directions. */
export function resolveEnds(from: End, to: End, shapes: Record<string, Shape>): ResolvedEnds | null {
  const shapeOf = (e: End) => (isAttached(e) ? shapes[e.shapeId] : undefined);
  const fs = shapeOf(from);
  const ts = shapeOf(to);
  if ((isAttached(from) && !fs) || (isAttached(to) && !ts)) return null;

  const refOf = (e: End, s: Shape | undefined) => (s ? center(s) : (e as Point));
  const fromRef = refOf(from, fs);
  const toRef = refOf(to, ts);

  const sideFor = (e: End, s: Shape, other: Point): Side4 =>
    isAttached(e) && e.side !== 'auto' ? e.side : facingSide(s, other);

  let a = fromRef;
  let an: Point = { x: 0, y: 0 };
  if (fs) {
    const side = sideFor(from, fs, toRef);
    a = anchorPoint(fs, side);
    an = NORMAL[side];
  }
  let b = toRef;
  let bn: Point = { x: 0, y: 0 };
  if (ts) {
    const side = sideFor(to, ts, a);
    b = anchorPoint(ts, side);
    bn = NORMAL[side];
  }

  // Free ends point toward the other end.
  if (!fs) an = dominant({ x: b.x - a.x, y: b.y - a.y });
  if (!ts) bn = dominant({ x: a.x - b.x, y: a.y - b.y });
  return { a, an, b, bn };
}

// ---------- Routing ----------

const add = (p: Point, q: Point, k = 1): Point => ({ x: p.x + q.x * k, y: p.y + q.y * k });
const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const norm = (v: Point): Point => {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};

function simplify(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.5 && Math.abs(last.y - p.y) < 0.5) continue;
    out.push(p);
  }
  for (let i = out.length - 2; i > 0; i--) {
    const [p, q, r] = [out[i - 1], out[i], out[i + 1]];
    const collinear = (Math.abs(p.x - q.x) < 0.5 && Math.abs(q.x - r.x) < 0.5) || (Math.abs(p.y - q.y) < 0.5 && Math.abs(q.y - r.y) < 0.5);
    if (collinear) out.splice(i, 1);
  }
  return out;
}

function elbowPoints({ a, an, b, bn }: ResolvedEnds): Point[] {
  const STUB = 24;
  const s = add(a, an, STUB);
  const e = add(b, bn, STUB);
  const horizA = an.x !== 0;
  const horizB = bn.x !== 0;
  let mid: Point[];
  if (horizA && horizB) {
    const mx = an.x === bn.x ? (an.x > 0 ? Math.max(s.x, e.x) : Math.min(s.x, e.x)) : (s.x + e.x) / 2;
    mid = [{ x: mx, y: s.y }, { x: mx, y: e.y }];
  } else if (!horizA && !horizB) {
    const my = an.y === bn.y ? (an.y > 0 ? Math.max(s.y, e.y) : Math.min(s.y, e.y)) : (s.y + e.y) / 2;
    mid = [{ x: s.x, y: my }, { x: e.x, y: my }];
  } else if (horizA) {
    mid = [{ x: e.x, y: s.y }];
  } else {
    mid = [{ x: s.x, y: e.y }];
  }
  return simplify([a, s, ...mid, e, b]);
}

function roundedPolyline(pts: Point[], radius = 10): string {
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]];
    const k = Math.min(radius, dist(p, q) / 2, dist(q, r) / 2);
    const u = add(q, norm({ x: p.x - q.x, y: p.y - q.y }), k);
    const v = add(q, norm({ x: r.x - q.x, y: r.y - q.y }), k);
    d += ` L ${u.x} ${u.y} Q ${q.x} ${q.y} ${v.x} ${v.y}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L ${last.x} ${last.y}`;
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function midpointAlong(pts: Point[]): Point {
  const lens = pts.slice(1).map((p, i) => dist(pts[i], p));
  let half = lens.reduce((x, y) => x + y, 0) / 2;
  for (let i = 0; i < lens.length; i++) {
    if (half <= lens[i]) {
      const t = lens[i] ? half / lens[i] : 0;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t };
    }
    half -= lens[i];
  }
  return pts[pts.length - 1];
}

function arrowHead(tip: Point, dir: Point, size = 11): string {
  const d = norm(dir);
  const base = add(tip, d, -size);
  const perp = { x: -d.y, y: d.x };
  const l = add(base, perp, size * 0.45);
  const r = add(base, perp, -size * 0.45);
  return `M ${tip.x} ${tip.y} L ${l.x} ${l.y} L ${r.x} ${r.y} Z`;
}

export interface ConnectorGeometry {
  d: string;
  arrows: string[];
  labelAt: Point;
  points: Point[];
}

export function connectorGeometry(
  ends: ResolvedEnds,
  style: LineStyle,
  arrowStart: boolean,
  arrowEnd: boolean,
): ConnectorGeometry {
  const { a, an, b, bn } = ends;
  // Direction the line travels when it arrives at each end.
  let endDir: Point;
  let startDir: Point;
  let pts: Point[];
  let d: string;

  if (style === 'straight') {
    pts = [a, b];
    endDir = { x: b.x - a.x, y: b.y - a.y };
    startDir = { x: a.x - b.x, y: a.y - b.y };
  } else if (style === 'curve') {
    const k = Math.max(40, dist(a, b) * 0.4);
    const c1 = add(a, an, k);
    const c2 = add(b, bn, k);
    pts = Array.from({ length: 21 }, (_, i) => cubicAt(a, c1, c2, b, i / 20));
    endDir = { x: -bn.x, y: -bn.y };
    startDir = { x: -an.x, y: -an.y };
  } else {
    pts = elbowPoints(ends);
    const n = pts.length;
    endDir = { x: pts[n - 1].x - pts[n - 2].x, y: pts[n - 1].y - pts[n - 2].y };
    startDir = { x: pts[0].x - pts[1].x, y: pts[0].y - pts[1].y };
  }

  // Pull the line back under arrowheads so its round cap doesn't poke through the tip.
  const trim = 6;
  const a2 = arrowStart ? add(a, norm(startDir), -trim) : a;
  const b2 = arrowEnd ? add(b, norm(endDir), -trim) : b;

  if (style === 'curve') {
    const k = Math.max(40, dist(a, b) * 0.4);
    const c1 = add(a, an, k);
    const c2 = add(b, bn, k);
    d = `M ${a2.x} ${a2.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b2.x} ${b2.y}`;
  } else {
    const drawn = [a2, ...pts.slice(1, -1), b2];
    d = style === 'straight' ? `M ${a2.x} ${a2.y} L ${b2.x} ${b2.y}` : roundedPolyline(drawn);
  }

  const arrows: string[] = [];
  if (arrowEnd) arrows.push(arrowHead(b, endDir));
  if (arrowStart) arrows.push(arrowHead(a, startDir));
  return { d, arrows, labelAt: midpointAlong(pts), points: pts };
}

export function geometryFor(c: Connector, shapes: Record<string, Shape>): ConnectorGeometry | null {
  const ends = resolveEnds(c.from, c.to, shapes);
  return ends ? connectorGeometry(ends, c.style, c.arrowStart, c.arrowEnd) : null;
}

// ---------- Bounds ----------

export const intersects = (p: Rect, q: Rect) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

export function normRect(p: Point, q: Point): Rect {
  return { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) };
}

export function diagramBounds(doc: Diagram) {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const addPt = (p: Point) => {
    b.minX = Math.min(b.minX, p.x);
    b.minY = Math.min(b.minY, p.y);
    b.maxX = Math.max(b.maxX, p.x);
    b.maxY = Math.max(b.maxY, p.y);
  };
  for (const s of Object.values(doc.shapes)) {
    addPt(s);
    addPt({ x: s.x + s.w, y: s.y + s.h });
  }
  for (const c of Object.values(doc.connectors)) {
    geometryFor(c, doc.shapes)?.points.forEach(addPt);
  }
  if (b.minX === Infinity) return { minX: -400, minY: -300, maxX: 400, maxY: 300 };
  return b;
}

// ---------- Resize ----------

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export function handlePoint(r: Rect, h: Handle): Point {
  const x = h.includes('w') ? r.x : h.includes('e') ? r.x + r.w : r.x + r.w / 2;
  const y = h.includes('n') ? r.y : h.includes('s') ? r.y + r.h : r.y + r.h / 2;
  return { x, y };
}

export function resizeRect(orig: Rect, h: Handle, p: Point, keepRatio: boolean, doSnap: boolean): Rect {
  const MIN = 20;
  const sv = (v: number) => (doSnap ? snap(v) : v);
  let { x: x1, y: y1 } = orig;
  let x2 = orig.x + orig.w;
  let y2 = orig.y + orig.h;
  if (h.includes('w')) x1 = Math.min(sv(p.x), x2 - MIN);
  if (h.includes('e')) x2 = Math.max(sv(p.x), x1 + MIN);
  if (h.includes('n')) y1 = Math.min(sv(p.y), y2 - MIN);
  if (h.includes('s')) y2 = Math.max(sv(p.y), y1 + MIN);
  let w = x2 - x1;
  let hh = y2 - y1;
  if (keepRatio && h.length === 2) {
    const ratio = orig.w / orig.h;
    if (w / hh > ratio) w = hh * ratio;
    else hh = w / ratio;
    if (h.includes('w')) x1 = x2 - w;
    if (h.includes('n')) y1 = y2 - hh;
  }
  return { x: x1, y: y1, w, h: hh };
}

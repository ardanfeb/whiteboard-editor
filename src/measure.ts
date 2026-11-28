export const FONT_FAMILY =
  '"Outfit", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export interface NodeStyle {
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  padX: number;
  padY: number;
  maxTextWidth: number;
  minWidth: number;
  radius: number;
  border: number;
}

const STYLES: NodeStyle[] = [
  { fontSize: 20, fontWeight: 700, lineHeight: 28, padX: 22, padY: 14, maxTextWidth: 280, minWidth: 120, radius: 14, border: 0 },
  { fontSize: 16, fontWeight: 600, lineHeight: 22, padX: 16, padY: 10, maxTextWidth: 240, minWidth: 64, radius: 10, border: 2 },
  { fontSize: 14, fontWeight: 500, lineHeight: 20, padX: 12, padY: 7, maxTextWidth: 220, minWidth: 48, radius: 8, border: 1.5 },
];

export const styleForDepth = (depth: number): NodeStyle => STYLES[Math.min(depth, 2)];
export const fontString = (s: NodeStyle) => `${s.fontWeight} ${s.fontSize}px ${FONT_FAMILY}`;

/** Extra room so DOM/textarea wrapping never disagrees with canvas measurement. */
const SLACK = 4;

let ctx: CanvasRenderingContext2D | null = null;
function getCtx() {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d')!;
  return ctx;
}

export function wrapText(text: string, font: string, maxWidth: number): string[] {
  const c = getCtx();
  c.font = font;
  const fits = (s: string) => c.measureText(s).width <= maxWidth;
  const out: string[] = [];

  for (const para of text.split('\n')) {
    let line = '';
    for (const token of para.split(/(\s+)/)) {
      if (!token) continue;
      if (fits(line + token)) {
        line += token;
        continue;
      }
      if (/^\s+$/.test(token)) {
        out.push(line);
        line = '';
        continue;
      }
      if (line) out.push(line.trimEnd());
      line = '';
      if (fits(token)) {
        line = token;
        continue;
      }
      // A single word wider than the box: break it by character.
      for (const ch of token) {
        if (line && !fits(line + ch)) {
          out.push(line);
          line = ch;
        } else line += ch;
      }
    }
    out.push(line);
  }
  return out;
}

export interface Measured {
  width: number;
  height: number;
  lines: string[];
}

const cache = new Map<string, Measured>();

/** Call after web fonts finish loading: cached sizes were measured with a fallback font. */
export const clearMeasureCache = () => cache.clear();

export function measureNode(text: string, depth: number): Measured {
  const d = Math.min(depth, 2);
  const key = `${d}\u0000${text}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const s = styleForDepth(d);
  const font = fontString(s);
  const lines = wrapText(text, font, s.maxTextWidth);
  const c = getCtx();
  c.font = font;
  const textWidth = Math.max(0, ...lines.map((l) => c.measureText(l).width));
  const m: Measured = {
    width: Math.max(s.minWidth, Math.ceil(textWidth) + SLACK + s.padX * 2),
    height: lines.length * s.lineHeight + s.padY * 2,
    lines,
  };
  if (cache.size > 5000) cache.clear();
  cache.set(key, m);
  return m;
}

export function textWidth(text: string, font: string): number {
  const c = getCtx();
  c.font = font;
  return Math.max(0, ...text.split('\n').map((l) => c.measureText(l).width));
}

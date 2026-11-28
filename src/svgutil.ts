export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

/** Blend hex color `a` toward `b`; t = weight of `a`. */
export function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v * t + pb[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
}

export function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fileBase = (title: string, fallback: string) =>
  title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || fallback;

const FONT_CSS_URL = 'https://fonts.googleapis.com/css2?family=Outfit:wght@400..700&display=swap';
let fontCss: Promise<string> | null = null;

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

/** Outfit @font-face rules with the font files inlined, so exported SVG/PNG keep the font. */
function embeddedFontCss(): Promise<string> {
  fontCss ??= (async () => {
    const css = await (await fetch(FONT_CSS_URL)).text();
    const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
    const inlined = await Promise.all(urls.map(async (u) => [u, await toDataUrl(await (await fetch(u)).blob())] as const));
    return inlined.reduce((acc, [u, data]) => acc.split(u).join(data), css);
  })().catch(() => {
    fontCss = null; // offline: retry next time, export falls back to system fonts
    return '';
  });
  return fontCss;
}

/** Inserts the embedded web font right after the opening <svg> tag. */
export async function withEmbeddedFont(svg: string): Promise<string> {
  const css = await embeddedFontCss();
  if (!css) return svg;
  const i = svg.indexOf('>') + 1;
  return `${svg.slice(0, i)}<defs><style>${css}</style></defs>${svg.slice(i)}`;
}

/** Rasterize an SVG string to a PNG blob (2x, capped for very large drawings). */
export async function svgToPng(svg: string, width: number, height: number): Promise<Blob | null> {
  const scale = Math.min(2, 16000 / Math.max(width, height));
  const url = URL.createObjectURL(new Blob([await withEmbeddedFont(svg)], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type ExportFormat = 'png' | 'svg' | 'json';

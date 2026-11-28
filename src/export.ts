import { computeLayout, edgePath } from './layout';
import { FONT_FAMILY, styleForDepth } from './measure';
import { download, esc, fileBase, mix, svgToPng, withEmbeddedFont } from './svgutil';
import type { MindMap } from './types';

export function mapToSVG(map: MindMap) {
  const layout = computeLayout(map);
  const pad = 48;
  const b = layout.bounds;
  const width = Math.ceil(b.maxX - b.minX + pad * 2);
  const height = Math.ceil(b.maxY - b.minY + pad * 2);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<g transform="translate(${pad - b.minX} ${pad - b.minY})">`,
  ];

  for (const id of layout.order) {
    const n = layout.nodes.get(id)!;
    if (!n.parentId) continue;
    const p = layout.nodes.get(n.parentId)!;
    out.push(
      `<path d="${edgePath(p, n)}" fill="none" stroke="${n.color}" stroke-width="${n.depth === 1 ? 3 : 2}" stroke-linecap="round"/>`,
    );
  }

  for (const id of layout.order) {
    const n = layout.nodes.get(id)!;
    const s = styleForDepth(n.depth);
    const fill = n.depth === 0 ? '#1e293b' : n.depth === 1 ? mix(n.color, '#ffffff', 0.16) : '#ffffff';
    const stroke = n.depth === 0 ? 'none' : n.depth === 1 ? n.color : mix(n.color, '#ffffff', 0.55);
    const textColor = n.depth === 0 ? '#ffffff' : '#18181b';
    const h = s.border / 2;
    out.push(
      `<rect x="${n.x + h}" y="${n.y + h}" width="${n.w - s.border}" height="${n.h - s.border}" rx="${s.radius}" fill="${fill}" stroke="${stroke}" stroke-width="${s.border}"/>`,
    );
    n.lines.forEach((line, i) => {
      const y = n.y + s.padY + i * s.lineHeight + s.lineHeight / 2;
      out.push(
        `<text x="${n.x + n.w / 2}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="${esc(FONT_FAMILY)}" font-size="${s.fontSize}" font-weight="${s.fontWeight}" fill="${textColor}" xml:space="preserve">${esc(line)}</text>`,
      );
    });
  }

  out.push('</g></svg>');
  return { svg: out.join('\n'), width, height };
}

const base = (map: MindMap) => fileBase(map.title, 'mindmap');

export function exportJSON(map: MindMap) {
  download(`${base(map)}.json`, new Blob([JSON.stringify(map, null, 2)], { type: 'application/json' }));
}

export async function exportSVG(map: MindMap) {
  download(`${base(map)}.svg`, new Blob([await withEmbeddedFont(mapToSVG(map).svg)], { type: 'image/svg+xml' }));
}

export async function exportPNG(map: MindMap) {
  const { svg, width, height } = mapToSVG(map);
  const blob = await svgToPng(svg, width, height);
  if (blob) download(`${base(map)}.png`, blob);
}

import { FONT_FAMILY } from '../measure';
import { download, esc, fileBase, mix, svgToPng, withEmbeddedFont, type ExportFormat } from '../svgutil';
import { LABEL_STYLE, TEXT_STYLE, diagramBounds, geometryFor, outlinePath, shapeLines, shapePaint, textBox } from './geometry';
import type { Diagram } from './types';

export function diagramToSVG(doc: Diagram) {
  const pad = 40;
  const b = diagramBounds(doc);
  const width = Math.ceil(b.maxX - b.minX + pad * 2);
  const height = Math.ceil(b.maxY - b.minY + pad * 2);
  const font = esc(FONT_FAMILY);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs><filter id="sticky-shadow" x="-10%" y="-10%" width="130%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity="0.15"/></filter></defs>`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<g transform="translate(${pad - b.minX} ${pad - b.minY})">`,
  ];

  for (const id of doc.order) {
    const s = doc.shapes[id];
    const paint = shapePaint(s, '#ffffff', mix);
    const filter = s.kind === 'sticky' ? ' filter="url(#sticky-shadow)"' : '';
    out.push(`<path d="${outlinePath(s)}" fill="${paint.fill}" stroke="${paint.stroke}" stroke-width="2"${filter}/>`);
    const box = textBox(s);
    const lines = shapeLines(s);
    const top = box.y + box.h / 2 - (lines.length * TEXT_STYLE.lineHeight) / 2;
    lines.forEach((line, i) => {
      out.push(
        `<text x="${box.x + box.w / 2}" y="${top + i * TEXT_STYLE.lineHeight + TEXT_STYLE.lineHeight / 2}" text-anchor="middle" dominant-baseline="central" font-family="${font}" font-size="${TEXT_STYLE.fontSize}" font-weight="${TEXT_STYLE.fontWeight}" fill="#18181b" xml:space="preserve">${esc(line)}</text>`,
      );
    });
  }

  for (const c of Object.values(doc.connectors)) {
    const g = geometryFor(c, doc.shapes);
    if (!g) continue;
    out.push(`<path d="${g.d}" fill="none" stroke="${c.color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
    for (const a of g.arrows) out.push(`<path d="${a}" fill="${c.color}"/>`);
    if (c.label) {
      const lines = c.label.split('\n');
      const lh = LABEL_STYLE.lineHeight;
      const w = Math.max(...lines.map((l) => l.length)) * LABEL_STYLE.fontSize * 0.6 + 12;
      const h = lines.length * lh + 4;
      out.push(`<rect x="${g.labelAt.x - w / 2}" y="${g.labelAt.y - h / 2}" width="${w}" height="${h}" rx="4" fill="#ffffff"/>`);
      lines.forEach((line, i) => {
        out.push(
          `<text x="${g.labelAt.x}" y="${g.labelAt.y - (lines.length * lh) / 2 + i * lh + lh / 2}" text-anchor="middle" dominant-baseline="central" font-family="${font}" font-size="${LABEL_STYLE.fontSize}" font-weight="${LABEL_STYLE.fontWeight}" fill="#3f3f46" xml:space="preserve">${esc(line)}</text>`,
        );
      });
    }
  }

  out.push('</g></svg>');
  return { svg: out.join('\n'), width, height };
}

export async function exportDiagram(doc: Diagram, format: ExportFormat) {
  const base = fileBase(doc.title, 'diagram');
  if (format === 'json') {
    download(`${base}.json`, new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
    return;
  }
  const { svg, width, height } = diagramToSVG(doc);
  if (format === 'svg') {
    download(`${base}.svg`, new Blob([await withEmbeddedFont(svg)], { type: 'image/svg+xml' }));
    return;
  }
  const blob = await svgToPng(svg, width, height);
  if (blob) download(`${base}.png`, blob);
}

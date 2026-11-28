import { fitDiagram } from './diagram/actions';
import { sanitizeDiagram, useDiagram } from './diagram/store';
import { fitView } from './actions';
import { useMode } from './mode';
import { sanitizeMap, useEditor } from './store';

/** Opens a JSON export of either kind and switches to the matching mode. */
export async function importFile(file: File) {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    raw = null;
  }
  const diagram = sanitizeDiagram(raw);
  if (diagram) {
    useDiagram.getState().loadDoc(diagram);
    useMode.getState().setMode('diagram');
    requestAnimationFrame(fitDiagram);
    return;
  }
  const map = sanitizeMap(raw);
  if (map) {
    useEditor.getState().loadMap(map);
    useMode.getState().setMode('mindmap');
    requestAnimationFrame(fitView);
    return;
  }
  alert('File tidak valid. Pilih file JSON hasil ekspor Benak.');
}

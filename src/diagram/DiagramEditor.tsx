import { HelpDialog, Swatches, TopBar, ZoomBar } from '../components/Common';
import { IconButton, type IconName } from '../components/Icon';
import { fitDiagram, resetDiagramZoom, zoomDiagram } from './actions';
import { DiagramCanvas } from './DiagramCanvas';
import { exportDiagram } from './export';
import { SHAPE_COLORS } from './geometry';
import { useDiagramKeyboard } from './keyboard';
import { useDiagram, type Tool } from './store';
import type { LineStyle, ShapeKind } from './types';

const st = useDiagram.getState;

export function DiagramEditor() {
  useDiagramKeyboard();
  const title = useDiagram((s) => s.doc.title);
  const canUndo = useDiagram((s) => s.past.length > 0);
  const canRedo = useDiagram((s) => s.future.length > 0);
  const hasSel = useDiagram((s) => s.selection.shapes.length + s.selection.connectors.length > 0);
  const zoom = useDiagram((s) => s.viewport.zoom);
  const showHelp = useDiagram((s) => s.showHelp);
  const empty = useDiagram((s) => s.doc.order.length === 0 && Object.keys(s.doc.connectors).length === 0);

  return (
    <>
      <DiagramCanvas />
      <TopBar
        title={title}
        onTitle={(t) => st().setTitle(t)}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={() => st().undo()}
        onRedo={() => st().redo()}
        actions={
          <>
            <IconButton icon="trash" label="Hapus (Delete)" disabled={!hasSel} onClick={() => st().deleteSelection()} />
          </>
        }
        onNew={() => {
          st().newDoc();
          requestAnimationFrame(fitDiagram);
        }}
        onExport={(f) => {
          st().commitEdit();
          void exportDiagram(st().doc, f);
        }}
        onHelp={() => st().toggleHelp()}
      />
      <ToolBar />
      <ContextBar />
      <ZoomBar zoom={zoom} onZoom={zoomDiagram} onReset={resetDiagramZoom} onFit={fitDiagram} />
      {empty && (
        <div className="empty-hint">
          Pilih bentuk di toolbar kiri, atau <b>klik ganda</b> di kanvas untuk membuat kotak.
        </div>
      )}
      <div className="hint">
        <kbd>R</kbd> kotak · <kbd>O</kbd> elips · <kbd>D</kbd> diamond · <kbd>L</kbd> garis · <kbd>Spasi</kbd>+seret geser · <kbd>?</kbd> bantuan
      </div>
      <HelpDialog open={showHelp} onClose={() => st().toggleHelp(false)} shortcuts={SHORTCUTS} />
    </>
  );
}

const TOOLS: { tool: Tool; icon: IconName; label: string }[] = [
  { tool: 'select', icon: 'cursor', label: 'Pilih (V)' },
  { tool: 'hand', icon: 'hand', label: 'Geser kanvas (H)' },
  { tool: 'rect', icon: 'rect', label: 'Kotak (R)' },
  { tool: 'rounded', icon: 'rounded', label: 'Kotak bulat (U)' },
  { tool: 'ellipse', icon: 'ellipse', label: 'Elips (O)' },
  { tool: 'diamond', icon: 'diamond', label: 'Keputusan / diamond (D)' },
  { tool: 'sticky', icon: 'sticky', label: 'Catatan tempel (S)' },
  { tool: 'text', icon: 'text', label: 'Teks (T)' },
  { tool: 'connector', icon: 'connector', label: 'Garis penghubung (L)' },
];

function ToolBar() {
  const tool = useDiagram((s) => s.tool);
  return (
    <div className="panel toolbar" role="toolbar" aria-label="Alat diagram" aria-orientation="vertical">
      {TOOLS.map((t, i) => (
        <div key={t.tool} className="tool-slot">
          {(i === 2 || i === 8) && <div className="hdivider" />}
          <IconButton icon={t.icon} label={t.label} active={tool === t.tool} onClick={() => st().setTool(t.tool)} />
        </div>
      ))}
    </div>
  );
}

const KINDS: { kind: ShapeKind; icon: IconName; label: string }[] = [
  { kind: 'rect', icon: 'rect', label: 'Kotak' },
  { kind: 'rounded', icon: 'rounded', label: 'Kotak bulat' },
  { kind: 'ellipse', icon: 'ellipse', label: 'Elips' },
  { kind: 'diamond', icon: 'diamond', label: 'Diamond' },
  { kind: 'sticky', icon: 'sticky', label: 'Catatan tempel' },
];

const LINES: { style: LineStyle; icon: IconName; label: string }[] = [
  { style: 'elbow', icon: 'elbow', label: 'Siku' },
  { style: 'curve', icon: 'curve', label: 'Lengkung' },
  { style: 'straight', icon: 'straight', label: 'Lurus' },
];

function ContextBar() {
  const doc = useDiagram((s) => s.doc);
  const selection = useDiagram((s) => s.selection);
  const editing = useDiagram((s) => !!s.editing);
  const busy = useDiagram((s) => !!s.gestureBase);
  if (editing || busy) return null;

  const shapes = selection.shapes.map((id) => doc.shapes[id]).filter(Boolean);
  const conns = selection.connectors.map((id) => doc.connectors[id]).filter(Boolean);
  if (!shapes.length && !conns.length) return null;

  const same = <T,>(xs: T[]) => (xs.length && xs.every((x) => x === xs[0]) ? xs[0] : undefined);
  const color = same([...shapes.map((s) => s.color), ...conns.map((c) => c.color)]);
  const kind = same(shapes.map((s) => s.kind));
  const style = same(conns.map((c) => c.style));
  const setColor = (c: string) => {
    if (shapes.length) st().updateShapes(selection.shapes, { color: c });
    if (conns.length) st().updateConnectors(selection.connectors, { color: c });
  };

  return (
    <div className="panel selection-bar">
      {shapes.length > 0 && (
        <>
          {KINDS.map((k) => (
            <IconButton
              key={k.kind}
              icon={k.icon}
              label={k.label}
              active={kind === k.kind}
              onClick={() => st().updateShapes(selection.shapes, { kind: k.kind })}
            />
          ))}
          <div className="divider" />
        </>
      )}
      {conns.length > 0 && (
        <>
          {LINES.map((l) => (
            <IconButton
              key={l.style}
              icon={l.icon}
              label={`Garis ${l.label.toLowerCase()}`}
              active={style === l.style}
              onClick={() => st().updateConnectors(selection.connectors, { style: l.style })}
            />
          ))}
          <IconButton
            icon="arrowStart"
            label="Panah di awal"
            active={conns.every((c) => c.arrowStart)}
            onClick={() => st().updateConnectors(selection.connectors, { arrowStart: !conns.every((c) => c.arrowStart) })}
          />
          <IconButton
            icon="arrowEnd"
            label="Panah di akhir"
            active={conns.every((c) => c.arrowEnd)}
            onClick={() => st().updateConnectors(selection.connectors, { arrowEnd: !conns.every((c) => c.arrowEnd) })}
          />
          <div className="divider" />
        </>
      )}
      <Swatches value={color} colors={SHAPE_COLORS} onPick={setColor} />
      {shapes.length > 0 && (
        <>
          <div className="divider" />
          <IconButton icon="front" label="Bawa ke depan ( ] )" onClick={() => st().reorderSelection('front')} />
          <IconButton icon="back" label="Kirim ke belakang ( [ )" onClick={() => st().reorderSelection('back')} />
        </>
      )}
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ['V / H', 'Alat pilih / geser kanvas'],
  ['R / U / O / D', 'Kotak / kotak bulat / elips / diamond'],
  ['S / T / L', 'Catatan / teks / garis'],
  ['Klik ganda kanvas', 'Buat kotak baru'],
  ['Klik titik biru di sisi bentuk', 'Tambah bentuk tersambung'],
  ['Seret titik biru', 'Tarik garis ke bentuk lain'],
  ['Ketik / Enter / klik ganda', 'Edit teks bentuk atau label garis'],
  ['Shift + klik / seret area', 'Pilih banyak'],
  ['Ctrl + A', 'Pilih semua'],
  ['Ctrl + C / X / V / D', 'Salin / potong / tempel / duplikat'],
  ['Panah (+ Shift)', 'Geser 1px (20px)'],
  ['Alt saat menyeret', 'Matikan snap ke grid'],
  ['Shift saat resize', 'Kunci rasio'],
  ['] / [', 'Ke depan / ke belakang'],
  ['Delete', 'Hapus pilihan'],
  ['Ctrl + Z / Ctrl + Shift + Z', 'Urungkan / ulangi'],
  ['Spasi + seret, scroll', 'Geser tampilan'],
  ['Ctrl + scroll', 'Zoom'],
  ['Shift + 1', 'Muat ke layar'],
];

import { fitView, resetZoom, zoomBy } from '../actions';
import { exportJSON, exportPNG, exportSVG } from '../export';
import { useKeyboard } from '../keyboard';
import { BRANCH_COLORS } from '../layout';
import { useEditor } from '../store';
import { Canvas } from './Canvas';
import { HelpDialog, Swatches, TopBar, ZoomBar } from './Common';
import { Icon, IconButton } from './Icon';

const st = useEditor.getState;

export function MindMapEditor() {
  useKeyboard();
  const title = useEditor((s) => s.map.title);
  const rootId = useEditor((s) => s.map.rootId);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const selectedId = useEditor((s) => s.selectedId);
  const zoom = useEditor((s) => s.viewport.zoom);
  const showHelp = useEditor((s) => s.showHelp);

  return (
    <>
      <Canvas />
      <TopBar
        title={title}
        onTitle={(t) => st().setTitle(t)}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={() => st().undo()}
        onRedo={() => st().redo()}
        actions={
          <>
            <IconButton icon="child" label="Tambah anak (Tab)" disabled={!selectedId} onClick={() => st().addChild()} />
            <IconButton icon="sibling" label="Tambah saudara (Enter)" disabled={!selectedId} onClick={() => st().addSibling()} />
            <IconButton
              icon="trash"
              label="Hapus (Delete)"
              disabled={!selectedId || selectedId === rootId}
              onClick={() => st().deleteNode()}
            />
          </>
        }
        onNew={() => {
          st().newMap();
          requestAnimationFrame(fitView);
        }}
        onExport={(f) => {
          st().commitEdit();
          const map = st().map;
          void (f === 'png' ? exportPNG(map) : f === 'svg' ? exportSVG(map) : exportJSON(map));
        }}
        onHelp={() => st().toggleHelp()}
      />
      <SelectionBar />
      <ZoomBar zoom={zoom} onZoom={zoomBy} onReset={resetZoom} onFit={fitView} />
      <div className="hint">
        <kbd>Tab</kbd> anak · <kbd>Enter</kbd> saudara · <kbd>Spasi</kbd> lipat · <kbd>?</kbd> bantuan
      </div>
      <HelpDialog open={showHelp} onClose={() => st().toggleHelp(false)} shortcuts={SHORTCUTS} />
    </>
  );
}

function SelectionBar() {
  const node = useEditor((s) => (s.selectedId ? s.map.nodes[s.selectedId] : undefined));
  const isRoot = useEditor((s) => s.selectedId === s.map.rootId);
  const editing = useEditor((s) => !!s.editing);
  if (!node || isRoot || editing) return null;

  return (
    <div className="panel selection-bar">
      <button
        className={`swatch auto${!node.color ? ' active' : ''}`}
        title="Warna otomatis"
        aria-label="Warna otomatis"
        onClick={() => st().setColor(node.id, undefined)}
      >
        <Icon name="reset" size={14} />
      </button>
      <Swatches value={node.color} colors={BRANCH_COLORS} onPick={(c) => st().setColor(node.id, c)} />
      {node.children.length > 0 && (
        <>
          <div className="divider" />
          <IconButton
            icon={node.collapsed ? 'expand' : 'collapse'}
            label={node.collapsed ? 'Buka cabang (Spasi)' : 'Lipat cabang (Spasi)'}
            onClick={() => st().toggleCollapse(node.id)}
          />
        </>
      )}
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ['Tab', 'Tambah anak'],
  ['Enter', 'Tambah saudara di bawah'],
  ['Shift + Enter', 'Tambah saudara di atas'],
  ['Ketik / F2 / klik ganda', 'Edit teks'],
  ['Shift + Enter (saat edit)', 'Baris baru'],
  ['Enter / Esc (saat edit)', 'Selesai edit'],
  ['← ↑ → ↓', 'Pindah antar node'],
  ['Alt + ↑ / ↓', 'Ubah urutan'],
  ['Spasi', 'Lipat / buka cabang'],
  ['Delete', 'Hapus node + cabangnya'],
  ['Seret node', 'Pindahkan ke induk lain'],
  ['Ctrl + Z / Ctrl + Shift + Z', 'Urungkan / ulangi'],
  ['Scroll / seret kanvas', 'Geser tampilan'],
  ['Ctrl + scroll', 'Zoom'],
  ['Shift + 1', 'Muat ke layar'],
];

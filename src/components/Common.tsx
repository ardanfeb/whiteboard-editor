import { useEffect, useRef, useState, type ReactNode } from 'react';
import { importFile } from '../importFile';
import { useMode, type Mode } from '../mode';
import { useTheme, type Theme } from '../theme';
import type { ExportFormat } from '../svgutil';
import { Icon, IconButton, Logo } from './Icon';

interface TopBarProps {
  title: string;
  onTitle: (t: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Mode-specific buttons shown after undo/redo. */
  actions?: ReactNode;
  onNew: () => void;
  onExport: (f: ExportFormat) => void;
  onHelp: () => void;
}

export function TopBar(p: TopBarProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menuOpen]);

  const runExport = (f: ExportFormat) => {
    setMenuOpen(false);
    p.onExport(f);
  };

  return (
    <>
      <div className="panel topbar left">
        <div className="brand">
          <Logo />
          <span>Benak</span>
        </div>
        <div className="divider" />
        <input
          className="title-input"
          value={p.title}
          placeholder="Tanpa judul"
          aria-label="Judul"
          onChange={(e) => p.onTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
          }}
        />
        <div className="divider" />
        <IconButton icon="undo" label="Urungkan (Ctrl+Z)" disabled={!p.canUndo} onClick={p.onUndo} />
        <IconButton icon="redo" label="Ulangi (Ctrl+Shift+Z)" disabled={!p.canRedo} onClick={p.onRedo} />
        {p.actions && <div className="divider" />}
        {p.actions}
      </div>

      <div className="panel topbar right">
        <ModeSwitch />
        <div className="divider" />
        <IconButton icon="file" label="Dokumen baru" onClick={p.onNew} />
        <IconButton icon="upload" label="Impor JSON" onClick={() => fileRef.current?.click()} />
        <div className="menu-wrap" ref={menuRef}>
          <button className="text-btn" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            <Icon name="download" />
            <span className="hide-narrow">Ekspor</span>
            <Icon name="chevron" size={14} />
          </button>
          {menuOpen && (
            <div className="menu" role="menu">
              <button role="menuitem" onClick={() => runExport('png')}>
                Gambar PNG
              </button>
              <button role="menuitem" onClick={() => runExport('svg')}>
                Vektor SVG
              </button>
              <button role="menuitem" onClick={() => runExport('json')}>
                Data JSON
              </button>
            </div>
          )}
        </div>
        <ThemeToggle />
        <IconButton icon="help" label="Pintasan keyboard (?)" onClick={p.onHelp} />
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
      </div>
    </>
  );
}

const MODES: { id: Mode; label: string; icon: 'mindmap' | 'diagram' }[] = [
  { id: 'mindmap', label: 'Mind map', icon: 'mindmap' },
  { id: 'diagram', label: 'Diagram', icon: 'diagram' },
];

export function ModeSwitch() {
  const mode = useMode((s) => s.mode);
  const setMode = useMode((s) => s.setMode);
  return (
    <div className="segmented" role="tablist" aria-label="Mode editor">
      {MODES.map((m) => (
        <button
          key={m.id}
          role="tab"
          aria-selected={mode === m.id}
          className={mode === m.id ? 'active' : ''}
          title={m.label}
          onClick={() => setMode(m.id)}
        >
          <Icon name={m.icon} size={16} />
          <span className="hide-narrow">{m.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ZoomBar({
  zoom,
  onZoom,
  onReset,
  onFit,
}: {
  zoom: number;
  onZoom: (factor: number) => void;
  onReset: () => void;
  onFit: () => void;
}) {
  return (
    <div className="panel zoom">
      <IconButton icon="minus" label="Perkecil (Ctrl+-)" onClick={() => onZoom(1 / 1.2)} />
      <button className="text-btn zoom-value" title="Reset ke 100% (Ctrl+0)" onClick={onReset}>
        {Math.round(zoom * 100)}%
      </button>
      <IconButton icon="plus" label="Perbesar (Ctrl+=)" onClick={() => onZoom(1.2)} />
      <div className="divider" />
      <IconButton icon="fit" label="Muat ke layar (Shift+1)" onClick={onFit} />
    </div>
  );
}

export function HelpDialog({ open, onClose, shortcuts }: { open: boolean; onClose: () => void; shortcuts: [string, string][] }) {
  if (!open) return null;
  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel help" role="dialog" aria-label="Pintasan keyboard">
        <div className="help-head">
          <h2>Pintasan keyboard</h2>
          <IconButton icon="close" label="Tutup" onClick={onClose} />
        </div>
        <dl>
          {shortcuts.map(([k, v]) => (
            <div key={k} className="row">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function Swatches({ value, colors, onPick }: { value: string | undefined; colors: string[]; onPick: (c: string) => void }) {
  return (
    <>
      {colors.map((c) => (
        <button
          key={c}
          className={`swatch${value === c ? ' active' : ''}`}
          style={{ background: c }}
          title={c}
          aria-label={`Warna ${c}`}
          onClick={() => onPick(c)}
        />
      ))}
    </>
  );
}

const THEMES: { id: Theme; icon: 'sun' | 'moon' | 'monitor'; label: string }[] = [
  { id: 'light', icon: 'sun', label: 'Tema terang' },
  { id: 'dark', icon: 'moon', label: 'Tema gelap' },
  { id: 'system', icon: 'monitor', label: 'Ikuti tema sistem' },
];

/** Cycles light → dark → system. */
export function ThemeToggle() {
  const theme = useTheme((s) => s.theme);
  const setTheme = useTheme((s) => s.setTheme);
  const i = THEMES.findIndex((t) => t.id === theme);
  const cur = THEMES[i];
  const next = THEMES[(i + 1) % THEMES.length];
  return <IconButton icon={cur.icon} label={`${cur.label} — klik untuk: ${next.label.toLowerCase()}`} onClick={() => setTheme(next.id)} />;
}

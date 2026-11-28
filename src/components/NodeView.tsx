import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { LayoutNode } from '../layout';
import { styleForDepth } from '../measure';
import { useEditor, type EditingState } from '../store';

interface Props {
  n: LayoutNode;
  selected: boolean;
  editing: EditingState | null;
  dropTarget: boolean;
  dragging: boolean;
}

export const NodeView = memo(function NodeView({ n, selected, editing, dropTarget, dragging }: Props) {
  const s = styleForDepth(n.depth);
  const outer = n.side === 'left' ? 'left' : 'right';
  const cls = [
    'node',
    `depth-${Math.min(n.depth, 2)}`,
    selected && 'selected',
    dropTarget && 'drop-target',
    dragging && 'dragging',
  ]
    .filter(Boolean)
    .join(' ');

  const style = {
    left: n.x,
    top: n.y,
    width: n.w,
    height: n.h,
    '--c': n.color,
    fontSize: s.fontSize,
    fontWeight: s.fontWeight,
    lineHeight: `${s.lineHeight}px`,
    padding: `${s.padY - s.border}px ${s.padX - s.border}px`,
    borderRadius: s.radius,
    borderWidth: s.border,
  } as CSSProperties;

  return (
    <div className={cls} data-node-id={n.id} style={style} onDoubleClick={() => useEditor.getState().startEdit(n.id)}>
      {editing ? (
        <NodeEditor editing={editing} />
      ) : (
        n.lines.map((line, i) => (
          <div key={i} className="line">
            {line || ' '}
          </div>
        ))
      )}

      {n.hasChildren && n.depth > 0 && (
        <button
          className={`node-btn toggle ${outer}${n.collapsed ? ' collapsed' : ''}`}
          title={n.collapsed ? 'Buka cabang (Spasi)' : 'Lipat cabang (Spasi)'}
          onClick={() => useEditor.getState().toggleCollapse(n.id)}
        >
          {n.collapsed ? n.hiddenCount : '−'}
        </button>
      )}

      {selected && !editing && !n.hasChildren && (
        <button className={`node-btn add ${outer}`} title="Tambah anak (Tab)" onClick={() => useEditor.getState().addChild(n.id)}>
          +
        </button>
      )}
    </div>
  );
});

function NodeEditor({ editing }: { editing: EditingState }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { id, caret } = editing;

  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus({ preventScroll: true });
    if (caret === 'select') t.select();
    else t.setSelectionRange(t.value.length, t.value.length);
  }, [id, caret]);

  return (
    <textarea
      ref={ref}
      className="node-editor"
      value={editing.text}
      rows={1}
      spellCheck={false}
      placeholder="Ketik…"
      onChange={(e) => useEditor.getState().updateEdit(e.target.value)}
      onBlur={() => {
        const st = useEditor.getState();
        if (st.editing?.id === id) st.commitEdit();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        const st = useEditor.getState();
        if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
          e.preventDefault();
          st.commitEdit();
        } else if (e.key === 'Tab') {
          e.preventDefault();
          st.commitEdit();
          if (e.shiftKey) st.addSibling(id);
          else st.addChild(id);
        }
      }}
    />
  );
}

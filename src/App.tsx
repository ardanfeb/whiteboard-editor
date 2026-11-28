import { MindMapEditor } from './components/Panels';
import { DiagramEditor } from './diagram/DiagramEditor';
import { useMode } from './mode';

export default function App() {
  const mode = useMode((s) => s.mode);
  return <div className="app">{mode === 'diagram' ? <DiagramEditor key="diagram" /> : <MindMapEditor key="mindmap" />}</div>;
}

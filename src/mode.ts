import { create } from 'zustand';

export type Mode = 'mindmap' | 'diagram';
const KEY = 'benak:mode';

function initial(): Mode {
  try {
    return localStorage.getItem(KEY) === 'diagram' ? 'diagram' : 'mindmap';
  } catch {
    return 'mindmap';
  }
}

export const useMode = create<{ mode: Mode; setMode: (m: Mode) => void }>()((set) => ({
  mode: initial(),
  setMode: (mode) => {
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* ignore */
    }
    set({ mode });
  },
}));

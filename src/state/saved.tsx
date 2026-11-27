import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

// Local saved/done state until lists sync to Supabase.
type SavedValue = {
  saved: Set<string>;
  done: Set<string>;
  toggleSaved: (itemId: string) => void;
  toggleDone: (itemId: string) => void;
};

const SavedContext = createContext<SavedValue | null>(null);

function toggle(set: Set<string>, id: string) {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function SavedProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState(new Set(['ramayan', 'panchayat', 'dune2', 'atomic', 'sapiens', 'eldenring', 'taj', 'kyoto']));
  const [done, setDone] = useState(new Set<string>());
  const toggleSaved = useCallback((id: string) => setSaved((s) => toggle(s, id)), []);
  const toggleDone = useCallback((id: string) => setDone((s) => toggle(s, id)), []);
  const value = useMemo(() => ({ saved, done, toggleSaved, toggleDone }), [saved, done, toggleSaved, toggleDone]);
  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}

export function useSaved() {
  const v = useContext(SavedContext);
  if (!v) throw new Error('useSaved must be used inside SavedProvider');
  return v;
}

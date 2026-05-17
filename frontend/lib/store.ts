import { create } from "zustand";
import { Module, Edge } from "./api";

interface GraphStore {
  modules: Module[];
  edges: Edge[];
  searchQuery: string;
  renamingId: string | null;
  setModules: (modules: Module[]) => void;
  setEdges: (edges: Edge[]) => void;
  setSearchQuery: (q: string) => void;
  setRenamingId: (id: string | null) => void;
  addModule: (m: Module) => void;
  updateModule: (id: string, data: Partial<Module>) => void;
  removeModule: (id: string) => void;
  addEdge: (e: Edge) => void;
  removeEdge: (id: string) => void;
}

export const useGraphStore = create<GraphStore>((set) => ({
  modules: [],
  edges: [],
  searchQuery: "",
  renamingId: null,
  setModules: (modules) => set({ modules }),
  setEdges: (edges) => set({ edges }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setRenamingId: (renamingId) => set({ renamingId }),
  addModule: (m) => set((s) => ({ modules: [...s.modules, m] })),
  updateModule: (id, data) =>
    set((s) => ({
      modules: s.modules.map((m) => (m.id === id ? { ...m, ...data } : m)),
    })),
  removeModule: (id) =>
    set((s) => {
      // Collect all descendants recursively
      const toRemove = new Set<string>([id]);
      let changed = true;
      while (changed) {
        changed = false;
        s.modules.forEach((m) => {
          if (m.parent_id && toRemove.has(m.parent_id) && !toRemove.has(m.id)) {
            toRemove.add(m.id);
            changed = true;
          }
        });
      }
      return {
        modules: s.modules.filter((m) => !toRemove.has(m.id)),
        edges: s.edges.filter(
          (e) => !toRemove.has(e.source_id) && !toRemove.has(e.target_id)
        ),
      };
    }),
  addEdge: (e) => set((s) => ({ edges: [...s.edges, e] })),
  removeEdge: (id) =>
    set((s) => ({ edges: s.edges.filter((e) => e.id !== id) })),
}));

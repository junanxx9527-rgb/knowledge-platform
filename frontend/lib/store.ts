import { create } from "zustand";
import { Module, Edge } from "./api";

interface GraphStore {
  modules: Module[];
  edges: Edge[];
  setModules: (modules: Module[]) => void;
  setEdges: (edges: Edge[]) => void;
  addModule: (m: Module) => void;
  updateModule: (id: string, data: Partial<Module>) => void;
  removeModule: (id: string) => void;
  addEdge: (e: Edge) => void;
  removeEdge: (id: string) => void;
}

export const useGraphStore = create<GraphStore>((set) => ({
  modules: [],
  edges: [],
  setModules: (modules) => set({ modules }),
  setEdges: (edges) => set({ edges }),
  addModule: (m) => set((s) => ({ modules: [...s.modules, m] })),
  updateModule: (id, data) =>
    set((s) => ({
      modules: s.modules.map((m) => (m.id === id ? { ...m, ...data } : m)),
    })),
  removeModule: (id) =>
    set((s) => ({
      modules: s.modules.filter((m) => m.id !== id),
      edges: s.edges.filter((e) => e.source_id !== id && e.target_id !== id),
    })),
  addEdge: (e) => set((s) => ({ edges: [...s.edges, e] })),
  removeEdge: (id) =>
    set((s) => ({ edges: s.edges.filter((e) => e.id !== id) })),
}));

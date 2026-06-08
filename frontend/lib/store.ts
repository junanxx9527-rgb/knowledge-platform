import { create } from "zustand";
import {
  Module, Edge, CurrentUser,
  getPendingIterationCount, getPendingSubmitCount,
} from "./api";

export interface HistoryEntry {
  undo: () => Promise<void>;
  redo: () => Promise<void>;
}

const MAX_HISTORY = 60;

// 管理员只读开关的持久化键。getItem 返回 null（从未设置）时默认 true（只读），
// 让管理员每次进图谱都先处于安全的只读态，需要改动时再手动切到编辑。
const ADMIN_READONLY_KEY = "kg_admin_readonly";
function loadAdminReadOnly(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(ADMIN_READONLY_KEY) !== "0";
}

interface GraphStore {
  modules: Module[];
  edges: Edge[];
  searchQuery: string;
  renamingId: string | null;
  currentUser: CurrentUser | null;
  setCurrentUser: (u: CurrentUser | null) => void;

  // 管理员「只读」开关：开启时关闭一切公共图谱编辑入口（拖拽/连边/删边/右键菜单/新建），
  // 避免管理员浏览时误触。持久化到 localStorage，默认开（只读）。仅对 admin 生效。
  adminReadOnly: boolean;
  setAdminReadOnly: (v: boolean) => void;

  // 后台待审核迭代申请数量（红点提醒）
  pendingIterations: number;
  refreshPendingIterations: () => Promise<void>;
  // 后台待审核「模块提交」申请数量（红点提醒）
  pendingSubmits: number;
  refreshPendingSubmits: () => Promise<void>;

  // ── History ──────────────────────────────────────────────────────────
  history: HistoryEntry[];
  redoStack: HistoryEntry[];
  pushHistory: (entry: HistoryEntry) => void;
  popUndo: () => HistoryEntry | undefined;
  popRedo: () => HistoryEntry | undefined;

  // ── Data mutations ───────────────────────────────────────────────────
  setModules: (modules: Module[]) => void;
  setEdges: (edges: Edge[]) => void;
  setSearchQuery: (q: string) => void;
  setRenamingId: (id: string | null) => void;
  addModule: (m: Module) => void;
  updateModule: (id: string, data: Partial<Module>) => void;
  removeModule: (id: string) => void;
  /** Remove only this node; children get reparented to newParentId (null = root). */
  orphanModule: (id: string, newParentId: string | null) => void;
  addEdge: (e: Edge) => void;
  removeEdge: (id: string) => void;
}

export const useGraphStore = create<GraphStore>((set, get) => ({
  modules: [],
  edges: [],
  searchQuery: "",
  renamingId: null,
  currentUser: null,
  setCurrentUser: (currentUser) => set({ currentUser }),

  adminReadOnly: loadAdminReadOnly(),
  setAdminReadOnly: (adminReadOnly) => {
    if (typeof window !== "undefined") {
      localStorage.setItem(ADMIN_READONLY_KEY, adminReadOnly ? "1" : "0");
    }
    set({ adminReadOnly });
  },

  pendingIterations: 0,
  refreshPendingIterations: async () => {
    try {
      const r = await getPendingIterationCount();
      set({ pendingIterations: r.data.count });
    } catch {
      /* 非管理员 / 未登录时静默忽略 */
    }
  },

  pendingSubmits: 0,
  refreshPendingSubmits: async () => {
    try {
      const r = await getPendingSubmitCount();
      set({ pendingSubmits: r.data.count });
    } catch {
      /* 非管理员 / 未登录时静默忽略 */
    }
  },

  history: [],
  redoStack: [],

  pushHistory: (entry) =>
    set((s) => ({
      history: [...s.history.slice(-(MAX_HISTORY - 1)), entry],
      redoStack: [], // new action clears redo stack
    })),

  popUndo: () => {
    const { history, redoStack } = get();
    if (history.length === 0) return undefined;
    const entry = history[history.length - 1];
    set({ history: history.slice(0, -1), redoStack: [...redoStack, entry] });
    return entry;
  },

  popRedo: () => {
    const { history, redoStack } = get();
    if (redoStack.length === 0) return undefined;
    const entry = redoStack[redoStack.length - 1];
    set({ redoStack: redoStack.slice(0, -1), history: [...history, entry] });
    return entry;
  },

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

  orphanModule: (id, newParentId) =>
    set((s) => ({
      modules: s.modules
        .filter((m) => m.id !== id)
        .map((m) => (m.parent_id === id ? { ...m, parent_id: newParentId } : m)),
      edges: s.edges.filter((e) => e.source_id !== id && e.target_id !== id),
    })),

  addEdge: (e) =>
    set((s) => (s.edges.some((ee) => ee.id === e.id) ? {} : { edges: [...s.edges, e] })),

  removeEdge: (id) =>
    set((s) => ({ edges: s.edges.filter((e) => e.id !== id) })),
}));

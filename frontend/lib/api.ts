import axios from "axios";

const BASE = "http://localhost:8000";

const api = axios.create({ baseURL: BASE });

// 每次请求自动带上 token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ---- Auth ----
export interface CurrentUser {
  id: string;
  email: string;
  role: "admin" | "user";
  can_read: boolean;
  can_drag: boolean;
  can_modify: boolean;
  created_at: string;
}

export const register = (email: string, password: string) =>
  api.post<{ access_token: string }>("/auth/register", { email, password });

export const login = (email: string, password: string) =>
  api.post<{ access_token: string }>("/auth/login", { email, password });

export const getMe = () => api.get<CurrentUser>("/auth/me");

// ---- Admin ----
export const listUsers = () => api.get<CurrentUser[]>("/admin/users");

export const updateUserPermissions = (
  userId: string,
  data: Partial<Pick<CurrentUser, "can_read" | "can_drag" | "can_modify" | "role">>
) => api.patch<CurrentUser>(`/admin/users/${userId}/permissions`, data);

// ---- Modules ----
export interface Module {
  id: string;
  title: string;
  module_type: "tool" | "skill" | "principle";
  level: number;
  parent_id: string | null;
  content: unknown;
  price: number;
  created_by: string;
  version: number;
  is_published: boolean;
  pos_x: number;
  pos_y: number;
  created_at: string;
  updated_at: string;
}

export const listModules = () => api.get<Module[]>("/modules");

export const createModule = (data: {
  id?: string;
  title: string;
  module_type?: string;
  level?: number;
  parent_id?: string | null;
  pos_x?: number;
  pos_y?: number;
}) => api.post<Module>("/modules", data);

export const getModule = (id: string) => api.get<Module>(`/modules/${id}`);

export const updateModule = (id: string, data: Partial<Module>) =>
  api.patch<Module>(`/modules/${id}`, data);

export const updateContent = (id: string, content: unknown) =>
  api.put<Module>(`/modules/${id}/content`, { content });

export const updatePosition = (id: string, pos_x: number, pos_y: number) =>
  api.put<Module>(`/modules/${id}/position`, { pos_x, pos_y });

export const deleteModule = (id: string, cascade = true) =>
  api.delete(`/modules/${id}?cascade=${cascade}`);

// ---- Edges ----
export interface Edge {
  id: string;
  source_id: string;
  target_id: string;
  created_at: string;
}

export const listEdges = () => api.get<Edge[]>("/edges");

export const createEdge = (source_id: string, target_id: string, id?: string) =>
  api.post<Edge>("/edges", { source_id, target_id, ...(id ? { id } : {}) });

export const deleteEdge = (id: string) => api.delete(`/edges/${id}`);

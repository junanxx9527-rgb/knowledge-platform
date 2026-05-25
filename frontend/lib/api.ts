import axios from "axios";

const BASE = "http://localhost:8000";

export const API_BASE = BASE;

/** 把后端返回的相对路径（如 /static/avatars/xxx.png?v=abc）拼成完整 URL；
 *  已经是绝对 URL 则原样返回。 */
export function absoluteUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${BASE}${path.startsWith("/") ? "" : "/"}${path}`;
}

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
  balance: number;
  nickname: string | null;
  avatar_url: string | null;
  created_at: string;
}

export const register = (email: string, password: string) =>
  api.post<{ access_token: string }>("/auth/register", { email, password });

export const login = (email: string, password: string) =>
  api.post<{ access_token: string }>("/auth/login", { email, password });

export const getMe = () => api.get<CurrentUser>("/auth/me");

export const updateProfile = (data: { nickname?: string | null }) =>
  api.patch<CurrentUser>("/auth/me", data);

export const uploadAvatar = (file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return api.post<CurrentUser>("/auth/me/avatar", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

export const changePassword = (data: { current_password: string; new_password: string }) =>
  api.post<void>("/auth/me/password", data);

export const getVersion = () => api.get<{ version: string }>("/version");

// ---- Public user profile（他人主页可见的公开信息）----
export interface PublicUser {
  id: string;
  email: string;
  role: "admin" | "user";
  nickname: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface PublicModuleSummary {
  id: string;
  title: string;
  module_type: "tool" | "skill" | "principle";
  owner_user_id: string | null;   // null=公共模块（可点开）；非 null=私有模块（他人只能看标题）
  created_at: string;
  updated_at: string;
}

export interface PublicIteratedItem {
  module_id: string;
  module_title: string;
  intro: string;
  reviewed_at: string | null;
}

export interface PublicPortfolio {
  created: PublicModuleSummary[];
  iterated: PublicIteratedItem[];
}

export const getPublicUser = (userId: string) =>
  api.get<PublicUser>(`/users/${userId}`);

export const getPublicPortfolio = (userId: string) =>
  api.get<PublicPortfolio>(`/users/${userId}/portfolio`);

// ---- Admin ----
export const listUsers = () => api.get<CurrentUser[]>("/admin/users");

export const updateUserRole = (userId: string, role: "admin" | "user") =>
  api.patch<CurrentUser>(`/admin/users/${userId}/role`, { role });

export const grantBalance = (userId: string, amount: number) =>
  api.post<CurrentUser>(`/admin/users/${userId}/balance`, { amount });

export interface RewardConfig {
  publish_reward: number;
  iterate_reward: number;
  iterate_deposit: number;
}

export const getRewards = () => api.get<RewardConfig>("/admin/rewards");

export const updateRewards = (data: RewardConfig) =>
  api.put<RewardConfig>("/admin/rewards", data);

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
  owner_user_id: string | null;   // null=公共模块；非 null=该用户的私有模块
  version: number;
  is_published: boolean;
  pos_x: number;
  pos_y: number;
  created_at: string;
  updated_at: string;
  locked: boolean;   // true=付费未解锁，content 仅为试看片段
  is_new: boolean;   // true=管理员新发布、当前用户还未双击查看过；admin 永远 false
  pending_submit: boolean;  // true=该私有模块正在审核「申请提交为公共模块」（owner 视角）
}

export const listModules = () => api.get<Module[]>("/modules");

export const createModule = (data: {
  id?: string;
  title: string;
  module_type?: string;
  level?: number;
  parent_id?: string | null;
  price?: number;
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

/** 清空当前用户的所有私有模块位置 → 回到管理员的默认布局。仅非管理员可用。 */
export const resetMyPositions = () =>
  api.delete<{ ok: boolean }>("/modules/positions/mine");

/** 标记当前用户已查看过该模块——清掉新模块红点。admin 调用会被后端静默忽略。 */
export const markModuleSeen = (id: string) =>
  api.post<Module>(`/modules/${id}/seen`);

export const deleteModule = (id: string, cascade = true) =>
  api.delete(`/modules/${id}?cascade=${cascade}`);

export const purchaseModule = (id: string) =>
  api.post<Module>(`/modules/${id}/purchase`);

// ---- Module Contributors ----
export interface ModuleContributor {
  user_id: string;
  email: string;
  nickname: string | null;
  avatar_url: string | null;
  role: "creator" | "iterator";
  at: string;                            // creator → 模块创建时间；iterator → reviewed_at
  intro: string | null;                  // 仅 iterator 有
  iteration_id: string | null;           // 仅 iterator 有
  contribution_percent: number | null;   // 后期接公式；当前为 null（前端显示占位符）
}

export interface ModuleContributors {
  creator: ModuleContributor;
  iterators: ModuleContributor[];
}

export const getModuleContributors = (id: string) =>
  api.get<ModuleContributors>(`/modules/${id}/contributors`);

// ---- Wallet ----
export interface Purchase {
  id: string;
  module_id: string;
  module_title: string;
  price_paid: number;
  created_at: string;
}

export const rechargeWallet = (amount: number) =>
  api.post<CurrentUser>("/wallet/recharge", { amount });

export const listPurchases = () => api.get<Purchase[]>("/wallet/purchases");

export type WalletTxType =
  | "recharge"
  | "purchase"
  | "iteration_reward"
  | "publish_reward"
  | "deposit_freeze"
  | "deposit_refund"
  | "admin_grant";

export interface WalletTransaction {
  id: string;
  type: WalletTxType;
  amount: number;             // 含正负号
  balance_after: number;
  ref_id: string | null;
  ref_title: string | null;
  note: string | null;
  created_at: string;
}

export const listWalletTransactions = () =>
  api.get<WalletTransaction[]>("/wallet/transactions");

// ---- AI 评审结果 ----
export interface AIReviewDimension {
  score: number;
  reason: string;
}
export interface AIReview {
  score?: number;
  dimensions?: Record<string, AIReviewDimension>;
  summary?: string;
  suggestion?: "approve" | "review" | "reject" | string;
}

// ---- Iterations（模块迭代申请）----
export interface IterationRequest {
  id: string;
  module_id: string;
  module_title: string;
  user_id: string;
  user_email: string;
  intro: string;
  content: unknown;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  reward_paid: number;
  deposit_paid: number;
  deposit_refunded: boolean;
  created_at: string;
  reviewed_at: string | null;
  ai_score: number | null;       // AI 评审总分 0-100；未评为 null
  ai_review: AIReview | null;     // AI 评审详情
}

export const submitIteration = (data: {
  module_id: string;
  intro: string;
  content: unknown;
}) => api.post<IterationRequest>("/iterations", data);

export const listMyIterations = () =>
  api.get<IterationRequest[]>("/iterations/mine");

export const listIterations = () => api.get<IterationRequest[]>("/iterations");

export const getIterationConfig = () =>
  api.get<{ deposit: number }>("/iterations/config");

export const reviewIteration = (
  id: string,
  action: "approve" | "reject",
  opts?: { review_note?: string; refund_deposit?: boolean },
) => api.post<IterationRequest>(`/iterations/${id}/review`, { action, ...opts });

/** 待审核迭代申请的数量，供管理后台红点提醒。 */
export const getPendingIterationCount = () =>
  api.get<{ count: number }>("/iterations/pending-count");

/** 删除一条迭代记录（待审核记录不可删除）。 */
export const deleteIteration = (id: string) => api.delete(`/iterations/${id}`);

/** 批量删除迭代记录（选中项含待审核则整批失败）。 */
export const batchDeleteIterations = (ids: string[]) =>
  api.post<{ deleted: number }>("/iterations/batch-delete", { ids });

// ---- Edges ----
export interface Edge {
  id: string;
  source_id: string;
  target_id: string;
  owner_user_id: string | null;   // null=公共连线；非 null=该用户私有连线
  created_at: string;
}

export const listEdges = () => api.get<Edge[]>("/edges");

export const createEdge = (source_id: string, target_id: string, id?: string) =>
  api.post<Edge>("/edges", { source_id, target_id, ...(id ? { id } : {}) });

export const deleteEdge = (id: string) => api.delete(`/edges/${id}`);

// ---- Submit Requests（私有模块申请提交为公共模块）----
export interface SubmitRequest {
  id: string;
  module_id: string;
  module_title: string;
  user_id: string;
  user_email: string;
  user_nickname: string | null;
  user_avatar_url: string | null;
  content_snapshot: unknown;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  reward_paid: number;
  deposit_paid: number;
  deposit_refunded: boolean;
  created_at: string;
  reviewed_at: string | null;
  ai_score: number | null;       // AI 评审总分 0-100；未评为 null
  ai_review: AIReview | null;     // AI 评审详情
}

export interface SubmitReviewView {
  request: SubmitRequest;
  pending_module: Module;
  related_edges: Edge[];
}

/** 用户提交一条「私有模块申请变公共」的申请，冻结一笔押金。 */
export const submitModule = (moduleId: string) =>
  api.post<SubmitRequest>(`/modules/${moduleId}/submit`);

export const listMySubmits = () =>
  api.get<SubmitRequest[]>("/submit-requests/mine");

export const getSubmitConfig = () =>
  api.get<{ deposit: number }>("/submit-requests/config");

/** 用户取消自己的待审申请（押金退还），仅 pending 可取消。 */
export const cancelSubmit = (id: string) =>
  api.delete(`/submit-requests/${id}`);

// admin
export const listSubmits = () => api.get<SubmitRequest[]>("/submit-requests");

export const getPendingSubmitCount = () =>
  api.get<{ count: number }>("/submit-requests/pending-count");

export const getSubmitReviewView = (id: string) =>
  api.get<SubmitReviewView>(`/submit-requests/${id}/preview`);

export const reviewSubmit = (
  id: string,
  action: "approve" | "reject",
  opts?: { review_note?: string; refund_deposit?: boolean },
) => api.post<SubmitRequest>(`/submit-requests/${id}/review`, { action, ...opts });

export const adminDeleteSubmit = (id: string) =>
  api.delete(`/submit-requests/${id}/admin`);

export const batchDeleteSubmits = (ids: string[]) =>
  api.post<{ deleted: number }>("/submit-requests/batch-delete", { ids });

// ---- AI 评审接入（admin）----
export interface AIConfig {
  base_url: string;
  model: string;
  has_key: boolean;            // 是否已存有 api_key
  key_masked: string | null;   // 脱敏串，如 sk-a****wx12
}

export const getAIConfig = () => api.get<AIConfig>("/admin/ai-config");

export const updateAIConfig = (data: {
  base_url: string;
  model: string;
  api_key?: string | null;     // 留空或仍为掩码串则不覆盖已存 key
}) => api.put<AIConfig>("/admin/ai-config", data);

export const testAIConfig = () =>
  api.post<{ ok: boolean; sample: string }>("/admin/ai-config/test");

export const getReviewRubric = () =>
  api.get<{ rubric: string }>("/admin/review-rubric");

export const updateReviewRubric = (rubric: string) =>
  api.put<{ rubric: string }>("/admin/review-rubric", { rubric });

/** 管理员手动触发（或重新）AI 评分，同步返回带新评分的申请。 */
export const rescoreIteration = (id: string) =>
  api.post<IterationRequest>(`/iterations/${id}/rescore`);

export const rescoreSubmit = (id: string) =>
  api.post<SubmitRequest>(`/submit-requests/${id}/rescore`);

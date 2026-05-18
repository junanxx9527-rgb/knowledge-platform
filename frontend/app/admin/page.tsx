"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { listUsers, updateUserPermissions, CurrentUser } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const PERM_LABELS: { key: keyof CurrentUser; label: string }[] = [
  { key: "can_read", label: "阅读" },
  { key: "can_drag", label: "拖动" },
  { key: "can_modify", label: "修改" },
];

export default function AdminPage() {
  const router = useRouter();
  const currentUser = useGraphStore((s) => s.currentUser);
  const [users, setUsers] = useState<CurrentUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    if (currentUser && currentUser.role !== "admin") { router.push("/graph"); return; }
    listUsers()
      .then((r) => setUsers(r.data))
      .catch(() => router.push("/graph"))
      .finally(() => setLoading(false));
  }, [router, currentUser]);

  async function togglePerm(
    userId: string,
    key: "can_read" | "can_drag" | "can_modify",
    value: boolean
  ) {
    setSaving(userId);
    try {
      const res = await updateUserPermissions(userId, { [key]: value });
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)));
    } finally {
      setSaving(null);
    }
  }

  async function toggleRole(userId: string, currentRole: string) {
    const newRole = currentRole === "admin" ? "user" : "admin";
    setSaving(userId);
    try {
      const res = await updateUserPermissions(userId, { role: newRole });
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)));
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <div className="flex h-screen items-center justify-center text-gray-400">加载中…</div>;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center gap-4">
        <button
          onClick={() => router.push("/graph")}
          className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1"
        >
          ← 返回图谱
        </button>
        <span className="font-semibold text-gray-800">用户权限管理</span>
        <span className="ml-1 px-2 py-0.5 bg-blue-100 text-blue-600 rounded text-xs font-medium">管理员</span>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8">
        <p className="text-sm text-gray-500 mb-6">
          共 {users.length} 位注册用户。新用户默认只读，管理员可在此开放权限。
        </p>

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-5 py-3 font-medium text-gray-600">邮箱</th>
                <th className="text-center px-4 py-3 font-medium text-gray-600">角色</th>
                <th className="text-center px-4 py-3 font-medium text-gray-600">阅读</th>
                <th className="text-center px-4 py-3 font-medium text-gray-600">拖动</th>
                <th className="text-center px-4 py-3 font-medium text-gray-600">修改</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const busy = saving === u.id;
                return (
                  <tr key={u.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                    <td className="px-5 py-3 text-gray-800">
                      {u.email}
                      {isSelf && <span className="ml-2 text-xs text-gray-400">（自己）</span>}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        disabled={isSelf || busy}
                        onClick={() => toggleRole(u.id, u.role)}
                        className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                          u.role === "admin"
                            ? "bg-blue-100 text-blue-700 hover:bg-blue-200"
                            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {u.role === "admin" ? "管理员" : "普通用户"}
                      </button>
                    </td>
                    {(["can_read", "can_drag", "can_modify"] as const).map((perm) => (
                      <td key={perm} className="px-4 py-3 text-center">
                        <button
                          disabled={isSelf || busy}
                          onClick={() => togglePerm(u.id, perm, !u[perm])}
                          className={`w-10 h-5 rounded-full transition-colors relative ${
                            u[perm] ? "bg-blue-500" : "bg-gray-200"
                          } disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                          <span
                            className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                              u[perm] ? "translate-x-5" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

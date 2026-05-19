"use client";
import { useEffect, useState } from "react";
import { listUsers, updateUserRole, grantBalance, CurrentUser } from "@/lib/api";
import { useGraphStore } from "@/lib/store";

function errMsg(e: unknown): string {
  if (typeof e === "object" && e && "response" in e) {
    const r = (e as { response?: { data?: { detail?: string } } }).response;
    if (r?.data?.detail) return r.data.detail;
  }
  return "操作失败，请重试";
}

/** 用户管理：角色切换 + 钱包余额发放。 */
export default function UserManagement() {
  const currentUser = useGraphStore((s) => s.currentUser);
  const [users, setUsers] = useState<CurrentUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    listUsers()
      .then((r) => setUsers(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function toggleRole(userId: string, currentRole: string) {
    const newRole = currentRole === "admin" ? "user" : "admin";
    setSaving(userId);
    try {
      const res = await updateUserRole(userId, newRole);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)));
    } finally {
      setSaving(null);
    }
  }

  async function grant(userId: string) {
    const input = window.prompt("发放金额（元）。可输入负数表示扣减：");
    if (input === null) return;
    const amount = parseFloat(input);
    if (!amount) return;
    setSaving(userId);
    try {
      const res = await grantBalance(userId, amount);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)));
    } catch (e) {
      alert(errMsg(e));
    } finally {
      setSaving(null);
    }
  }

  if (loading) {
    return <div className="text-gray-400 text-sm px-6 py-8">加载中…</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">用户管理</h2>
      <p className="text-sm text-gray-500 mb-6">
        共 {users.length} 位注册用户。点击角色标签可切换「管理员 / 普通用户」；点「发放」调整钱包余额。
      </p>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="text-left px-5 py-3 font-medium text-gray-600">邮箱</th>
              <th className="text-center px-4 py-3 font-medium text-gray-600">角色</th>
              <th className="text-right px-5 py-3 font-medium text-gray-600">钱包余额</th>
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
                  <td className="px-5 py-3 text-right">
                    <span className="text-gray-700 tabular-nums mr-2">
                      ¥{(u.balance ?? 0).toFixed(2)}
                    </span>
                    <button
                      disabled={busy}
                      onClick={() => grant(u.id)}
                      className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700 hover:bg-amber-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      发放
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { listUsers, updateUserRole, grantBalance, CurrentUser } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

/** 用户管理：角色切换 + 钱包余额发放。 */
export default function UserManagement() {
  const t = useT();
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
    const input = window.prompt(t("admin.grantPrompt"));
    if (input === null) return;
    const amount = parseFloat(input);
    if (!amount) return;
    setSaving(userId);
    try {
      const res = await grantBalance(userId, amount);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)));
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      alert(detail || t("auth.error.generic"));
    } finally {
      setSaving(null);
    }
  }

  if (loading) {
    return <div className="text-gray-400 dark:text-gray-500 text-sm px-6 py-8">{t("common.loading")}</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("admin.nav.users")}</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
        {t("admin.users.desc", { n: users.length })}
      </p>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 dark:bg-gray-900/40 border-b border-gray-200 dark:border-gray-700">
              <th className="text-left px-5 py-3 font-medium text-gray-600 dark:text-gray-300">{t("auth.email")}</th>
              <th className="text-center px-4 py-3 font-medium text-gray-600 dark:text-gray-300">{t("admin.users.role")}</th>
              <th className="text-right px-5 py-3 font-medium text-gray-600 dark:text-gray-300">{t("admin.users.balance")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isSelf = u.id === currentUser?.id;
              const busy = saving === u.id;
              return (
                <tr key={u.id} className="border-b border-gray-100 dark:border-gray-700/60 last:border-0 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                  <td className="px-5 py-3 text-gray-800 dark:text-gray-100">
                    {u.email}
                    {isSelf && <span className="ml-2 text-xs text-gray-400 dark:text-gray-500">{t("admin.users.self")}</span>}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      disabled={isSelf || busy}
                      onClick={() => toggleRole(u.id, u.role)}
                      className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                        u.role === "admin"
                          ? "bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:hover:bg-blue-500/30"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
                      } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      {u.role === "admin" ? t("shell.admin") : t("pinfo.roleUser")}
                    </button>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <span className="text-gray-700 dark:text-gray-200 tabular-nums mr-2">
                      ¥{(u.balance ?? 0).toFixed(2)}
                    </span>
                    <button
                      disabled={busy}
                      onClick={() => grant(u.id)}
                      className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:bg-amber-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {t("admin.users.grant")}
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

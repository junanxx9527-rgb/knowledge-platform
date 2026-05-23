"use client";
import Avatar from "@/components/Avatar";
import type { PublicUser } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** 他人主页的「个人资料」板块：纯只读展示。 */
export default function PublicProfileInfo({ user }: { user: PublicUser }) {
  const t = useT();
  const role = user.role === "admin" ? t("shell.admin") : t("pinfo.roleUser");
  const joined = new Date(user.created_at).toLocaleDateString();
  return (
    <div className="p-8 max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-6">{t("section.info")}</h2>
      <div className="flex items-center gap-5 mb-8">
        <Avatar user={user} size={72} />
        <div>
          <div className="text-lg font-semibold text-gray-800 dark:text-gray-100">
            {user.nickname || user.email}
          </div>
          <div className="text-xs text-gray-400 dark:text-gray-500 mt-1">{user.email}</div>
        </div>
      </div>
      <div className="space-y-5">
        <Field label={t("pinfo.role")}>
          <span className="inline-block px-2 py-1 bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 rounded text-xs">{role}</span>
        </Field>
        <Field label={t("pinfo.joined")}>
          <span className="text-sm text-gray-500 dark:text-gray-400">{joined}</span>
        </Field>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1.5">{label}</label>
      {children}
    </div>
  );
}

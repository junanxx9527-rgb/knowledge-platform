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
      <h2 className="text-lg font-semibold text-ink mb-6">{t("section.info")}</h2>
      <div className="flex items-center gap-5 mb-8">
        <Avatar user={user} size={72} />
        <div>
          <div className="text-lg font-semibold text-ink">
            {user.nickname || user.email}
          </div>
          <div className="text-xs text-muted mt-1">{user.email}</div>
        </div>
      </div>
      <div className="space-y-5">
        <Field label={t("pinfo.role")}>
          <span className="inline-block px-2.5 py-1 border border-rule text-muted rounded-full text-xs">{role}</span>
        </Field>
        <Field label={t("pinfo.joined")}>
          <span className="text-sm text-muted tnum">{joined}</span>
        </Field>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-muted mb-1.5">{label}</label>
      {children}
    </div>
  );
}

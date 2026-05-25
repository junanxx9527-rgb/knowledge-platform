"use client";
import { useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { updateProfile, uploadAvatar } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

/** 个人资料板块：头像上传 + 昵称编辑 + 邮箱只读。 */
export default function ProfileInfo() {
  const t = useT();
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);
  const fileRef = useRef<HTMLInputElement>(null);
  const [nickname, setNickname] = useState(currentUser?.nickname || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  if (!currentUser) return null;

  async function handleAvatarPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await uploadAvatar(file);
      setCurrentUser(r.data);
      setMsg({ type: "ok", text: t("pinfo.avatarUpdated") });
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || t("pinfo.uploadFailed");
      setMsg({ type: "err", text: detail });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleSaveNickname() {
    const trimmed = nickname.trim();
    if (trimmed === (currentUser?.nickname || "")) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await updateProfile({ nickname: trimmed });
      setCurrentUser(r.data);
      setMsg({ type: "ok", text: t("pinfo.nicknameSaved") });
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || t("common.saveFailed");
      setMsg({ type: "err", text: detail });
    } finally {
      setBusy(false);
    }
  }

  const role = currentUser.role === "admin" ? t("shell.admin") : t("pinfo.roleUser");
  const joined = new Date(currentUser.created_at).toLocaleDateString();

  return (
    <div className="p-8 max-w-2xl">
      <h2 className="text-lg font-semibold text-ink mb-6">{t("section.info")}</h2>

      {/* 头像 */}
      <div className="flex items-center gap-5 mb-8">
        <Avatar user={currentUser} size={72} />
        <div className="flex flex-col gap-2">
          <button
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="text-sm font-medium text-accent hover:opacity-80 disabled:opacity-50 text-left"
          >
            {currentUser.avatar_url ? t("pinfo.changeAvatar") : t("pinfo.uploadAvatar")}
          </button>
          <span className="text-xs text-muted">{t("pinfo.avatarHint")}</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            onChange={handleAvatarPick}
            className="hidden"
          />
        </div>
      </div>

      {/* 表单 */}
      <div className="space-y-5">
        <Field label={t("pinfo.nickname")}>
          <div className="flex gap-2">
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={32}
              placeholder={t("pinfo.nicknamePlaceholder")}
              className="flex-1 border border-rule bg-paper text-ink placeholder-muted rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
            />
            <button
              disabled={busy || nickname.trim() === (currentUser.nickname || "")}
              onClick={handleSaveNickname}
              className="px-5 py-2 bg-accent text-accent-fg rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {t("common.save")}
            </button>
          </div>
        </Field>

        <Field label={t("auth.email")}>
          <input
            value={currentUser.email}
            readOnly
            className="w-full border border-rule rounded-lg px-3 py-2 text-sm text-muted bg-paper-2"
          />
        </Field>

        <Field label={t("pinfo.role")}>
          <span className="inline-block px-2.5 py-1 border border-rule text-muted rounded-full text-xs">{role}</span>
        </Field>

        <Field label={t("pinfo.joined")}>
          <span className="text-sm text-muted tnum">{joined}</span>
        </Field>
      </div>

      {msg && (
        <div
          className={`mt-5 text-xs ${msg.type === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
        >
          {msg.text}
        </div>
      )}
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

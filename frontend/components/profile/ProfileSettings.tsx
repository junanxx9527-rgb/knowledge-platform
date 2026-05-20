"use client";
import { useEffect, useState } from "react";
import { changePassword, getVersion } from "@/lib/api";

type SubTab = "general" | "security" | "privacy" | "notifications" | "about";

/** 设置板块：左二级导航——通用 / 账号安全 / 隐私设置 / 通知 / 关于。 */
export default function ProfileSettings() {
  const [sub, setSub] = useState<SubTab>("general");

  return (
    <div className="p-8 flex gap-6 h-full">
      <nav className="w-40 flex flex-col gap-1 flex-shrink-0">
        <SubBtn active={sub === "general"} onClick={() => setSub("general")}>通用</SubBtn>
        <SubBtn active={sub === "security"} onClick={() => setSub("security")}>账号安全</SubBtn>
        <SubBtn active={sub === "privacy"} onClick={() => setSub("privacy")}>隐私设置</SubBtn>
        <SubBtn active={sub === "notifications"} onClick={() => setSub("notifications")}>通知</SubBtn>
        <SubBtn active={sub === "about"} onClick={() => setSub("about")}>关于</SubBtn>
      </nav>

      <div className="flex-1 min-w-0">
        {sub === "general" && <GeneralPlaceholder />}
        {sub === "security" && <SecuritySection />}
        {sub === "privacy" && <PrivacyPlaceholder />}
        {sub === "notifications" && <NotificationsPlaceholder />}
        {sub === "about" && <AboutSection />}
      </div>
    </div>
  );
}

function SubBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-2 rounded-lg text-sm text-left transition-colors ${
        active
          ? "bg-blue-50 text-blue-700 font-medium"
          : "text-gray-600 hover:bg-gray-50"
      }`}
    >
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-gray-500 mb-1.5">{label}</label>
      {children}
    </div>
  );
}

function GeneralPlaceholder() {
  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">通用</h2>
      <p className="text-xs text-gray-400 mb-5">界面语言、主题、默认行为等通用偏好</p>
      <div className="border border-dashed border-gray-300 rounded-xl p-10 text-center text-sm text-gray-400 leading-relaxed bg-gray-50/40">
        <div className="text-3xl mb-3">⚙️</div>
        通用设置尚未开放。
      </div>
    </div>
  );
}

function SecuritySection() {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const canSubmit =
    cur.length > 0 && next.length >= 6 && next === confirm && next !== cur && !busy;

  async function handleSubmit() {
    setBusy(true);
    setMsg(null);
    try {
      await changePassword({ current_password: cur, new_password: next });
      setMsg({ type: "ok", text: "密码已更新" });
      setCur(""); setNext(""); setConfirm("");
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "修改失败";
      setMsg({ type: "err", text: detail });
    } finally {
      setBusy(false);
    }
  }

  // 给出针对性的不可提交提示，让用户知道为什么按钮灰着
  let hint: string | null = null;
  if (next.length > 0 && next.length < 6) hint = "新密码至少 6 位";
  else if (confirm.length > 0 && next !== confirm) hint = "两次输入的新密码不一致";
  else if (next.length > 0 && next === cur) hint = "新密码不能与当前密码相同";

  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">账号安全</h2>
      <p className="text-xs text-gray-400 mb-5">修改登录密码；修改邮箱、注销账号等功能待开放</p>

      <div className="space-y-4 max-w-md">
        <Field label="当前密码">
          <input
            type="password"
            value={cur}
            onChange={(e) => setCur(e.target.value)}
            autoComplete="current-password"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        </Field>
        <Field label="新密码">
          <input
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            placeholder="至少 6 位"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        </Field>
        <Field label="确认新密码">
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
        </Field>

        <button
          disabled={!canSubmit}
          onClick={handleSubmit}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
        >
          {busy ? "保存中…" : "保存"}
        </button>

        {hint && <div className="text-xs text-gray-400">{hint}</div>}
        {msg && (
          <div className={`text-xs ${msg.type === "ok" ? "text-emerald-600" : "text-red-500"}`}>
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}

function PrivacyPlaceholder() {
  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">隐私设置</h2>
      <p className="text-xs text-gray-400 mb-5">控制哪些信息可以被其他用户在你的主页上看到</p>
      <div className="border border-dashed border-gray-300 rounded-xl p-10 text-center text-sm text-gray-400 leading-relaxed bg-gray-50/40">
        <div className="text-3xl mb-3">🔒</div>
        隐私开关尚未开放。
        <br />
        后续将支持自定义对外展示的字段（如邮箱、作品集、贡献记录等）。
      </div>
    </div>
  );
}

function NotificationsPlaceholder() {
  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">通知</h2>
      <p className="text-xs text-gray-400 mb-5">迭代审核结果、模块被购买/被迭代、余额变动等系统通知</p>
      <div className="border border-dashed border-gray-300 rounded-xl p-10 text-center text-sm text-gray-400 leading-relaxed bg-gray-50/40">
        <div className="text-3xl mb-3">🔔</div>
        通知系统尚未开放。
      </div>
    </div>
  );
}

function AboutSection() {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getVersion()
      .then((r) => { if (!cancelled) setVersion(r.data.version); })
      .catch(() => { if (!cancelled) setVersion("—"); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">关于</h2>
      <p className="text-xs text-gray-400 mb-5">应用信息与反馈入口</p>

      <div className="space-y-4">
        <Field label="应用名称">
          <span className="text-sm text-gray-700">模块化知识平台</span>
        </Field>
        <Field label="当前版本">
          <span className="text-sm text-gray-700">{version ?? "加载中…"}</span>
        </Field>
        <Field label="简介">
          <p className="text-sm text-gray-600 leading-relaxed">
            基于 PBL（Project-Based Learning）的模块化知识平台：
            把知识拆分成工具 / 技能 / 原理三层模块，用户可创建私有模块、
            迭代公共模块、按学习路径获取内容。
          </p>
        </Field>
        <Field label="反馈渠道">
          <span className="text-sm text-gray-500">反馈入口待开放</span>
        </Field>
      </div>
    </div>
  );
}

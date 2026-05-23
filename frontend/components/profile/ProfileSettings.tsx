"use client";
import { useEffect, useState } from "react";
import { changePassword, getVersion } from "@/lib/api";
import { getStoredTheme, setTheme, type ThemeMode } from "@/lib/theme";
import { LANGUAGES, useLangStore, useT } from "@/lib/i18n";

type SubTab = "general" | "security" | "privacy" | "notifications" | "about";

/** 设置板块：左二级导航——通用 / 账号安全 / 隐私设置 / 通知 / 关于。 */
export default function ProfileSettings() {
  const t = useT();
  const [sub, setSub] = useState<SubTab>("general");

  return (
    <div className="p-8 flex gap-6 h-full">
      <nav className="w-40 flex flex-col gap-1 flex-shrink-0">
        <SubBtn active={sub === "general"} onClick={() => setSub("general")}>{t("nav.general")}</SubBtn>
        <SubBtn active={sub === "security"} onClick={() => setSub("security")}>{t("nav.security")}</SubBtn>
        <SubBtn active={sub === "privacy"} onClick={() => setSub("privacy")}>{t("nav.privacy")}</SubBtn>
        <SubBtn active={sub === "notifications"} onClick={() => setSub("notifications")}>{t("nav.notifications")}</SubBtn>
        <SubBtn active={sub === "about"} onClick={() => setSub("about")}>{t("nav.about")}</SubBtn>
      </nav>

      <div className="flex-1 min-w-0">
        {sub === "general" && <GeneralSection />}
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
          ? "bg-blue-50 text-blue-700 font-medium dark:bg-blue-500/15 dark:text-blue-300"
          : "text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-800"
      }`}
    >
      {children}
    </button>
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

function SectionTitle({ title, desc }: { title: string; desc: string }) {
  return (
    <>
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-1">{title}</h2>
      <p className="text-xs text-gray-400 dark:text-gray-500 mb-5">{desc}</p>
    </>
  );
}

function Placeholder({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <div className="border border-dashed border-gray-300 dark:border-gray-700 rounded-xl p-10 text-center text-sm text-gray-400 dark:text-gray-500 leading-relaxed bg-gray-50/40 dark:bg-gray-800/40">
      <div className="text-3xl mb-3">{icon}</div>
      {children}
    </div>
  );
}

/** 选项卡片：主题与语言共用同一套视觉。 */
function OptionCard({
  active,
  onClick,
  icon,
  label,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon?: string;
  label: string;
  desc?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
        active
          ? "border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-500/15"
          : "border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
      }`}
    >
      {icon && <span className="text-xl leading-none">{icon}</span>}
      <span
        className={`text-sm font-medium ${
          active ? "text-blue-700 dark:text-blue-300" : "text-gray-700 dark:text-gray-200"
        }`}
      >
        {label}
      </span>
      {desc && <span className="text-xs text-gray-400 dark:text-gray-500">{desc}</span>}
    </button>
  );
}

const THEME_OPTIONS: { key: ThemeMode; icon: string }[] = [
  { key: "light", icon: "☀️" },
  { key: "dark", icon: "🌙" },
  { key: "system", icon: "🖥️" },
];

function GeneralSection() {
  const t = useT();
  // GeneralSection 只在个人主页通过登录校验后于客户端挂载（服务端只渲染「加载中」），
  // 所以可以直接惰性读取已保存偏好，不会有 hydration 不一致。
  const [mode, setMode] = useState<ThemeMode>(() => getStoredTheme());
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);

  function chooseTheme(m: ThemeMode) {
    setMode(m);
    setTheme(m);
  }

  return (
    <div className="max-w-2xl">
      <SectionTitle title={t("general.title")} desc={t("general.desc")} />

      <Field label={t("general.theme.label")}>
        <div className="grid grid-cols-3 gap-3 mt-1">
          {THEME_OPTIONS.map((o) => (
            <OptionCard
              key={o.key}
              active={mode === o.key}
              onClick={() => chooseTheme(o.key)}
              icon={o.icon}
              label={t(`theme.${o.key}`)}
              desc={t(`theme.${o.key}.desc`)}
            />
          ))}
        </div>
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
          {mode === "system" ? t("theme.hint.system") : t("theme.hint.fixed")}
        </p>
      </Field>

      <div className="mt-6">
        <Field label={t("general.language.label")}>
          <div className="grid grid-cols-2 gap-3 mt-1 max-w-md">
            {LANGUAGES.map((l) => (
              <OptionCard
                key={l.key}
                active={lang === l.key}
                onClick={() => setLang(l.key)}
                label={l.label}
              />
            ))}
          </div>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{t("general.language.hint")}</p>
        </Field>
      </div>

      <div className="mt-6">
        <Field label={t("general.other.label")}>
          <Placeholder icon="⚙️">{t("general.other.placeholder")}</Placeholder>
        </Field>
      </div>
    </div>
  );
}

function SecuritySection() {
  const t = useT();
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
      setMsg({ type: "ok", text: t("security.ok") });
      setCur(""); setNext(""); setConfirm("");
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || t("security.fail");
      setMsg({ type: "err", text: detail });
    } finally {
      setBusy(false);
    }
  }

  // 给出针对性的不可提交提示，让用户知道为什么按钮灰着
  let hint: string | null = null;
  if (next.length > 0 && next.length < 6) hint = t("security.hint.minlen");
  else if (confirm.length > 0 && next !== confirm) hint = t("security.hint.mismatch");
  else if (next.length > 0 && next === cur) hint = t("security.hint.same");

  const inputCls =
    "w-full border border-gray-300 dark:border-gray-700 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-300 dark:focus:ring-blue-500/50";

  return (
    <div className="max-w-2xl">
      <SectionTitle title={t("security.title")} desc={t("security.desc")} />

      <div className="space-y-4 max-w-md">
        <Field label={t("security.current")}>
          <input
            type="password"
            value={cur}
            onChange={(e) => setCur(e.target.value)}
            autoComplete="current-password"
            className={inputCls}
          />
        </Field>
        <Field label={t("security.new")}>
          <input
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            placeholder={t("security.new.placeholder")}
            className={inputCls}
          />
        </Field>
        <Field label={t("security.confirm")}>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className={inputCls}
          />
        </Field>

        <button
          disabled={!canSubmit}
          onClick={handleSubmit}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
        >
          {busy ? t("common.saving") : t("common.save")}
        </button>

        {hint && <div className="text-xs text-gray-400 dark:text-gray-500">{hint}</div>}
        {msg && (
          <div className={`text-xs ${msg.type === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}

function PrivacyPlaceholder() {
  const t = useT();
  return (
    <div className="max-w-2xl">
      <SectionTitle title={t("privacy.title")} desc={t("privacy.desc")} />
      <Placeholder icon="🔒">{t("privacy.placeholder")}</Placeholder>
    </div>
  );
}

function NotificationsPlaceholder() {
  const t = useT();
  return (
    <div className="max-w-2xl">
      <SectionTitle title={t("notifications.title")} desc={t("notifications.desc")} />
      <Placeholder icon="🔔">{t("notifications.placeholder")}</Placeholder>
    </div>
  );
}

function AboutSection() {
  const t = useT();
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
      <SectionTitle title={t("about.title")} desc={t("about.desc")} />

      <div className="space-y-4">
        <Field label={t("about.appName.label")}>
          <span className="text-sm text-gray-700 dark:text-gray-200">{t("about.appName.value")}</span>
        </Field>
        <Field label={t("about.version.label")}>
          <span className="text-sm text-gray-700 dark:text-gray-200">{version ?? t("common.loading")}</span>
        </Field>
        <Field label={t("about.intro.label")}>
          <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
            {t("about.intro.value")}
          </p>
        </Field>
        <Field label={t("about.feedback.label")}>
          <span className="text-sm text-gray-500 dark:text-gray-400">{t("about.feedback.value")}</span>
        </Field>
      </div>
    </div>
  );
}

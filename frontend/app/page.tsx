"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { login, register } from "@/lib/api";
import { useT, useLangStore } from "@/lib/i18n";
import LoginGraphBackdrop from "@/components/auth/LoginGraphBackdrop";

function LangToggle() {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  return (
    <div className="flex items-center gap-2 text-sm">
      <button
        onClick={() => setLang("zh")}
        className={lang === "zh" ? "text-ink" : "text-muted hover:text-ink"}
      >
        中
      </button>
      <span className="text-muted">/</span>
      <button
        onClick={() => setLang("en")}
        className={lang === "en" ? "text-ink" : "text-muted hover:text-ink"}
      >
        EN
      </button>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const t = useT();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (localStorage.getItem("token")) {
      router.push("/graph");
    }
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const fn = isLogin ? login : register;
      const res = await fn(email, password);
      localStorage.setItem("token", res.data.access_token);
      router.push("/graph");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg ?? t("auth.error.generic"));
    } finally {
      setLoading(false);
    }
  }

  const tabClass = (active: boolean) =>
    `-mb-px flex items-baseline gap-2 border-b-2 pb-3 transition-colors ${
      active ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
    }`;

  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden bg-paper text-ink">
      {/* 背景：发丝线知识图谱，缓慢漂移 */}
      <LoginGraphBackdrop className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* 顶栏：品牌字标 + 语言切换 */}
      <header className="relative z-10 flex items-center justify-between border-b border-rule px-6 sm:px-10 h-14">
        <span className="text-sm font-medium tracking-tight">{t("auth.brand")}</span>
        <LangToggle />
      </header>

      {/* 主区：大字标语压在地图上，表单面板浮于其上、偏左非对称。
          main 设为 pointer-events-none，让面板之外的区域把指针透传给背景图谱（可拖节点），
          只有表单面板自身重新接管事件。 */}
      <main className="relative z-10 flex-1 flex items-center pointer-events-none">
        <div className="w-full px-6 sm:px-10 md:pl-[9vw]">
          {/* 标语：单行不换行、字号加大、负字距收紧，前置橙色短条作为构图标记 */}
          <div className="mb-12 flex items-stretch gap-4">
            <span aria-hidden className="w-1.5 shrink-0 bg-accent" />
            <h1 className="whitespace-nowrap text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.1]">
              {t("auth.tagline")}
            </h1>
          </div>

          <div className="relative max-w-md border border-rule bg-paper rounded-2xl shadow-soft p-8 pointer-events-auto">
            {/* 你——地图上唯一的活动节点，钉在面板左上角 */}
            <span
              aria-hidden
              className="absolute left-0 top-0 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-4 ring-paper"
            />

            {/* folio 编号标签页：01 登录 / 02 注册 */}
            <div className="flex gap-8 border-b border-rule">
              <button onClick={() => setIsLogin(true)} className={tabClass(isLogin)}>
                <span className="tnum text-xs">01</span>
                <span className="text-sm font-medium">{t("auth.login")}</span>
              </button>
              <button onClick={() => setIsLogin(false)} className={tabClass(!isLogin)}>
                <span className="tnum text-xs">02</span>
                <span className="text-sm font-medium">{t("auth.register")}</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-7">
              <label className="block">
                <span className="block text-xs text-muted mb-2">{t("auth.email")}</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full bg-transparent border-0 border-b border-rule rounded-none px-0 py-2 text-ink placeholder-muted focus:outline-none focus:border-accent"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-muted mb-2">{t("auth.password")}</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full bg-transparent border-0 border-b border-rule rounded-none px-0 py-2 text-ink placeholder-muted focus:outline-none focus:border-accent"
                />
              </label>

              {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="self-start bg-accent text-accent-fg rounded-lg px-10 py-3 text-sm font-medium tracking-wide hover:opacity-90 disabled:opacity-50"
              >
                {loading ? t("common.processing") : isLogin ? t("auth.login") : t("auth.register")}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

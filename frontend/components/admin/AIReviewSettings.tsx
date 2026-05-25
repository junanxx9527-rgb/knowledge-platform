"use client";
import { useEffect, useState } from "react";
import {
  getAIConfig, updateAIConfig, testAIConfig,
  getReviewRubric, updateReviewRubric,
} from "@/lib/api";
import { useT } from "@/lib/i18n";

// 常见 OpenAI 兼容服务的快速填充（base_url / 模型以各家官方文档为准）
const PRESETS = [
  { name: "DeepSeek", base_url: "https://api.deepseek.com", model: "deepseek-chat" },
  { name: "智谱 GLM", base_url: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-flash" },
  { name: "Kimi", base_url: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k" },
  { name: "通义千问", base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
  { name: "硅基流动", base_url: "https://api.siliconflow.cn/v1", model: "deepseek-ai/DeepSeek-V3" },
];

function detail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "";
}

export default function AIReviewSettings() {
  const t = useT();
  const [loading, setLoading] = useState(true);

  // 接入配置
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [keyMasked, setKeyMasked] = useState<string | null>(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgSaved, setCfgSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // 评审标准
  const [rubric, setRubric] = useState("");
  const [savingRubric, setSavingRubric] = useState(false);
  const [rubricSaved, setRubricSaved] = useState(false);

  useEffect(() => {
    Promise.all([getAIConfig(), getReviewRubric()])
      .then(([c, r]) => {
        setBaseUrl(c.data.base_url);
        setModel(c.data.model);
        setKeyMasked(c.data.has_key ? c.data.key_masked : null);
        setRubric(r.data.rubric);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function saveConfig() {
    setSavingCfg(true);
    setCfgSaved(false);
    setTestMsg(null);
    try {
      const r = await updateAIConfig({
        base_url: baseUrl.trim(),
        model: model.trim(),
        // 留空 → 不覆盖已存 key
        api_key: keyInput.trim() ? keyInput.trim() : undefined,
      });
      setBaseUrl(r.data.base_url);
      setModel(r.data.model);
      setKeyMasked(r.data.has_key ? r.data.key_masked : null);
      setKeyInput("");
      setCfgSaved(true);
    } finally {
      setSavingCfg(false);
    }
  }

  async function runTest() {
    setTesting(true);
    setTestMsg(null);
    try {
      const r = await testAIConfig();
      setTestMsg({ ok: true, text: t("airev.testOk", { sample: r.data.sample || "ok" }) });
    } catch (e) {
      setTestMsg({ ok: false, text: t("airev.testFail", { err: detail(e) || t("airev.card.failGeneric") }) });
    } finally {
      setTesting(false);
    }
  }

  async function saveRubric() {
    setSavingRubric(true);
    setRubricSaved(false);
    try {
      const r = await updateReviewRubric(rubric);
      setRubric(r.data.rubric);
      setRubricSaved(true);
    } finally {
      setSavingRubric(false);
    }
  }

  if (loading) {
    return <div className="text-muted text-sm px-6 py-8">{t("common.loading")}</div>;
  }

  const inputCls =
    "w-full border border-rule bg-paper text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft";

  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-ink mb-1">{t("admin.nav.aiReview")}</h2>
      <p className="text-sm text-muted mb-6">{t("airev.settings.desc")}</p>

      {/* —— AI 接入 —— */}
      <div className="bg-paper rounded-xl border border-rule shadow-soft p-5 flex flex-col gap-4">
        <div>
          <div className="font-medium text-ink text-sm">{t("airev.conn.title")}</div>
          <div className="text-xs text-muted mt-0.5 leading-relaxed">{t("airev.conn.desc")}</div>
        </div>

        {/* 快速填充预设 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted mr-1">{t("airev.preset.label")}</span>
          {PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => { setBaseUrl(p.base_url); setModel(p.model); }}
              className="text-xs rounded-full border border-rule px-2.5 py-1 text-muted hover:bg-accent-soft hover:text-accent hover:border-accent/40"
            >
              {p.name}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="text-xs text-muted">{t("airev.field.baseUrl")}</span>
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.deepseek.com"
            className={`${inputCls} mt-1 tnum`}
            spellCheck={false}
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore
          />
        </label>

        <label className="block">
          <span className="text-xs text-muted">{t("airev.field.model")}</span>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="deepseek-chat"
            className={`${inputCls} mt-1 tnum`}
            spellCheck={false}
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore
          />
        </label>

        <label className="block">
          <span className="text-xs text-muted">{t("airev.field.apiKey")}</span>
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder={keyMasked ? t("airev.keySet", { masked: keyMasked }) : t("airev.keyEmpty")}
            className={`${inputCls} mt-1 tnum`}
            spellCheck={false}
            autoComplete="new-password"
            data-lpignore="true"
            data-1p-ignore
          />
          <span className="text-[11px] text-muted mt-1 block leading-snug">{t("airev.field.apiKeyHint")}</span>
        </label>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={saveConfig}
            disabled={savingCfg}
            className="bg-accent text-accent-fg rounded-lg px-5 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {savingCfg ? t("common.saving") : t("airev.saveConn")}
          </button>
          <button
            onClick={runTest}
            disabled={testing}
            className="rounded-lg border border-rule px-4 py-2 text-sm text-muted hover:bg-paper-2 hover:text-ink disabled:opacity-50"
          >
            {testing ? t("airev.testing") : t("airev.test")}
          </button>
          {cfgSaved && <span className="text-xs text-emerald-600 dark:text-emerald-400">{t("common.saved")}</span>}
        </div>
        {testMsg && (
          <div className={`text-xs leading-relaxed ${testMsg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
            {testMsg.text}
          </div>
        )}
        <div className="text-[11px] text-muted leading-snug border-t border-rule pt-3">{t("airev.conn.privacy")}</div>
      </div>

      {/* —— 评审标准 —— */}
      <div className="bg-paper rounded-xl border border-rule shadow-soft p-5 flex flex-col gap-3 mt-5">
        <div>
          <div className="font-medium text-ink text-sm">{t("airev.rubric.title")}</div>
          <div className="text-xs text-muted mt-0.5 leading-relaxed">{t("airev.rubric.desc")}</div>
        </div>
        <textarea
          value={rubric}
          onChange={(e) => setRubric(e.target.value)}
          rows={16}
          spellCheck={false}
          className="w-full border border-rule bg-paper text-ink rounded-lg px-3 py-2 text-xs leading-relaxed font-mono focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft resize-y"
        />
        <div className="text-[11px] text-muted leading-snug">{t("airev.rubric.placeholderHint")}</div>
        <div className="flex items-center gap-3">
          <button
            onClick={saveRubric}
            disabled={savingRubric}
            className="bg-accent text-accent-fg rounded-lg px-5 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {savingRubric ? t("common.saving") : t("airev.rubric.save")}
          </button>
          {rubricSaved && <span className="text-xs text-emerald-600 dark:text-emerald-400">{t("common.saved")}</span>}
        </div>
      </div>
    </div>
  );
}

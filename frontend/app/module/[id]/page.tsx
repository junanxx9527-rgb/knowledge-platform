"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import dynamic from "next/dynamic";
import {
  getModule,
  getMe,
  updateContent,
  updateModule,
  purchaseModule,
  Module,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import WalletButton from "@/components/WalletButton";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

const TYPE_OPTIONS = [
  { value: "tool", labelKey: "module.type.tool" },
  { value: "skill", labelKey: "module.type.skill" },
  { value: "principle", labelKey: "module.type.principle" },
];

export default function ModulePage() {
  const router = useRouter();
  const t = useT();
  const params = useParams();
  const id = params.id as string;
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);

  const [module, setModule] = useState<Module | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string>("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [priceInput, setPriceInput] = useState("");

  // 购买流程状态
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState("");

  // admin 可改公共模块；user 可改自己的私有模块；其余只读浏览
  const canModify =
    currentUser?.role === "admin" ||
    (!!module?.owner_user_id && module.owner_user_id === currentUser?.id);

  // 加载模块数据（只在 id 变化时运行）
  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    getMe().then((r) => setCurrentUser(r.data)).catch(() => {});
    getModule(id).then((res) => {
      setModule(res.data);
      setTitleInput(res.data.title);
      setPriceInput(String(res.data.price));
    }).catch(() => router.push("/graph"));
  }, [id, router, setCurrentUser]);

  // 自动保存内容（防抖 1.5s）
  const saveContent = useCallback(
    (() => {
      let timer: ReturnType<typeof setTimeout>;
      return (content: unknown) => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          setSaving(true);
          await updateContent(id, content);
          setSaving(false);
          setSavedAt(new Date().toLocaleTimeString());
        }, 1500);
      };
    })(),
    [id]
  );

  async function saveTitle() {
    if (!titleInput.trim() || titleInput === module?.title) {
      setEditingTitle(false);
      return;
    }
    await updateModule(id, { title: titleInput });
    setModule((m) => m ? { ...m, title: titleInput } : m);
    setEditingTitle(false);
  }

  async function savePrice() {
    if (!module) return;
    const p = Math.max(0, parseFloat(priceInput) || 0);
    if (p === module.price) { setPriceInput(String(module.price)); return; }
    const updated = await updateModule(id, { price: p });
    setModule(updated.data);
    setPriceInput(String(updated.data.price));
  }

  async function togglePublish() {
    if (!module) return;
    const updated = await updateModule(id, { is_published: !module.is_published });
    setModule(updated.data);
  }

  async function handlePurchase() {
    if (!module) return;
    setPurchasing(true);
    setPurchaseError("");
    try {
      const res = await purchaseModule(id);
      setModule(res.data);                 // 已解锁，返回完整内容
      const me = await getMe();            // 同步扣款后的余额
      setCurrentUser(me.data);
    } catch (e) {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setPurchaseError(detail || t("auth.error.generic"));
    } finally {
      setPurchasing(false);
    }
  }

  if (!module) {
    return <div className="flex h-screen items-center justify-center text-gray-400 dark:text-gray-500">{t("common.loading")}</div>;
  }

  const balance = currentUser?.balance ?? 0;
  const notEnough = balance < module.price;

  return (
    <div className="flex flex-col h-screen bg-white dark:bg-gray-900">
      {/* 顶部栏 */}
      <div className="flex items-center gap-3 px-6 py-3 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
        <button onClick={() => router.push("/graph")} className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 text-sm">
          {t("shell.backToGraph")}
        </button>

        <div className="w-px bg-gray-200 dark:bg-gray-700 h-5" />

        {/* 标题 */}
        {editingTitle && canModify ? (
          <input
            autoFocus
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && saveTitle()}
            className="text-lg font-semibold bg-transparent text-gray-800 dark:text-gray-100 border-b-2 border-blue-400 focus:outline-none px-1"
          />
        ) : (
          <h1
            className={`text-lg font-semibold text-gray-800 dark:text-gray-100 ${canModify ? "cursor-pointer hover:text-blue-600 dark:hover:text-blue-400" : ""}`}
            onClick={() => canModify && setEditingTitle(true)}
            title={canModify ? t("mod.editTitle") : undefined}
          >
            {module.title}
          </h1>
        )}

        {/* 类型选择 */}
        <select
          value={module.module_type}
          disabled={!canModify}
          onChange={async (e) => {
            if (!canModify) return;
            const updated = await updateModule(id, { module_type: e.target.value as Module["module_type"] });
            setModule(updated.data);
          }}
          className="border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 rounded-md px-2 py-1 text-xs text-gray-600 dark:text-gray-200 ml-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
          ))}
        </select>

        {/* 价格 */}
        {canModify ? (
          <div className="flex items-center gap-1 ml-2" title={t("mod.priceTitle")}>
            <span className="text-xs text-gray-400 dark:text-gray-500">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              onBlur={savePrice}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              className="w-20 border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 rounded-md px-2 py-1 text-xs text-gray-600 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>
        ) : module.price > 0 ? (
          <span
            className={`ml-2 px-2 py-0.5 rounded-full text-xs font-medium ${
              module.locked ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
            }`}
          >
            {module.locked ? t("mod.locked", { price: module.price.toFixed(2) }) : t("mod.unlocked", { price: module.price.toFixed(2) })}
          </span>
        ) : (
          <span className="ml-2 text-xs text-gray-400 dark:text-gray-500">{t("mod.free")}</span>
        )}

        <div className="ml-auto flex items-center gap-3">
          <WalletButton />

          {/* 只读标识 / 保存状态 */}
          <span className="text-xs text-gray-400 dark:text-gray-500">
            {!canModify ? t("mod.readonly") : saving ? t("common.saving") : savedAt ? t("mod.savedAt", { time: savedAt }) : ""}
          </span>

          {/* 发布状态 */}
          <button
            onClick={canModify ? togglePublish : undefined}
            disabled={!canModify}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              module.is_published
                ? "bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-500/15 dark:text-green-300 dark:hover:bg-green-500/25"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
            }`}
          >
            {module.is_published ? t("mod.published") : t("mod.draft")}
          </button>
        </div>
      </div>

      {/* 正文区 */}
      <div className="flex-1 overflow-y-auto">
        {module.locked ? (
          // ── 付费未解锁：试看片段 + 购买卡 ──────────────────────────
          <div className="flex flex-col">
            <div className="min-h-[120px]">
              <ModuleEditor key={`${module.id}-locked`} content={module.content} readOnly />
            </div>

            {/* 试看分隔 */}
            <div className="relative px-8">
              <div className="border-t border-dashed border-gray-300 dark:border-gray-600" />
              <span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-gray-900 px-3 text-xs text-gray-400 dark:text-gray-500">
                {t("mod.previewDivider")}
              </span>
            </div>

            {/* 购买卡 */}
            <div className="flex justify-center px-8 py-10">
              <div className="w-full max-w-md border border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10 rounded-2xl p-6 text-center">
                <div className="text-3xl mb-2">🔒</div>
                <div className="font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("mod.buyTitle")}</div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-5">{t("mod.buyDesc")}</p>

                <div className="flex justify-center gap-8 mb-5 text-sm">
                  <div>
                    <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t("mod.priceLabel2")}</div>
                    <div className="font-bold text-amber-600 dark:text-amber-400 text-lg">¥{module.price.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 dark:text-gray-500 mb-0.5">{t("mod.myBalance")}</div>
                    <div className={`font-bold text-lg ${notEnough ? "text-red-500 dark:text-red-400" : "text-gray-700 dark:text-gray-200"}`}>
                      ¥{balance.toFixed(2)}
                    </div>
                  </div>
                </div>

                <button
                  onClick={handlePurchase}
                  disabled={purchasing || notEnough}
                  className="w-full bg-amber-500 text-white rounded-xl py-2.5 text-sm font-medium hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {purchasing ? t("common.processing") : notEnough ? t("mod.notEnough") : t("mod.buyUnlock")}
                </button>

                {notEnough && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
                    {t("mod.notEnoughHint")}
                  </p>
                )}
                {purchaseError && (
                  <p className="text-xs text-red-500 dark:text-red-400 mt-3">{purchaseError}</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          // ── 完整内容（管理员可编辑，其余只读）──────────────────────
          <div className="h-full">
            <ModuleEditor
              key={`${module.id}-full`}
              content={module.content}
              onChange={canModify ? saveContent : undefined}
              readOnly={!canModify}
            />
          </div>
        )}
      </div>
    </div>
  );
}

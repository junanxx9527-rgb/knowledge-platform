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
import WalletButton from "@/components/WalletButton";

const ModuleEditor = dynamic(() => import("@/components/editor/ModuleEditor"), { ssr: false });

const TYPE_OPTIONS = [
  { value: "tool", label: "工具层" },
  { value: "skill", label: "技能层" },
  { value: "principle", label: "原理层" },
];

/** 从 axios 异常里取后端 detail 文案。 */
function errMsg(e: unknown): string {
  if (typeof e === "object" && e && "response" in e) {
    const r = (e as { response?: { data?: { detail?: string } } }).response;
    if (r?.data?.detail) return r.data.detail;
  }
  return "操作失败，请重试";
}

export default function ModulePage() {
  const router = useRouter();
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
      setPurchaseError(errMsg(e));
    } finally {
      setPurchasing(false);
    }
  }

  if (!module) {
    return <div className="flex h-screen items-center justify-center text-gray-400">加载中…</div>;
  }

  const balance = currentUser?.balance ?? 0;
  const notEnough = balance < module.price;

  return (
    <div className="flex flex-col h-screen bg-white">
      {/* 顶部栏 */}
      <div className="flex items-center gap-3 px-6 py-3 border-b border-gray-200 flex-shrink-0">
        <button onClick={() => router.push("/graph")} className="text-gray-400 hover:text-gray-600 text-sm">
          ← 返回图谱
        </button>

        <div className="w-px bg-gray-200 h-5" />

        {/* 标题 */}
        {editingTitle && canModify ? (
          <input
            autoFocus
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && saveTitle()}
            className="text-lg font-semibold border-b-2 border-blue-400 focus:outline-none px-1"
          />
        ) : (
          <h1
            className={`text-lg font-semibold text-gray-800 ${canModify ? "cursor-pointer hover:text-blue-600" : ""}`}
            onClick={() => canModify && setEditingTitle(true)}
            title={canModify ? "点击编辑标题" : undefined}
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
          className="border border-gray-200 rounded-md px-2 py-1 text-xs text-gray-600 ml-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {TYPE_OPTIONS.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>

        {/* 价格 */}
        {canModify ? (
          <div className="flex items-center gap-1 ml-2" title="模块价格，0 = 免费">
            <span className="text-xs text-gray-400">¥</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              onBlur={savePrice}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
              className="w-20 border border-gray-200 rounded-md px-2 py-1 text-xs text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>
        ) : module.price > 0 ? (
          <span
            className={`ml-2 px-2 py-0.5 rounded-full text-xs font-medium ${
              module.locked ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {module.locked ? `🔒 ¥${module.price.toFixed(2)}` : `✓ 已解锁 ¥${module.price.toFixed(2)}`}
          </span>
        ) : (
          <span className="ml-2 text-xs text-gray-400">免费</span>
        )}

        <div className="ml-auto flex items-center gap-3">
          <WalletButton />

          {/* 只读标识 / 保存状态 */}
          <span className="text-xs text-gray-400">
            {!canModify ? "只读浏览" : saving ? "保存中…" : savedAt ? `已保存 ${savedAt}` : ""}
          </span>

          {/* 发布状态 */}
          <button
            onClick={canModify ? togglePublish : undefined}
            disabled={!canModify}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              module.is_published
                ? "bg-green-100 text-green-700 hover:bg-green-200"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {module.is_published ? "已发布" : "草稿"}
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
              <div className="border-t border-dashed border-gray-300" />
              <span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-3 text-xs text-gray-400">
                以上为免费试看片段
              </span>
            </div>

            {/* 购买卡 */}
            <div className="flex justify-center px-8 py-10">
              <div className="w-full max-w-md border border-amber-200 bg-amber-50 rounded-2xl p-6 text-center">
                <div className="text-3xl mb-2">🔒</div>
                <div className="font-semibold text-gray-800 mb-1">购买后解锁完整内容</div>
                <p className="text-xs text-gray-500 mb-5">使用虚拟钱包余额一次性解锁，永久可读。</p>

                <div className="flex justify-center gap-8 mb-5 text-sm">
                  <div>
                    <div className="text-xs text-gray-400 mb-0.5">价格</div>
                    <div className="font-bold text-amber-600 text-lg">¥{module.price.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 mb-0.5">我的余额</div>
                    <div className={`font-bold text-lg ${notEnough ? "text-red-500" : "text-gray-700"}`}>
                      ¥{balance.toFixed(2)}
                    </div>
                  </div>
                </div>

                <button
                  onClick={handlePurchase}
                  disabled={purchasing || notEnough}
                  className="w-full bg-amber-500 text-white rounded-xl py-2.5 text-sm font-medium hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {purchasing ? "处理中…" : notEnough ? "余额不足" : "购买并解锁"}
                </button>

                {notEnough && (
                  <p className="text-xs text-gray-500 mt-3">
                    余额不足，点击右上角「💰 余额」充值后再购买。
                  </p>
                )}
                {purchaseError && (
                  <p className="text-xs text-red-500 mt-3">{purchaseError}</p>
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

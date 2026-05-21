"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  listSubmits, adminDeleteSubmit, batchDeleteSubmits, SubmitRequest,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const SEEN_KEY = "kp_submit_seen_ids";

const STATUS: Record<string, { label: string; cls: string }> = {
  pending:  { label: "待审核", cls: "bg-amber-100 text-amber-700" },
  approved: { label: "已通过", cls: "bg-green-100 text-green-700" },
  rejected: { label: "已驳回", cls: "bg-gray-200 text-gray-600" },
};

function errMsg(e: unknown): string {
  if (typeof e === "object" && e && "response" in e) {
    const r = (e as { response?: { data?: { detail?: string } } }).response;
    if (r?.data?.detail) return r.data.detail;
  }
  return "操作失败，请重试";
}

function fmt(t: string | null): string {
  return t ? new Date(t).toLocaleString() : "—";
}

function depositText(it: SubmitRequest): string {
  if (!it.deposit_paid) return "无押金";
  const amt = `¥${it.deposit_paid.toFixed(2)}`;
  if (it.status === "pending") return `${amt}（已冻结）`;
  return it.deposit_refunded ? `${amt}（已退还）` : `${amt}（已没收）`;
}

function RowMenu({
  x, y, it, onClose, onReview, onDelete,
}: {
  x: number; y: number; it: SubmitRequest;
  onClose: () => void; onReview: () => void; onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const pending = it.status === "pending";

  useEffect(() => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(x, window.innerWidth - r.width - 8),
      y: Math.min(y, window.innerHeight - r.height - 8),
    });
  }, [x, y]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="fixed z-[1200] bg-white border border-gray-200 rounded-xl shadow-xl py-1 min-w-[168px] select-none"
      style={{ left: pos.x, top: pos.y }}
    >
      <button
        onClick={onReview}
        className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
      >
        <span className="text-base">{pending ? "📝" : "👁"}</span>
        {pending ? "审核申请（跳图谱）" : "查看详情"}
      </button>
      <div className="border-t border-gray-100 my-1" />
      <button
        onClick={pending ? undefined : onDelete}
        disabled={pending}
        className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 flex items-center gap-2.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
      >
        <span className="text-base">🗑</span>
        删除记录
      </button>
      {pending && (
        <div className="px-4 pb-1.5 -mt-0.5 text-[11px] text-gray-400 leading-snug">
          待审核的申请需先审核
        </div>
      )}
    </div>
  );
}

export default function SubmitManagement() {
  const router = useRouter();
  const [items, setItems] = useState<SubmitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; it: SubmitRequest } | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const initRef = useRef(false);

  const [batchMode, setBatchMode] = useState(false);
  const [headerMenu, setHeaderMenu] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  const refreshPending = useGraphStore((s) => s.refreshPendingSubmits);

  function load() {
    listSubmits()
      .then((r) => {
        setItems(r.data);
        if (!initRef.current) {
          initRef.current = true;
          let seen: Set<string> | null = null;
          try {
            const raw = localStorage.getItem(SEEN_KEY);
            if (raw) seen = new Set<string>(JSON.parse(raw));
          } catch { /* ignore */ }
          if (seen) {
            const s = seen;
            setNewIds(new Set(r.data.filter((i) => !s.has(i.id)).map((i) => i.id)));
          }
          localStorage.setItem(SEEN_KEY, JSON.stringify(r.data.map((i) => i.id)));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    refreshPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!headerMenu) return;
    function onDown(e: MouseEvent) {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenu(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [headerMenu]);

  function openReview(it: SubmitRequest) {
    // 清掉「新到」高亮
    setNewIds((prev) => {
      if (!prev.has(it.id)) return prev;
      const n = new Set(prev);
      n.delete(it.id);
      return n;
    });
    // 跳到审核图谱页（待审：进入操作模式；已审：只读查看）
    router.push(`/admin/submit/${it.id}`);
  }

  function exitBatch() {
    setBatchMode(false);
    setHeaderMenu(false);
    setSelected(new Set());
  }

  async function doDelete(ids: string[]) {
    if (ids.length === 0) return;
    if (!window.confirm(`确认删除 ${ids.length} 条提交记录？删除后不可恢复。`)) return;
    setBusy(true);
    try {
      if (ids.length === 1) await adminDeleteSubmit(ids[0]);
      else await batchDeleteSubmits(ids);
      setMenu(null);
      exitBatch();
      load();
      refreshPending();
    } catch (e) {
      alert(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const deletable = items.filter((i) => i.status !== "pending");
  const allSelected = deletable.length > 0 && deletable.every((i) => selected.has(i.id));

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(deletable.map((i) => i.id)));
  }
  function toggleOne(id: string) {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  if (loading) {
    return <div className="text-gray-400 text-sm px-6 py-8">加载中…</div>;
  }

  const pendingCount = items.filter((i) => i.status === "pending").length;
  const newCount = items.filter((i) => newIds.has(i.id)).length;

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <h2 className="text-lg font-semibold text-gray-800 mb-1">模块管理</h2>
      <p className="text-sm text-gray-500 mb-6">
        用户提交的「私有 → 公共」模块发布申请共 {items.length} 条，其中 {pendingCount} 条待审核
        {newCount > 0 && <span className="text-red-500 font-medium">、{newCount} 条为新到</span>}。
        点击进入图谱审核界面查看模块与已有公共模块的关系，可在节点上「通过 / 驳回」。
        通过后该模块变公共模块，退还押金 + 按「发布奖励」配置发放奖金；驳回时可选择退还或没收押金。
      </p>

      {batchMode && (
        <div className="flex items-center gap-3 mb-3 bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5">
          <span className="text-sm text-blue-700">
            批量删除模式 · 已选中 <b>{selected.size}</b> 条
          </span>
          <button
            onClick={() => doDelete([...selected])}
            disabled={busy || selected.size === 0}
            className="px-3 py-1 rounded-lg bg-red-500 text-white text-xs font-medium hover:bg-red-600 disabled:opacity-50"
          >
            {busy ? "删除中…" : "删除选中"}
          </button>
          <button onClick={exitBatch} className="ml-auto text-xs text-gray-500 hover:text-gray-700">
            退出批量管理
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-6 py-12 text-center text-sm text-gray-400">
          暂无提交申请
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="w-12 px-2 py-3 text-center">
                  {batchMode ? (
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={deletable.length === 0}
                      title={deletable.length === 0 ? "没有可删除的记录" : "全选 / 取消全选"}
                      className="align-middle accent-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  ) : (
                    <div ref={headerMenuRef} className="relative inline-block">
                      <button
                        onClick={() => setHeaderMenu((o) => !o)}
                        title="批量操作"
                        className={`w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:bg-gray-200 ${
                          headerMenu ? "bg-gray-200" : ""
                        }`}
                      >
                        ⋯
                      </button>
                      {headerMenu && (
                        <div className="absolute top-7 left-0 z-[60] bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[140px]">
                          <button
                            onClick={() => { setBatchMode(true); setHeaderMenu(false); }}
                            className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <span className="text-base">🗑</span>
                            批量删除记录
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </th>
                <th className="text-left px-5 py-3 font-medium text-gray-600">模块</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">申请人</th>
                <th className="text-center px-4 py-3 font-medium text-gray-600">状态</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">押金</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">提交时间</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const st = STATUS[it.status] ?? STATUS.pending;
                const pending = it.status === "pending";
                const isNew = newIds.has(it.id);
                return (
                  <tr
                    key={it.id}
                    onClick={() => {
                      if (batchMode) {
                        if (!pending) toggleOne(it.id);
                      } else {
                        openReview(it);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setMenu({ x: e.clientX, y: e.clientY, it });
                    }}
                    className={`border-b border-gray-100 last:border-0 transition-colors ${
                      batchMode && pending ? "cursor-default" : "cursor-pointer"
                    } ${
                      selected.has(it.id)
                        ? "bg-blue-50"
                        : isNew
                        ? "bg-red-50 hover:bg-red-100"
                        : "hover:bg-gray-50"
                    }`}
                  >
                    <td
                      className="w-12 px-2 py-3 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {batchMode && (
                        <input
                          type="checkbox"
                          checked={selected.has(it.id)}
                          disabled={pending}
                          onChange={() => toggleOne(it.id)}
                          title={pending ? "待审核记录不可删除" : ""}
                          className="align-middle accent-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-30"
                        />
                      )}
                    </td>
                    <td className={`px-5 py-3 ${isNew ? "text-red-600 font-medium" : "text-gray-800"}`}>
                      {it.module_title}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{it.user_nickname || it.user_email}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{depositText(it)}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{fmt(it.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {items.length > 0 && (
        <p className="text-[11px] text-gray-400 mt-2">
          提示：点击记录跳到图谱审核界面；右键可删除单条；表头左上角 ⋯ 进入批量删除。
        </p>
      )}

      {menu && (
        <RowMenu
          x={menu.x}
          y={menu.y}
          it={menu.it}
          onClose={() => setMenu(null)}
          onReview={() => {
            const it = menu.it;
            setMenu(null);
            openReview(it);
          }}
          onDelete={() => {
            const id = menu.it.id;
            setMenu(null);
            doDelete([id]);
          }}
        />
      )}
    </div>
  );
}

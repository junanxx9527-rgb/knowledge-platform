"use client";
import { useEffect, useState } from "react";
import {
  listWalletTransactions, rechargeWallet, WalletTransaction, WalletTxType,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";

const QUICK_AMOUNTS = [10, 50, 100];

const TX_META: Record<WalletTxType, { label: string; icon: string; cls: string }> = {
  recharge:         { label: "充值",       icon: "💳", cls: "text-emerald-600" },
  purchase:         { label: "购买模块",   icon: "🛒", cls: "text-red-500" },
  iteration_reward: { label: "迭代奖励",   icon: "🎁", cls: "text-amber-600" },
  publish_reward:   { label: "发布奖励",   icon: "📤", cls: "text-amber-600" },
  deposit_freeze:   { label: "押金冻结",   icon: "🔒", cls: "text-gray-500" },
  deposit_refund:   { label: "押金退还",   icon: "🔓", cls: "text-emerald-600" },
  admin_grant:      { label: "管理员调整", icon: "⚙️", cls: "text-gray-500" },
};

function fmt(t: string): string {
  return new Date(t).toLocaleString();
}

/** 余额板块：当前余额 + 充值 + 流水明细。 */
export default function ProfileBalance() {
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);
  const [txs, setTxs] = useState<WalletTransaction[] | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");

  async function loadTxs() {
    try {
      const r = await listWalletTransactions();
      setTxs(r.data);
    } catch {
      setTxs([]);
    }
  }

  useEffect(() => {
    loadTxs();
  }, []);

  async function handleRecharge(amt: number) {
    if (!amt || amt <= 0) return;
    setBusy(true);
    try {
      const r = await rechargeWallet(amt);
      setCurrentUser(r.data);
      setAmount("");
      loadTxs();
    } finally {
      setBusy(false);
    }
  }

  if (!currentUser) return null;

  const filtered = txs?.filter((t) => {
    if (filter === "all") return true;
    if (filter === "in") return t.amount > 0;
    return t.amount < 0;
  });

  // 累计统计
  const totalIn = (txs || []).filter((t) => t.amount > 0).reduce((a, b) => a + b.amount, 0);
  const totalOut = (txs || []).filter((t) => t.amount < 0).reduce((a, b) => a + b.amount, 0);

  return (
    <div className="p-8 max-w-3xl">
      <h2 className="text-lg font-semibold text-gray-800 mb-5">账户余额</h2>

      {/* 余额卡片 */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <Stat label="当前余额" value={`¥${currentUser.balance.toFixed(2)}`} cls="text-amber-600" big />
        <Stat label="累计收入" value={`+¥${totalIn.toFixed(2)}`} cls="text-emerald-600" />
        <Stat label="累计支出" value={`¥${totalOut.toFixed(2)}`} cls="text-red-500" />
      </div>

      {/* 充值 */}
      <div className="border border-gray-200 rounded-xl p-5 mb-6">
        <div className="text-sm font-medium text-gray-700 mb-3">模拟充值（无真实扣款）</div>
        <div className="flex gap-2 mb-3">
          {QUICK_AMOUNTS.map((a) => (
            <button
              key={a}
              disabled={busy}
              onClick={() => handleRecharge(a)}
              className="flex-1 border border-gray-300 rounded-lg py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              +{a}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="number"
            min={0}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="自定义金额"
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
          />
          <button
            disabled={busy || !(parseFloat(amount) > 0)}
            onClick={() => handleRecharge(parseFloat(amount))}
            className="bg-amber-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-amber-600 disabled:opacity-50"
          >
            充值
          </button>
        </div>
      </div>

      {/* 流水明细 */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-medium text-gray-700">流水明细</div>
          <div className="flex gap-1 text-xs">
            <FilterBtn active={filter === "all"} onClick={() => setFilter("all")}>全部</FilterBtn>
            <FilterBtn active={filter === "in"} onClick={() => setFilter("in")}>收入</FilterBtn>
            <FilterBtn active={filter === "out"} onClick={() => setFilter("out")}>支出</FilterBtn>
          </div>
        </div>

        {txs === null ? (
          <div className="text-xs text-gray-400 py-8 text-center">加载中…</div>
        ) : (filtered || []).length === 0 ? (
          <div className="text-xs text-gray-400 py-12 text-center">暂无流水记录</div>
        ) : (
          <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl">
            {filtered!.map((tx) => {
              const meta = TX_META[tx.type] || { label: tx.type, icon: "•", cls: "text-gray-500" };
              const isIn = tx.amount > 0;
              return (
                <li key={tx.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="text-xl shrink-0">{meta.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-gray-800 truncate">
                      {meta.label}
                      {tx.ref_title && <span className="text-gray-500"> · {tx.ref_title}</span>}
                    </div>
                    {tx.note && <div className="text-[11px] text-gray-400 truncate">{tx.note}</div>}
                    <div className="text-[11px] text-gray-400">{fmt(tx.created_at)}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-sm font-semibold ${isIn ? "text-emerald-600" : "text-red-500"}`}>
                      {isIn ? "+" : ""}¥{tx.amount.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-gray-400">余额 ¥{tx.balance_after.toFixed(2)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({
  label, value, cls, big,
}: { label: string; value: string; cls: string; big?: boolean }) {
  return (
    <div className="border border-gray-200 rounded-xl p-4 bg-white">
      <div className="text-xs text-gray-400 mb-1">{label}</div>
      <div className={`${big ? "text-2xl" : "text-lg"} font-bold ${cls}`}>{value}</div>
    </div>
  );
}

function FilterBtn({
  active, onClick, children,
}: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 rounded-full ${
        active
          ? "bg-blue-100 text-blue-700 font-medium"
          : "text-gray-500 hover:bg-gray-100"
      }`}
    >
      {children}
    </button>
  );
}

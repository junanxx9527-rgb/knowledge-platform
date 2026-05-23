"use client";
import { useEffect, useState } from "react";
import {
  listWalletTransactions, rechargeWallet, WalletTransaction, WalletTxType,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const QUICK_AMOUNTS = [10, 50, 100];

const TX_META: Record<WalletTxType, { labelKey: string; icon: string }> = {
  recharge:         { labelKey: "bal.tx.recharge",         icon: "💳" },
  purchase:         { labelKey: "bal.tx.purchase",         icon: "🛒" },
  iteration_reward: { labelKey: "bal.tx.iteration_reward", icon: "🎁" },
  publish_reward:   { labelKey: "bal.tx.publish_reward",   icon: "📤" },
  deposit_freeze:   { labelKey: "bal.tx.deposit_freeze",   icon: "🔒" },
  deposit_refund:   { labelKey: "bal.tx.deposit_refund",   icon: "🔓" },
  admin_grant:      { labelKey: "bal.tx.admin_grant",      icon: "⚙️" },
};

function fmt(t: string): string {
  return new Date(t).toLocaleString();
}

/** 余额板块：当前余额 + 充值 + 流水明细。 */
export default function ProfileBalance() {
  const t = useT();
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
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  const filtered = txs?.filter((tx) => {
    if (filter === "all") return true;
    if (filter === "in") return tx.amount > 0;
    return tx.amount < 0;
  });

  // 累计统计
  const totalIn = (txs || []).filter((tx) => tx.amount > 0).reduce((a, b) => a + b.amount, 0);
  const totalOut = (txs || []).filter((tx) => tx.amount < 0).reduce((a, b) => a + b.amount, 0);

  return (
    <div className="p-8 max-w-3xl">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-5">{t("section.balance")}</h2>

      {/* 余额卡片 */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <Stat label={t("wallet.current")} value={`¥${currentUser.balance.toFixed(2)}`} cls="text-amber-600 dark:text-amber-400" big />
        <Stat label={t("bal.totalIn")} value={`+¥${totalIn.toFixed(2)}`} cls="text-emerald-600 dark:text-emerald-400" />
        <Stat label={t("bal.totalOut")} value={`¥${totalOut.toFixed(2)}`} cls="text-red-500 dark:text-red-400" />
      </div>

      {/* 充值 */}
      <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-5 mb-6">
        <div className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">{t("wallet.recharge.label")}</div>
        <div className="flex gap-2 mb-3">
          {QUICK_AMOUNTS.map((a) => (
            <button
              key={a}
              disabled={busy}
              onClick={() => handleRecharge(a)}
              className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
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
            placeholder={t("wallet.custom")}
            className="flex-1 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
          />
          <button
            disabled={busy || !(parseFloat(amount) > 0)}
            onClick={() => handleRecharge(parseFloat(amount))}
            className="bg-amber-500 text-white rounded-lg px-5 py-2 text-sm font-medium hover:bg-amber-600 disabled:opacity-50"
          >
            {t("wallet.recharge")}
          </button>
        </div>
      </div>

      {/* 流水明细 */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-medium text-gray-700 dark:text-gray-200">{t("bal.txTitle")}</div>
          <div className="flex gap-1 text-xs">
            <FilterBtn active={filter === "all"} onClick={() => setFilter("all")}>{t("bal.all")}</FilterBtn>
            <FilterBtn active={filter === "in"} onClick={() => setFilter("in")}>{t("bal.in")}</FilterBtn>
            <FilterBtn active={filter === "out"} onClick={() => setFilter("out")}>{t("bal.out")}</FilterBtn>
          </div>
        </div>

        {txs === null ? (
          <div className="text-xs text-gray-400 dark:text-gray-500 py-8 text-center">{t("common.loading")}</div>
        ) : (filtered || []).length === 0 ? (
          <div className="text-xs text-gray-400 dark:text-gray-500 py-12 text-center">{t("bal.noTx")}</div>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl">
            {filtered!.map((tx) => {
              const meta = TX_META[tx.type] || { labelKey: tx.type, icon: "•" };
              const isIn = tx.amount > 0;
              return (
                <li key={tx.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="text-xl shrink-0">{meta.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-gray-800 dark:text-gray-100 truncate">
                      {t(meta.labelKey)}
                      {tx.ref_title && <span className="text-gray-500 dark:text-gray-400"> · {tx.ref_title}</span>}
                    </div>
                    {tx.note && <div className="text-[11px] text-gray-400 dark:text-gray-500 truncate">{tx.note}</div>}
                    <div className="text-[11px] text-gray-400 dark:text-gray-500">{fmt(tx.created_at)}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-sm font-semibold ${isIn ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                      {isIn ? "+" : ""}¥{tx.amount.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-gray-400 dark:text-gray-500">{t("bal.balanceAfter", { amt: tx.balance_after.toFixed(2) })}</div>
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
    <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-4 bg-white dark:bg-gray-800">
      <div className="text-xs text-gray-400 dark:text-gray-500 mb-1">{label}</div>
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
          ? "bg-blue-100 text-blue-700 font-medium dark:bg-blue-500/20 dark:text-blue-300"
          : "text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
      }`}
    >
      {children}
    </button>
  );
}

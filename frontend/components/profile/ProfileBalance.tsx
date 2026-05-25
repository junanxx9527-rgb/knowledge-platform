"use client";
import { useEffect, useState } from "react";
import {
  listWalletTransactions, rechargeWallet, WalletTransaction, WalletTxType,
} from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";

const QUICK_AMOUNTS = [10, 50, 100];

const TX_META: Record<WalletTxType, { labelKey: string }> = {
  recharge:         { labelKey: "bal.tx.recharge" },
  purchase:         { labelKey: "bal.tx.purchase" },
  iteration_reward: { labelKey: "bal.tx.iteration_reward" },
  publish_reward:   { labelKey: "bal.tx.publish_reward" },
  deposit_freeze:   { labelKey: "bal.tx.deposit_freeze" },
  deposit_refund:   { labelKey: "bal.tx.deposit_refund" },
  admin_grant:      { labelKey: "bal.tx.admin_grant" },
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
      <h2 className="text-lg font-semibold text-ink mb-5">{t("section.balance")}</h2>

      {/* 余额卡片 */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <Stat label={t("wallet.current")} value={`¥${currentUser.balance.toFixed(2)}`} cls="text-amber-600 dark:text-amber-400" big />
        <Stat label={t("bal.totalIn")} value={`+¥${totalIn.toFixed(2)}`} cls="text-emerald-600 dark:text-emerald-400" />
        <Stat label={t("bal.totalOut")} value={`¥${totalOut.toFixed(2)}`} cls="text-red-600 dark:text-red-400" />
      </div>

      {/* 充值 */}
      <div className="border border-rule rounded-xl p-5 mb-6 bg-paper shadow-soft">
        <div className="text-sm font-medium text-ink mb-3">{t("wallet.recharge.label")}</div>
        <div className="flex gap-2 mb-3">
          {QUICK_AMOUNTS.map((a) => (
            <button
              key={a}
              disabled={busy}
              onClick={() => handleRecharge(a)}
              className="flex-1 border border-rule rounded-lg py-2 text-sm text-ink tnum hover:bg-paper-2 hover:border-accent transition-colors disabled:opacity-50"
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
            className="flex-1 border border-rule bg-paper text-ink placeholder-muted rounded-lg px-3 py-2 text-sm tnum focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
          />
          <button
            disabled={busy || !(parseFloat(amount) > 0)}
            onClick={() => handleRecharge(parseFloat(amount))}
            className="bg-accent text-accent-fg rounded-lg px-5 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {t("wallet.recharge")}
          </button>
        </div>
      </div>

      {/* 流水明细 */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-medium text-ink">{t("bal.txTitle")}</div>
          <div className="flex gap-1 text-xs">
            <FilterBtn active={filter === "all"} onClick={() => setFilter("all")}>{t("bal.all")}</FilterBtn>
            <FilterBtn active={filter === "in"} onClick={() => setFilter("in")}>{t("bal.in")}</FilterBtn>
            <FilterBtn active={filter === "out"} onClick={() => setFilter("out")}>{t("bal.out")}</FilterBtn>
          </div>
        </div>

        {txs === null ? (
          <div className="text-xs text-muted py-8 text-center">{t("common.loading")}</div>
        ) : (filtered || []).length === 0 ? (
          <div className="text-xs text-muted py-12 text-center">{t("bal.noTx")}</div>
        ) : (
          <ul className="divide-y divide-rule border border-rule rounded-xl bg-paper shadow-soft overflow-hidden">
            {filtered!.map((tx) => {
              const meta = TX_META[tx.type] || { labelKey: tx.type };
              const isIn = tx.amount > 0;
              return (
                <li key={tx.id} className="flex items-center gap-3 px-4 py-3">
                  {/* 收支方向：1px 短竖条代替原 emoji 图标，绿=入 / 红=出 */}
                  <span
                    aria-hidden
                    className={`w-0.5 self-stretch shrink-0 ${isIn ? "bg-emerald-500" : "bg-red-500"}`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-ink truncate">
                      {t(meta.labelKey)}
                      {tx.ref_title && <span className="text-muted"> · {tx.ref_title}</span>}
                    </div>
                    {tx.note && <div className="text-[11px] text-muted truncate">{tx.note}</div>}
                    <div className="text-[11px] text-muted tnum">{fmt(tx.created_at)}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-sm font-semibold tnum ${isIn ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                      {isIn ? "+" : ""}¥{tx.amount.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-muted tnum">{t("bal.balanceAfter", { amt: tx.balance_after.toFixed(2) })}</div>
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
    <div className="border border-rule rounded-xl p-4 bg-paper shadow-soft">
      <div className="text-xs text-muted mb-1">{label}</div>
      <div className={`${big ? "text-2xl" : "text-lg"} font-bold tnum ${cls}`}>{value}</div>
    </div>
  );
}

function FilterBtn({
  active, onClick, children,
}: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 rounded-full transition-colors ${
        active
          ? "bg-accent-soft text-accent font-medium"
          : "text-muted hover:bg-paper-2"
      }`}
    >
      {children}
    </button>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getModuleContributors } from "@/lib/api";
import type { ModuleContributor, ModuleContributors } from "@/lib/api";
import Avatar from "@/components/Avatar";
import { useGraphStore } from "@/lib/store";

interface Props {
  moduleId: string;
  moduleTitle: string;
  onClose: () => void;
}

function fmt(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    return iso;
  }
}

/** 贡献百分比展示：当前为占位符，后期接公式后直接填值。 */
function percentText(p: number | null): string {
  return p === null || p === undefined ? "—" : `${(p * 100).toFixed(1)}%`;
}

function ContributorRow({
  c,
  onContextMenu,
  onOpenProfile,
  isSelf,
}: {
  c: ModuleContributor;
  onContextMenu: (e: React.MouseEvent, c: ModuleContributor) => void;
  onOpenProfile: (c: ModuleContributor) => void;
  isSelf: boolean;
}) {
  const tip = isSelf ? "进入我的主页" : "进入 TA 的主页";
  return (
    <div
      onContextMenu={(e) => onContextMenu(e, c)}
      onClick={() => onOpenProfile(c)}
      title={tip}
      className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 cursor-pointer select-none"
    >
      <Avatar
        user={{ email: c.email, avatar_url: c.avatar_url, nickname: c.nickname }}
        size={36}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-800 truncate hover:text-blue-600">
            {c.nickname || c.email}
          </span>
          <span className="text-xs text-gray-400 shrink-0">{fmt(c.at)}</span>
        </div>
        <div className="text-xs text-gray-500 mt-0.5">
          贡献占比 <span className="font-mono text-gray-700">{percentText(c.contribution_percent)}</span>
        </div>
      </div>
    </div>
  );
}

export default function ContributorsDialog({ moduleId, moduleTitle, onClose }: Props) {
  const router = useRouter();
  const currentUser = useGraphStore((s) => s.currentUser);
  const [data, setData] = useState<ModuleContributors | null>(null);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<{ x: number; y: number; contributor: ModuleContributor } | null>(null);
  const [viewing, setViewing] = useState<ModuleContributor | null>(null);

  function goProfile(c: ModuleContributor) {
    if (currentUser?.id === c.user_id) router.push("/profile");
    else router.push(`/profile/${c.user_id}`);
  }

  useEffect(() => {
    let cancelled = false;
    getModuleContributors(moduleId)
      .then((r) => { if (!cancelled) setData(r.data); })
      .catch(() => { if (!cancelled) setError("加载贡献者信息失败"); });
    return () => { cancelled = true; };
  }, [moduleId]);

  useEffect(() => {
    function dismiss() { setMenu(null); }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (menu) setMenu(null);
        else if (viewing) setViewing(null);
        else onClose();
      }
    }
    window.addEventListener("click", dismiss);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", dismiss);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu, viewing, onClose]);

  function openRowMenu(e: React.MouseEvent, c: ModuleContributor) {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, contributor: c });
  }

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white border border-gray-200 rounded-xl shadow-xl w-[520px] max-w-[94vw] max-h-[86vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 flex-shrink-0">
          <div className="min-w-0">
            <span className="font-semibold text-gray-800">模块详情</span>
            <span className="text-sm text-gray-400 ml-2 truncate">{moduleTitle}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-sm shrink-0">
            ✕
          </button>
        </div>

        <div className="px-4 py-3 overflow-y-auto flex-1">
          {!data && !error && (
            <div className="text-center text-sm text-gray-400 py-12">加载中…</div>
          )}
          {error && (
            <div className="text-center text-sm text-red-500 py-12">{error}</div>
          )}
          {data && (
            <>
              <div className="mb-3">
                <div className="text-xs font-semibold text-gray-500 px-1 mb-1">🌱 铸块者</div>
                <ContributorRow
                  c={data.creator}
                  onContextMenu={openRowMenu}
                  onOpenProfile={goProfile}
                  isSelf={currentUser?.id === data.creator.user_id}
                />
              </div>

              <div className="mb-3">
                <div className="text-xs font-semibold text-gray-500 px-1 mb-1">
                  🔀 迭代者（{data.iterators.length}）
                </div>
                {data.iterators.length === 0 ? (
                  <div className="text-center text-xs text-gray-400 py-6 border border-dashed border-gray-200 rounded-lg">
                    暂无通过审核的迭代记录
                  </div>
                ) : (
                  <div>
                    {data.iterators.map((it) => (
                      <ContributorRow
                        key={it.iteration_id ?? it.user_id}
                        c={it}
                        onContextMenu={openRowMenu}
                        onOpenProfile={goProfile}
                        isSelf={currentUser?.id === it.user_id}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="text-[11px] text-gray-400 text-center pt-2 leading-relaxed">
                💡 点击任一行进入 TA 的主页 · 右键可「查看详情」
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end px-5 py-3 border-t border-gray-100 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
          >
            关闭
          </button>
        </div>
      </div>

      {menu && (
        <div
          className="fixed z-[1200] bg-white border border-gray-200 rounded-xl shadow-xl py-1 min-w-[160px] select-none"
          style={{
            left: Math.min(menu.x, window.innerWidth - 180),
            top: Math.min(menu.y, window.innerHeight - 80),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => { setViewing(menu.contributor); setMenu(null); }}
            className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
          >
            <span className="text-base">📄</span>
            查看详情
          </button>
        </div>
      )}

      {viewing && (
        <div
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/30"
          onClick={(e) => { if (e.target === e.currentTarget) setViewing(null); }}
        >
          <div className="bg-white border border-gray-200 rounded-xl shadow-xl w-[460px] max-w-[92vw] max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <div className="min-w-0">
                <span className="font-semibold text-gray-800">
                  {viewing.role === "creator" ? "铸块者详情" : "迭代说明"}
                </span>
                <span className="text-xs text-gray-400 ml-2 truncate">{viewing.email}</span>
              </div>
              <button onClick={() => setViewing(null)} className="text-gray-400 hover:text-gray-600 text-sm">
                ✕
              </button>
            </div>
            <div className="px-5 py-4 overflow-y-auto flex-1">
              <div className="text-xs text-gray-400 mb-2">
                {viewing.role === "creator" ? "创建时间" : "通过时间"}：{fmt(viewing.at)}
              </div>
              {viewing.role === "creator" ? (
                <div className="text-sm text-gray-500 italic">
                  该用户为模块的原始铸块者，无迭代说明。
                </div>
              ) : viewing.intro ? (
                <div className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {viewing.intro}
                </div>
              ) : (
                <div className="text-sm text-gray-400 italic">（迭代说明为空）</div>
              )}
            </div>
            <div className="flex items-center justify-end px-5 py-3 border-t border-gray-100">
              <button
                onClick={() => setViewing(null)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getMe } from "@/lib/api";
import { useGraphStore } from "@/lib/store";
import ProfileInfo from "@/components/profile/ProfileInfo";
import ProfilePortfolio from "@/components/profile/ProfilePortfolio";
import ProfileApplications from "@/components/profile/ProfileApplications";
import ProfileBalance from "@/components/profile/ProfileBalance";
import ProfileSettings from "@/components/profile/ProfileSettings";

// 个人主页导航项；以后新增板块（如通知）往这里加一条。
const SECTIONS = [
  { key: "info", label: "个人资料", icon: "👤", render: () => <ProfileInfo /> },
  { key: "portfolio", label: "作品集", icon: "📁", render: () => <ProfilePortfolio /> },
  { key: "applications", label: "申请进度", icon: "📝", render: () => <ProfileApplications /> },
  { key: "balance", label: "账户余额", icon: "💰", render: () => <ProfileBalance /> },
  { key: "settings", label: "设置", icon: "⚙️", render: () => <ProfileSettings /> },
];

export default function ProfilePage() {
  const router = useRouter();
  const currentUser = useGraphStore((s) => s.currentUser);
  const setCurrentUser = useGraphStore((s) => s.setCurrentUser);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(SECTIONS[0].key);

  useEffect(() => {
    if (!localStorage.getItem("token")) { router.push("/"); return; }
    getMe()
      .then((r) => { setCurrentUser(r.data); setReady(true); })
      .catch(() => router.push("/"));
  }, [router, setCurrentUser]);

  if (!ready || !currentUser) {
    return <div className="flex h-screen items-center justify-center text-gray-400">加载中…</div>;
  }

  const current = SECTIONS.find((s) => s.key === active) ?? SECTIONS[0];

  return (
    <div className="h-screen bg-gray-50 flex flex-col">
      {/* 顶栏 */}
      <div className="bg-white border-b border-gray-200 px-6 py-3 flex items-center gap-4 flex-shrink-0">
        <button
          onClick={() => router.push("/graph")}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          ← 返回图谱
        </button>
        <span className="font-semibold text-gray-800">个人主页</span>
        {currentUser.role === "admin" && (
          <span className="px-2 py-0.5 bg-blue-100 text-blue-600 rounded text-xs font-medium">管理员</span>
        )}
        <button
          onClick={() => { localStorage.removeItem("token"); setCurrentUser(null); router.push("/"); }}
          className="ml-auto text-xs text-gray-400 hover:text-gray-600"
        >
          退出登录
        </button>
      </div>

      {/* 主体：左侧导航 + 右侧内容 */}
      <div className="flex flex-1 overflow-hidden">
        <nav className="w-52 bg-white border-r border-gray-200 p-3 flex flex-col gap-1 flex-shrink-0">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setActive(s.key)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                active === s.key
                  ? "bg-blue-50 text-blue-700 font-medium"
                  : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              <span>{s.icon}</span>
              {s.label}
            </button>
          ))}
        </nav>

        <main className="flex-1 overflow-y-auto">
          {current.render()}
        </main>
      </div>
    </div>
  );
}

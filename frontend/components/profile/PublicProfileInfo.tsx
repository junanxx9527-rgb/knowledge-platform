"use client";
import Avatar from "@/components/Avatar";
import type { PublicUser } from "@/lib/api";

/** 他人主页的「个人资料」板块：纯只读展示。 */
export default function PublicProfileInfo({ user }: { user: PublicUser }) {
  const role = user.role === "admin" ? "管理员" : "普通用户";
  const joined = new Date(user.created_at).toLocaleDateString();
  return (
    <div className="p-8 max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-800 mb-6">个人资料</h2>
      <div className="flex items-center gap-5 mb-8">
        <Avatar user={user} size={72} />
        <div>
          <div className="text-lg font-semibold text-gray-800">
            {user.nickname || user.email}
          </div>
          <div className="text-xs text-gray-400 mt-1">{user.email}</div>
        </div>
      </div>
      <div className="space-y-5">
        <Field label="账号身份">
          <span className="inline-block px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs">{role}</span>
        </Field>
        <Field label="注册时间">
          <span className="text-sm text-gray-500">{joined}</span>
        </Field>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-gray-500 mb-1.5">{label}</label>
      {children}
    </div>
  );
}

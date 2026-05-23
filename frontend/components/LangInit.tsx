"use client";
import { useEffect } from "react";
import { getStoredLang, useLangStore } from "@/lib/i18n";

/**
 * 挂在根布局里：
 * - 客户端挂载时按 localStorage 同步一次语言偏好（store 默认中文）。
 * - 语言变化时同步更新浏览器标签页标题（layout 的 metadata 是静态中文，
 *   切英文后这里把 document.title 改掉）。
 * 本身不渲染 DOM。
 */
export default function LangInit() {
  const lang = useLangStore((s) => s.lang);

  useEffect(() => {
    useLangStore.getState().setLang(getStoredLang());
  }, []);

  useEffect(() => {
    document.title = lang === "zh" ? "知识平台" : "Knowledge Platform";
  }, [lang]);

  return null;
}

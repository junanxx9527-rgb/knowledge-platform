import type { Metadata } from "next";
import "./globals.css";
import ThemeWatcher from "@/components/ThemeWatcher";
import LangInit from "@/components/LangInit";

export const metadata: Metadata = {
  title: "知识平台",
  description: "模块化知识图谱平台",
};

// 首屏防闪烁：在 React 接管前同步读取偏好并给 <html> 打上 .dark，
// 否则刷新时会先闪一下浅色再切深色。逻辑须与 lib/theme.ts 保持一致（共用 "theme" 键）。
const themeInitScript = `(function(){try{var m=localStorage.getItem('theme');if(m!=='light'&&m!=='dark')m='system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(_){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <ThemeWatcher />
        <LangInit />
        {children}
      </body>
    </html>
  );
}

"use client";
import { useEditor, EditorContent, Editor } from "@tiptap/react";
import { marked } from "marked";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "@tiptap/extension-image";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight, common } from "lowlight";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";

const lowlight = createLowlight(common);

/** 粗略判断一段纯文本是否是 Markdown：含标题/列表/有序列表/引用/围栏代码/粗体/链接任一即视为是。 */
function looksLikeMarkdown(text: string): boolean {
  return (
    /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)/.test(text) ||
    /\*\*[^*\n]+\*\*/.test(text) ||
    /\[[^\]]+\]\([^)]+\)/.test(text)
  );
}

type TMark = { type: string; attrs?: Record<string, unknown> };
type TNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: TMark[];
  content?: TNode[];
};

// ── Tiptap JSON → Markdown 源文本（Obsidian 式：把内容统一还原成 md 源）──────
// 块级结构（标题/列表/引用/代码块）还原成 markdown 标记，行内（加粗/斜体/行内码/
// 删除线/链接）还原成对应符号；text 里本就字面写的 ** ` 等也原样保留。
// 这样整篇再交给 marked 渲染时，「半生不熟」的旧数据（块级已是节点、行内还是死文本）
// 和纯文本 md、干净富文本三种状态都能被统一、正确地渲染。
function inlineToMarkdown(node: TNode): string {
  if (node.type === "text") {
    let t = node.text ?? "";
    const marks = node.marks ?? [];
    const has = (n: string) => marks.some((m) => m.type === n);
    if (has("code")) return "`" + t + "`"; // 行内码内不再叠加其它标记
    if (has("strike")) t = "~~" + t + "~~";
    if (has("bold")) t = "**" + t + "**";
    if (has("italic")) t = "*" + t + "*";
    const link = marks.find((m) => m.type === "link");
    if (link) t = "[" + t + "](" + (link.attrs?.href ?? "") + ")";
    return t;
  }
  if (node.type === "hardBreak") return "  \n";
  if (node.type === "image") return `![${node.attrs?.alt ?? ""}](${node.attrs?.src ?? ""})`;
  return (node.content ?? []).map(inlineToMarkdown).join("");
}

function blockToMarkdown(node: TNode): string {
  switch (node.type) {
    case "heading":
      return "#".repeat(Number(node.attrs?.level) || 1) + " " + (node.content ?? []).map(inlineToMarkdown).join("");
    case "paragraph":
      return (node.content ?? []).map(inlineToMarkdown).join("");
    case "codeBlock": {
      const lang = (node.attrs?.language as string) ?? "";
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return "```" + lang + "\n" + code + "\n```";
    }
    case "blockquote":
      return (node.content ?? [])
        .map(blockToMarkdown)
        .join("\n\n")
        .split("\n")
        .map((l) => "> " + l)
        .join("\n");
    case "bulletList":
    case "orderedList": {
      const ordered = node.type === "orderedList";
      const start = Number(node.attrs?.start) || 1;
      return (node.content ?? [])
        .map((li, i) => {
          const marker = ordered ? `${start + i}. ` : "- ";
          const pad = " ".repeat(marker.length);
          return (li.content ?? [])
            .map(blockToMarkdown)
            .map((blk, j) => {
              const lines = blk.split("\n");
              return j === 0 ? marker + lines.join("\n" + pad) : lines.map((l) => pad + l).join("\n");
            })
            .join("\n");
        })
        .join("\n");
    }
    case "horizontalRule":
      return "---";
    default:
      return (node.content ?? []).map(inlineToMarkdown).join("");
  }
}

function docToMarkdown(doc: TNode): string {
  return (doc.content ?? []).map(blockToMarkdown).join("\n\n");
}

interface Props {
  content: unknown;
  onChange?: (content: unknown) => void;
  readOnly?: boolean;
}

export default function ModuleEditor({ content, onChange, readOnly = false }: Props) {
  const t = useT();
  const savedRef = useRef(false);
  // handlePaste 在 useEditor 初始化时闭包捕获，此 ref 让它拿到最新的 editor 实例
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      Placeholder.configure({ placeholder: t("editor.placeholder") }),
      Image,
      CodeBlockLowlight.configure({ lowlight }),
    ],
    editable: !readOnly,
    content: (content as object) ?? "",
    editorProps: {
      // 粘贴纯文本 Markdown 时自动转富文本（整段粘贴不会触发 Tiptap 的输入规则）。
      // 仅当「剪贴板没有 text/html（即来自 .md / 代码块的原始文本）+ 内容像 Markdown」
      // 时介入；普通文本、从网页复制的富文本一律走默认逻辑，避免被误转。
      // marked 产物交给 Tiptap 按 schema 解析，<script> 等非法节点会被自动丢弃，安全。
      handlePaste(_view, event) {
        const ed = editorRef.current;
        if (!ed) return false;
        if (event.clipboardData?.getData("text/html")) return false;
        const text = event.clipboardData?.getData("text/plain") ?? "";
        if (!text || !looksLikeMarkdown(text)) return false;
        const html = marked.parse(text, { async: false }) as string;
        ed.chain().focus().insertContent(html).run();
        return true;
      },
    },
    onUpdate({ editor }) {
      if (onChange) {
        onChange(editor.getJSON());
        savedRef.current = false;
      }
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    if (editor) editor.setEditable(!readOnly);
  }, [editor, readOnly]);

  // 初始内容变化时同步（比如从服务器加载后）
  useEffect(() => {
    if (editor && content && !savedRef.current) {
      // Obsidian 式渲染：无论内容是纯文本 md、半转过的（块级是节点但行内仍是 ** 死文本）、
      // 还是干净富文本，统一序列化回 markdown 源 → 整篇过 marked → 渲染。
      // 这样标题/列表/加粗/行内码等块级+行内都由同一个解析器处理，视觉上彻底区分开。
      // emitUpdate:false → 纯展示层渲染，不回写数据库（只读访客也生效）；
      // owner/admin 一旦编辑，渲染后的富文本会随自动保存自然持久化。
      const md = docToMarkdown(content as TNode);
      if (md.trim() && looksLikeMarkdown(md)) {
        const html = marked.parse(md, { async: false }) as string;
        editor.commands.setContent(html, { emitUpdate: false });
      } else {
        editor.commands.setContent(content as object, { emitUpdate: false });
      }
      savedRef.current = true;
    }
  }, [editor, content]);

  if (!editor) return null;

  return (
    <div className="flex flex-col h-full">
      {/* 工具栏（只读时隐藏） */}
      {!readOnly && <div className="flex flex-wrap gap-1 px-4 py-2 border-b border-rule bg-paper-2">
        <ToolBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} label="B" title={t("editor.t.bold")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} label="I" title={t("editor.t.italic")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} label="S̶" title={t("editor.t.strike")} />
        <div className="w-px bg-rule mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive("heading", { level: 1 })} label="H1" title={t("editor.t.h1")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} label="H2" title={t("editor.t.h2")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })} label="H3" title={t("editor.t.h3")} />
        <div className="w-px bg-rule mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} label={t("editor.l.bulletList")} title={t("editor.t.bulletList")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")} label={t("editor.l.orderedList")} title={t("editor.t.orderedList")} />
        <div className="w-px bg-rule mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive("codeBlock")} label={t("editor.l.codeBlock")} title={t("editor.t.codeBlock")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive("blockquote")} label={t("editor.l.quote")} title={t("editor.t.quote")} />
        <div className="w-px bg-rule mx-1" />
        <ToolBtn
          onClick={() => {
            const url = window.prompt(t("editor.imageUrlPrompt"));
            if (url) editor.chain().focus().setImage({ src: url }).run();
          }}
          active={false}
          label={t("editor.l.image")}
          title={t("editor.t.image")}
        />
      </div>}

      {/* 编辑区 */}
      <EditorContent
        editor={editor}
        className="flex-1 overflow-y-auto px-8 py-6 max-w-none text-ink focus:outline-none"
      />
    </div>
  );
}

function ToolBtn({
  onClick,
  active,
  label,
  title,
}: {
  onClick: () => void;
  active: boolean;
  label: string;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`px-2 py-1 text-xs rounded-md transition-colors ${
        active ? "bg-accent text-accent-fg" : "hover:bg-paper-2 text-ink"
      }`}
    >
      {label}
    </button>
  );
}

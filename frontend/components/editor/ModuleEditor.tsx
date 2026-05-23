"use client";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "@tiptap/extension-image";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight, common } from "lowlight";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";

const lowlight = createLowlight(common);

interface Props {
  content: unknown;
  onChange?: (content: unknown) => void;
  readOnly?: boolean;
}

export default function ModuleEditor({ content, onChange, readOnly = false }: Props) {
  const t = useT();
  const savedRef = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      Placeholder.configure({ placeholder: t("editor.placeholder") }),
      Image,
      CodeBlockLowlight.configure({ lowlight }),
    ],
    editable: !readOnly,
    content: (content as object) ?? "",
    onUpdate({ editor }) {
      if (onChange) {
        onChange(editor.getJSON());
        savedRef.current = false;
      }
    },
  });

  useEffect(() => {
    if (editor) editor.setEditable(!readOnly);
  }, [editor, readOnly]);

  // 初始内容变化时同步（比如从服务器加载后）
  useEffect(() => {
    if (editor && content && !savedRef.current) {
      editor.commands.setContent(content as object, { emitUpdate: false });
      savedRef.current = true;
    }
  }, [editor, content]);

  if (!editor) return null;

  return (
    <div className="flex flex-col h-full">
      {/* 工具栏（只读时隐藏） */}
      {!readOnly && <div className="flex flex-wrap gap-1 px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
        <ToolBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} label="B" title={t("editor.t.bold")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} label="I" title={t("editor.t.italic")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} label="S̶" title={t("editor.t.strike")} />
        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive("heading", { level: 1 })} label="H1" title={t("editor.t.h1")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} label="H2" title={t("editor.t.h2")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })} label="H3" title={t("editor.t.h3")} />
        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} label={t("editor.l.bulletList")} title={t("editor.t.bulletList")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")} label={t("editor.l.orderedList")} title={t("editor.t.orderedList")} />
        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive("codeBlock")} label={t("editor.l.codeBlock")} title={t("editor.t.codeBlock")} />
        <ToolBtn onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive("blockquote")} label={t("editor.l.quote")} title={t("editor.t.quote")} />
        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />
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
        className="flex-1 overflow-y-auto px-8 py-6 prose prose-sm dark:prose-invert max-w-none text-gray-800 dark:text-gray-100 focus:outline-none"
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
      className={`px-2 py-1 text-xs rounded transition-colors ${
        active ? "bg-blue-500 text-white" : "hover:bg-gray-200 text-gray-700 dark:hover:bg-gray-700 dark:text-gray-200"
      }`}
    >
      {label}
    </button>
  );
}

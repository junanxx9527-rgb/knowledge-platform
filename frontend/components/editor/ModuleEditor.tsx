"use client";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "@tiptap/extension-image";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight, common } from "lowlight";
import { useEffect, useRef } from "react";

const lowlight = createLowlight(common);

interface Props {
  content: unknown;
  onChange?: (content: unknown) => void;
  readOnly?: boolean;
}

export default function ModuleEditor({ content, onChange, readOnly = false }: Props) {
  const savedRef = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: false }),
      Placeholder.configure({ placeholder: "在这里写模块内容…支持 Markdown 快捷键" }),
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
      {!readOnly && <div className="flex flex-wrap gap-1 px-4 py-2 border-b border-gray-200 bg-gray-50">
        <ToolBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} label="B" title="粗体" />
        <ToolBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} label="I" title="斜体" />
        <ToolBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} label="S̶" title="删除线" />
        <div className="w-px bg-gray-300 mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive("heading", { level: 1 })} label="H1" title="标题1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} label="H2" title="标题2" />
        <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })} label="H3" title="标题3" />
        <div className="w-px bg-gray-300 mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} label="• 列表" title="无序列表" />
        <ToolBtn onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")} label="1. 列表" title="有序列表" />
        <div className="w-px bg-gray-300 mx-1" />
        <ToolBtn onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive("codeBlock")} label="</>代码块" title="代码块" />
        <ToolBtn onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive("blockquote")} label="引用" title="引用" />
        <div className="w-px bg-gray-300 mx-1" />
        <ToolBtn
          onClick={() => {
            const url = window.prompt("图片 URL");
            if (url) editor.chain().focus().setImage({ src: url }).run();
          }}
          active={false}
          label="图片"
          title="插入图片"
        />
      </div>}

      {/* 编辑区 */}
      <EditorContent
        editor={editor}
        className="flex-1 overflow-y-auto px-8 py-6 prose prose-sm max-w-none focus:outline-none"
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
        active ? "bg-blue-500 text-white" : "hover:bg-gray-200 text-gray-700"
      }`}
    >
      {label}
    </button>
  );
}

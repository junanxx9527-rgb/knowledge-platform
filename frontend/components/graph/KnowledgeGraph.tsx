"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  Connection,
  NodeDragHandler,
  EdgeMouseHandler,
  ReactFlowInstance,
  Node,
} from "reactflow";
import "reactflow/dist/style.css";
import ModuleNode from "./ModuleNode";
import ContextMenu from "./ContextMenu";
import { useGraphStore } from "@/lib/store";
import {
  createEdge,
  deleteEdge,
  updatePosition,
  updateModule,
  createModule,
  deleteModule,
} from "@/lib/api";
import type { Module } from "@/lib/api";

const nodeTypes = { module: ModuleNode };

const LEAF_W = 180;
const LEAF_H = 70;
const GROUP_PAD = 60;

// Ensure parent nodes appear before their children in the array
function topoSort(modules: Module[]): Module[] {
  const result: Module[] = [];
  const visited = new Set<string>();
  function visit(m: Module) {
    if (visited.has(m.id)) return;
    visited.add(m.id);
    if (m.parent_id) {
      const parent = modules.find((p) => p.id === m.parent_id);
      if (parent) visit(parent);
    }
    result.push(m);
  }
  modules.forEach(visit);
  return result;
}

// Returns true if ancestorId is somewhere in nodeId's parent chain
function isAncestor(ancestorId: string, nodeId: string, nodes: Node[]): boolean {
  let cur = nodes.find((n) => n.id === nodeId);
  while (cur?.parentNode) {
    if (cur.parentNode === ancestorId) return true;
    cur = nodes.find((n) => n.id === cur!.parentNode);
  }
  return false;
}

export default function KnowledgeGraph() {
  const {
    modules,
    edges: storeEdges,
    addEdge: storeAddEdge,
    removeEdge: storeRemoveEdge,
    updateModule: storeUpdateModule,
    removeModule: storeRemoveModule,
    addModule: storeAddModule,
    setRenamingId,
  } = useGraphStore();

  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{
    nodeId: string;
    nodeTitle: string;
    x: number;
    y: number;
  } | null>(null);

  // "Add child" mini-modal state
  const [addingChildTo, setAddingChildTo] = useState<string | null>(null);
  const [newChildTitle, setNewChildTitle] = useState("");
  const addChildRef = useRef<HTMLInputElement>(null);

  // ── Convert store modules → ReactFlow nodes ──────────────────────────
  function buildRfNodes() {
    const childrenByParent: Record<string, Module[]> = {};
    modules.forEach((m) => {
      if (m.parent_id) {
        (childrenByParent[m.parent_id] ??= []).push(m);
      }
    });

    return topoSort(modules).map((m) => {
      const children = childrenByParent[m.id] ?? [];
      const isParent = children.length > 0;

      let style: React.CSSProperties | undefined;
      if (isParent) {
        const maxChildX = children.length > 0 ? Math.max(...children.map((c) => c.pos_x)) : 0;
        const maxChildY = children.length > 0 ? Math.max(...children.map((c) => c.pos_y)) : 0;
        style = {
          width: Math.max(320, maxChildX + LEAF_W + GROUP_PAD),
          height: Math.max(220, maxChildY + LEAF_H + GROUP_PAD),
        };
      }

      return {
        id: m.id,
        type: "module" as const,
        position: { x: m.pos_x, y: m.pos_y },
        ...(m.parent_id ? { parentNode: m.parent_id } : {}),
        data: { title: m.title, module_type: m.module_type, isParent },
        style,
        zIndex: m.parent_id ? 10 : 0,
      };
    });
  }

  const rfEdgesComputed = storeEdges.map((e) => ({
    id: e.id,
    source: e.source_id,
    target: e.target_id,
    style: { strokeWidth: 2 },
  }));

  const [nodes, setNodes, onNodesChange] = useNodesState(buildRfNodes());
  const [edges, setEdges, onEdgesChange] = useEdgesState(rfEdgesComputed);

  // Keep RF state in sync with store
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setNodes(buildRfNodes()); }, [modules]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setEdges(rfEdgesComputed); }, [storeEdges]);

  // Focus "add child" input when modal opens
  useEffect(() => {
    if (addingChildTo) {
      const t = setTimeout(() => addChildRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [addingChildTo]);

  // ── Drag stop: handle nest / un-nest / save position ─────────────────
  const onNodeDragStop: NodeDragHandler = useCallback(
    async (_, draggedNode) => {
      if (!rfInstance) return;

      // ── Case 1: has a parent → maybe un-nest ──────────────────────
      if (draggedNode.parentNode) {
        const parentRf = rfInstance.getNode(draggedNode.parentNode);
        if (!parentRf) return;

        const pw = (parentRf.style?.width as number) ?? 320;
        const ph = (parentRf.style?.height as number) ?? 220;
        const { x, y } = draggedNode.position;
        const cx = x + LEAF_W / 2;
        const cy = y + LEAF_H / 2;

        if (cx < 0 || cy < 0 || cx > pw || cy > ph) {
          // Dragged outside → un-nest, convert to absolute coords
          const absX = parentRf.position.x + x;
          const absY = parentRf.position.y + y;
          storeUpdateModule(draggedNode.id, { parent_id: null, pos_x: absX, pos_y: absY });
          await updateModule(draggedNode.id, { parent_id: null });
          await updatePosition(draggedNode.id, absX, absY);
        } else {
          storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
          await updatePosition(draggedNode.id, x, y);
        }
        return;
      }

      // ── Case 2: no parent → check if dropped onto another node ────
      const allNodes = rfInstance.getNodes();
      const candidates = rfInstance
        .getIntersectingNodes(draggedNode, true)
        .filter(
          (n) =>
            n.id !== draggedNode.id &&
            !n.parentNode && // only nest into root-level nodes
            !isAncestor(draggedNode.id, n.id, allNodes)
        );

      if (candidates.length > 0) {
        const newParent = candidates[0];
        const relX = Math.round(draggedNode.position.x - newParent.position.x);
        const relY = Math.round(draggedNode.position.y - newParent.position.y);
        storeUpdateModule(draggedNode.id, { parent_id: newParent.id, pos_x: relX, pos_y: relY });
        await updateModule(draggedNode.id, { parent_id: newParent.id });
        await updatePosition(draggedNode.id, relX, relY);
        return;
      }

      // ── Case 3: just save position ─────────────────────────────────
      const { x, y } = draggedNode.position;
      storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
      await updatePosition(draggedNode.id, x, y);
    },
    [rfInstance, storeUpdateModule]
  );

  // ── Connect (draw dependency edge) ───────────────────────────────────
  const onConnect = useCallback(
    async (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      try {
        const res = await createEdge(connection.source, connection.target);
        storeAddEdge(res.data);
      } catch {}
    },
    [storeAddEdge]
  );

  // ── Double-click edge → delete ────────────────────────────────────────
  const onEdgeDoubleClick: EdgeMouseHandler = useCallback(
    async (_, edge) => {
      if (!confirm("删除这条连线？")) return;
      await deleteEdge(edge.id);
      storeRemoveEdge(edge.id);
    },
    [storeRemoveEdge]
  );

  // ── Right-click node → context menu ──────────────────────────────────
  const onNodeContextMenu = useCallback((e: React.MouseEvent, node: Node) => {
    e.preventDefault();
    setContextMenu({ nodeId: node.id, nodeTitle: node.data.title, x: e.clientX, y: e.clientY });
  }, []);

  // ── Context menu actions ──────────────────────────────────────────────
  async function handleDelete(nodeId: string, nodeTitle: string) {
    setContextMenu(null);
    if (!confirm(`删除模块「${nodeTitle}」？含所有子模块，无法恢复。`)) return;
    await deleteModule(nodeId);
    storeRemoveModule(nodeId);
  }

  function handleAddChild(nodeId: string) {
    setAddingChildTo(nodeId);
    setNewChildTitle("");
    setContextMenu(null);
  }

  function handleRename(nodeId: string) {
    setRenamingId(nodeId);
    setContextMenu(null);
  }

  async function submitAddChild() {
    if (!addingChildTo || !newChildTitle.trim()) return;
    const res = await createModule({
      title: newChildTitle.trim(),
      module_type: "tool",
      parent_id: addingChildTo,
      pos_x: 20,
      pos_y: 90,
    });
    storeAddModule(res.data);
    setAddingChildTo(null);
    setNewChildTitle("");
  }

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <div style={{ width: "100%", height: "100%" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onEdgeDoubleClick={onEdgeDoubleClick}
        onNodeContextMenu={onNodeContextMenu}
        onPaneClick={() => { setContextMenu(null); setAddingChildTo(null); }}
        onInit={setRfInstance}
        fitView
        deleteKeyCode={null}
      >
        <Background gap={20} color="#e5e7eb" />
        <Controls />
        <MiniMap
          nodeColor={(n) => {
            const t = n.data?.module_type;
            if (t === "tool") return "#bfdbfe";
            if (t === "skill") return "#bbf7d0";
            if (t === "principle") return "#e9d5ff";
            return "#e5e7eb";
          }}
        />
      </ReactFlow>

      {/* Right-click context menu */}
      {contextMenu && (
        <ContextMenu
          {...contextMenu}
          onClose={() => setContextMenu(null)}
          onDelete={() => handleDelete(contextMenu.nodeId, contextMenu.nodeTitle)}
          onAddChild={() => handleAddChild(contextMenu.nodeId)}
          onRename={() => handleRename(contextMenu.nodeId)}
        />
      )}

      {/* Add child modal */}
      {addingChildTo && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/20"
          onClick={(e) => { if (e.target === e.currentTarget) setAddingChildTo(null); }}
        >
          <div className="bg-white border border-gray-200 rounded-xl shadow-xl p-5 w-72">
            <div className="font-semibold text-gray-700 mb-3">添加下级模块</div>
            <input
              ref={addChildRef}
              value={newChildTitle}
              onChange={(e) => setNewChildTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitAddChild();
                if (e.key === "Escape") setAddingChildTo(null);
              }}
              placeholder="模块名称"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 mb-3"
            />
            <div className="flex gap-2">
              <button
                onClick={submitAddChild}
                disabled={!newChildTitle.trim()}
                className="flex-1 bg-blue-500 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
              >
                添加
              </button>
              <button
                onClick={() => setAddingChildTo(null)}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

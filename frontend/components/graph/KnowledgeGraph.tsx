"use client";
import { useCallback, useEffect } from "react";
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  Connection,
  NodeDragHandler,
  EdgeMouseHandler,
} from "reactflow";
import "reactflow/dist/style.css";
import ModuleNode from "./ModuleNode";
import { useGraphStore } from "@/lib/store";
import { createEdge, deleteEdge, updatePosition } from "@/lib/api";

const nodeTypes = { module: ModuleNode };

export default function KnowledgeGraph() {
  const { modules, edges: storeEdges, addEdge: storeAddEdge, removeEdge } = useGraphStore();

  // 把 store 数据转成 ReactFlow 格式
  const rfNodes = modules.map((m) => ({
    id: m.id,
    type: "module",
    position: { x: m.pos_x, y: m.pos_y },
    data: { title: m.title, module_type: m.module_type, level: m.level },
  }));

  const rfEdges = storeEdges.map((e) => ({
    id: e.id,
    source: e.source_id,
    target: e.target_id,
    animated: false,
    style: { strokeWidth: 2 },
  }));

  const [nodes, setNodes, onNodesChange] = useNodesState(rfNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(rfEdges);

  // store 变化时同步到 ReactFlow
  useEffect(() => {
    setNodes(rfNodes);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules]);

  useEffect(() => {
    setEdges(rfEdges);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeEdges]);

  // 拖动节点后保存位置
  const onNodeDragStop: NodeDragHandler = useCallback(
    async (_, node) => {
      await updatePosition(node.id, node.position.x, node.position.y);
    },
    []
  );

  // 拖拽连线后创建边
  const onConnect = useCallback(
    async (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      try {
        const res = await createEdge(connection.source, connection.target);
        storeAddEdge(res.data);
      } catch {
        // 重复连线等错误静默处理
      }
    },
    [storeAddEdge]
  );

  // 双击边删除
  const onEdgeDoubleClick: EdgeMouseHandler = useCallback(
    async (_, edge) => {
      if (!confirm("删除这条连线？")) return;
      await deleteEdge(edge.id);
      removeEdge(edge.id);
    },
    [removeEdge]
  );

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
        fitView
        deleteKeyCode="Delete"
      >
        <Background gap={20} color="#e5e7eb" />
        <Controls />
        <MiniMap nodeColor={(n) => {
          const t = n.data?.module_type;
          if (t === "tool") return "#bfdbfe";
          if (t === "skill") return "#bbf7d0";
          if (t === "principle") return "#e9d5ff";
          return "#e5e7eb";
        }} />
      </ReactFlow>
    </div>
  );
}

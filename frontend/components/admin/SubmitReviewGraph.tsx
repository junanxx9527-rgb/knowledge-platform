"use client";
import { useEffect, useMemo, useState } from "react";
import ReactFlow, {
  Background, Controls, MiniMap,
  useNodesState, useEdgesState,
  Node, ReactFlowInstance,
} from "reactflow";
import "reactflow/dist/style.css";
import ModuleNode from "@/components/graph/ModuleNode";
import type { Module, Edge } from "@/lib/api";

const nodeTypes = { module: ModuleNode };

const LEAF_W = 180;
const LEAF_H = 70;
const GROUP_PAD = 60;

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

interface Props {
  publicModules: Module[];        // 现有公共图谱（admin 视角）
  publicEdges: Edge[];
  pendingModule: Module;          // 待审模块（owner 视角的元数据，pending_submit=true）
  relatedEdges: Edge[];           // 待审模块与已有公共模块之间的私有连线
  onOpenContent: () => void;      // 双击待审节点时打开内容弹窗（节点本身的双击会跳路由，故这里另做处理）
}

/** 审核模式下的图谱视图：admin 公共图谱 + 叠加一个琥珀闪烁的待审节点。
 *  视图完全只读——不能拖、不能改父子/连线、节点也不能进详情页。 */
export default function SubmitReviewGraph({
  publicModules, publicEdges, pendingModule, relatedEdges, onOpenContent,
}: Props) {
  // 跟踪深色模式，用于切换 ReactFlow 画布网格点的颜色
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const update = () => setIsDark(el.classList.contains("dark"));
    update();
    const obs = new MutationObserver(update);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const { rfNodes, rfEdges } = useMemo(() => {
    // 合并模块：公共图谱 + 待审节点
    const allModules = [...publicModules, pendingModule];

    // 防御：parent_id 引用了不在当前可见集合里的模块时，视为 root，避免
    // ReactFlow 报 "Parent node X not found" 让整页崩。可能成因：旧数据 / 跨权限
    // 私有父在 admin 视图不可见等。
    const moduleIds = new Set(allModules.map((m) => m.id));
    const visibleParentId = (m: Module): string | null =>
      m.parent_id && moduleIds.has(m.parent_id) ? m.parent_id : null;

    // 同理只收集可见节点之间的边
    const edgeIds = new Set(allModules.map((m) => m.id));

    const childrenByParent: Record<string, Module[]> = {};
    allModules.forEach((m) => {
      const pid = visibleParentId(m);
      if (pid) (childrenByParent[pid] ??= []).push(m);
    });

    const computedW: Record<string, number> = {};
    const computedH: Record<string, number> = {};
    function computeSize(id: string): void {
      if (computedW[id] !== undefined) return;
      const children = childrenByParent[id] ?? [];
      if (children.length === 0) {
        computedW[id] = LEAF_W;
        computedH[id] = LEAF_H;
        return;
      }
      children.forEach((c) => computeSize(c.id));
      computedW[id] = Math.max(
        320,
        Math.max(...children.map((c) => c.pos_x + computedW[c.id])) + GROUP_PAD,
      );
      computedH[id] = Math.max(
        220,
        Math.max(...children.map((c) => c.pos_y + computedH[c.id])) + GROUP_PAD,
      );
    }
    allModules.forEach((m) => computeSize(m.id));

    const nodes: Node[] = topoSort(allModules).map((m) => {
      const isParent = (childrenByParent[m.id] ?? []).length > 0;
      const isOwned = !!m.owner_user_id; // 待审节点 owner_user_id 非空 → 绿色
      const pendingSubmit = !!m.pending_submit;
      const vp = visibleParentId(m);
      return {
        id: m.id,
        type: "module" as const,
        position: { x: m.pos_x, y: m.pos_y },
        ...(vp ? { parentNode: vp, extent: "parent" as const } : {}),
        data: {
          title: m.title,
          module_type: m.module_type,
          isParent,
          price: m.price,
          locked: m.locked,
          isNew: false,
          isOwned,
          pendingSubmit,
          readOnly: true,
        },
        style: isParent ? { width: computedW[m.id], height: computedH[m.id] } : undefined,
        zIndex: m.parent_id ? 10 : 0,
        draggable: false,
        selectable: false,
      };
    });

    const edges = [...publicEdges, ...relatedEdges]
      .filter((e) => edgeIds.has(e.source_id) && edgeIds.has(e.target_id))
      .map((e) => ({
        id: e.id,
        source: e.source_id,
        target: e.target_id,
        style: e.owner_user_id
          ? { strokeWidth: 2, stroke: "#f59e0b", strokeDasharray: "6 4" }
          : { strokeWidth: 2 },
      }));

    return { rfNodes: nodes, rfEdges: edges };
  }, [publicModules, publicEdges, pendingModule, relatedEdges]);

  const [nodes, , onNodesChange] = useNodesState(rfNodes);
  const [edges, , onEdgesChange] = useEdgesState(rfEdges);

  // 双击节点：如果是待审节点，打开内容查看弹窗（默认 ModuleNode 行为会跳路由，
  // 但审核页跳路由没意义；通过捕获双击事件来短路）
  function handleNodeDoubleClick(_: React.MouseEvent, node: Node) {
    if (node.id === pendingModule.id) onOpenContent();
  }

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDoubleClick={handleNodeDoubleClick}
        onInit={(inst: ReactFlowInstance) => {
          // 初始化后把镜头直接对准待审节点（用 setTimeout 等 ReactFlow 把
          // parentNode 嵌套布局算完，否则 positionAbsolute 还是 undefined）
          setTimeout(() => {
            const node = inst.getNode(pendingModule.id);
            if (!node) {
              inst.fitView({ padding: 0.3, duration: 300 });
              return;
            }
            const w = (node.width as number | undefined) ?? 180;
            const h = (node.height as number | undefined) ?? 70;
            const abs = node.positionAbsolute ?? node.position;
            inst.setCenter(abs.x + w / 2, abs.y + h / 2, { zoom: 1, duration: 500 });
          }, 80);
        }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
      >
        <Background gap={20} color={isDark ? "#374151" : "#e5e7eb"} />
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor={(n) => {
            if (n.data?.pendingSubmit) return "#fbbf24";
            if (n.data?.isOwned) return "#a7f3d0";
            const t = n.data?.module_type;
            if (t === "tool") return "#bfdbfe";
            if (t === "skill") return "#fde68a";
            if (t === "principle") return "#e9d5ff";
            return "#e5e7eb";
          }}
        />
      </ReactFlow>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactFlow, {
  Background,
  BackgroundVariant,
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
import IterationDialog from "./IterationDialog";
import ContributorsDialog from "./ContributorsDialog";
import SubmitModuleDialog from "./SubmitModuleDialog";
import { useGraphStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { rfRef } from "@/lib/rfRef";
import {
  createEdge,
  deleteEdge,
  updatePosition,
  updateModule,
  createModule,
  deleteModule,
  listModules,
  cancelSubmit,
  listMySubmits,
} from "@/lib/api";
import type { Module, Edge } from "@/lib/api";

const nodeTypes = { module: ModuleNode };

const LEAF_W = 180;
const LEAF_H = 70;
const GROUP_PAD = 60;

// ── 语义缩放（LOD）阈值 ──────────────────────────────────────────────
// 当一个父模块在屏幕上的宽度（flow 宽度 × 当前缩放）小于 COLLAPSE_PX 时，
// 折叠它：隐藏内部子模块，改用一个放大的父模块名字卡片占据这片区域。
// EXPAND_PX 略大于 COLLAPSE_PX，形成一段「迟滞带」防止临界处反复抖动；带要尽量窄、
// 对称夹在同一阈值(~300px)附近，否则放大/缩小时的折叠点会明显不一致。
const LOD_COLLAPSE_PX = 295;
const LOD_EXPAND_PX = 305;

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

function isAncestor(ancestorId: string, nodeId: string, nodes: Node[]): boolean {
  let cur = nodes.find((n) => n.id === nodeId);
  while (cur?.parentNode) {
    if (cur.parentNode === ancestorId) return true;
    cur = nodes.find((n) => n.id === cur!.parentNode);
  }
  return false;
}

function getAbsolutePosition(nodeId: string, allNodes: Node[]): { x: number; y: number } {
  const node = allNodes.find((n) => n.id === nodeId);
  if (!node) return { x: 0, y: 0 };
  if (!node.parentNode) return { ...node.position };
  const parent = getAbsolutePosition(node.parentNode, allNodes);
  return { x: parent.x + node.position.x, y: parent.y + node.position.y };
}

function getDepth(nodeId: string, allNodes: Node[]): number {
  let depth = 0;
  let cur = allNodes.find((n) => n.id === nodeId);
  while (cur?.parentNode) {
    depth++;
    cur = allNodes.find((n) => n.id === cur!.parentNode);
  }
  return depth;
}

/** Collect all descendant IDs (inclusive) */
function collectDescendants(rootId: string, modules: Module[]): Set<string> {
  const ids = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    modules.forEach((m) => {
      if (m.parent_id && ids.has(m.parent_id) && !ids.has(m.id)) {
        ids.add(m.id);
        changed = true;
      }
    });
  }
  return ids;
}

export default function KnowledgeGraph() {
  const t = useT();
  // 跟踪深色模式，用于切换 ReactFlow 画布网格点的颜色（深色画布需要更暗的点）
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const update = () => setIsDark(el.classList.contains("dark"));
    update();
    const obs = new MutationObserver(update);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const {
    modules,
    edges: storeEdges,
    addEdge: storeAddEdge,
    removeEdge: storeRemoveEdge,
    updateModule: storeUpdateModule,
    removeModule: storeRemoveModule,
    orphanModule: storeOrphanModule,
    addModule: storeAddModule,
    setRenamingId,
    pushHistory,
    popUndo,
    popRedo,
    currentUser,
    adminReadOnly,
  } = useGraphStore();

  // admin 可编辑公共图谱；普通用户对自己私有模块享有最高权限，对公共模块只读
  const isAdmin = currentUser?.role === "admin";
  // 管理员开启「只读」时，关闭其全部编辑入口（防误触）。普通用户不受影响——
  // 他们对自己的私有模块本就该可编辑。
  const adminLocked = isAdmin && adminReadOnly;
  // 当前节点是否是「我自己的私有模块」（owner=自己）。后端只下发我可见的模块，
  // 故 owner 非空必然=我。
  const isOwnedById = useCallback(
    (nodeId: string) => !!modules.find((m) => m.id === nodeId)?.owner_user_id,
    [modules],
  );

  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    nodeId: string;
    nodeTitle: string;
    x: number;
    y: number;
  } | null>(null);

  const [addingChildTo, setAddingChildTo] = useState<string | null>(null);
  const [newChildTitle, setNewChildTitle] = useState("");
  const addChildRef = useRef<HTMLInputElement>(null);

  // 模块设置弹窗（目前可改售价）
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [priceInput, setPriceInput] = useState("");

  // 用户「申请迭代」对话框：目标模块 id
  const [iterationFor, setIterationFor] = useState<string | null>(null);

  // 「查看模块详情」对话框：目标模块 id
  const [contributorsFor, setContributorsFor] = useState<string | null>(null);

  // 「申请提交模块」对话框：目标模块 id
  const [submittingFor, setSubmittingFor] = useState<string | null>(null);

  const setModulesStore = useGraphStore((s) => s.setModules);

  // 用户视角下刷新 pending_submit 标记（取消审核后或提交后调用）
  async function refreshModules() {
    try {
      const r = await listModules();
      setModulesStore(r.data);
    } catch { /* ignore */ }
  }

  // ── Convert store modules → ReactFlow nodes ──────────────────────────
  function buildRfNodes() {
    // 防御：parent_id 指向不在当前可见列表里的模块时，视为孤儿（root）。
    // 避免 ReactFlow 报 "Parent node X not found" 导致整个图谱崩溃；
    // 这种情况可能出现在跨权限可见性（owner approval 后他人视角下原私有父不可见等）
    const moduleIds = new Set(modules.map((m) => m.id));
    const visibleParentId = (m: Module): string | null =>
      m.parent_id && moduleIds.has(m.parent_id) ? m.parent_id : null;

    const childrenByParent: Record<string, Module[]> = {};
    modules.forEach((m) => {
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
        Math.max(...children.map((c) => c.pos_x + computedW[c.id])) + GROUP_PAD
      );
      computedH[id] = Math.max(
        220,
        Math.max(...children.map((c) => c.pos_y + computedH[c.id])) + GROUP_PAD
      );
    }
    modules.forEach((m) => computeSize(m.id));

    return topoSort(modules).map((m) => {
      const isParent = (childrenByParent[m.id] ?? []).length > 0;
      const isOwned = !!m.owner_user_id;  // 当前用户的私有模块（后端已过滤——能看到说明是自己的）
      // 拖动 extent 规则：
      //   - admin：完全自由（可拖出父框触发解套）
      //   - user 拖自己私有模块（非审核中）：完全自由
      //   - user 拖审核中的自己私有模块：锁在父框内（不能改与公共模块的父子关系）
      //   - user 拖公共模块：锁在父框内（仅改自己视图位置，不能动逻辑父子）
      const canFullyDrag = (isAdmin || isOwned) && !m.pending_submit;
      const visibleParent = visibleParentId(m);
      return {
        id: m.id,
        type: "module" as const,
        position: { x: m.pos_x, y: m.pos_y },
        ...(visibleParent
          ? { parentNode: visibleParent, ...(canFullyDrag ? {} : { extent: "parent" as const }) }
          : {}),
        data: { title: m.title, module_type: m.module_type, isParent, price: m.price, locked: m.locked, isNew: m.is_new, isOwned, pendingSubmit: m.pending_submit, groupW: computedW[m.id] ?? LEAF_W, groupH: computedH[m.id] ?? LEAF_H },
        style: isParent ? { width: computedW[m.id], height: computedH[m.id] } : undefined,
        zIndex: m.parent_id ? 10 : 0,
      };
    });
  }

  const rfEdgesComputed = storeEdges.map((e) => ({
    id: e.id,
    source: e.source_id,
    target: e.target_id,
    // zIndex 高于所有节点（root=0 / 嵌套=10，见 buildRfNodes 的 zIndex），
    // 否则连线被父模块的半透明大框盖住——双击删除会落到模块上、误进详情页。
    zIndex: 50,
    // 加宽不可见的交互判定带，让细线更易点中（默认 20）。
    interactionWidth: 28,
    style: { strokeWidth: 2 },
  }));

  const [nodes, setNodes, onNodesChange] = useNodesState(buildRfNodes());
  const [edges, setEdges, onEdgesChange] = useEdgesState(rfEdgesComputed);

  // ── 语义缩放（LOD）状态 ────────────────────────────────────────────
  // zoomRef：当前缩放（onMove 实时写入）；lodBelowRef：每个父模块上一帧是否处于
  // 「过小」状态（用于迟滞判断）；hiddenIdsRef：当前被折叠父模块吞掉、应淡出的节点集合。
  const zoomRef = useRef(1);
  const lodBelowRef = useRef<Record<string, boolean>>({});
  const hiddenIdsRef = useRef<Set<string>>(new Set());
  const lodRafRef = useRef<number | null>(null);

  // 根据当前缩放，重算每个节点的 lodCollapsed / lodHidden 并写回 data；
  // 边则按两端是否被隐藏来决定淡入淡出。仅在状态真正变化时才更新数组引用，
  // 连续缩放时大多数帧直接复用旧引用，开销很低；平滑过渡交给 CSS transition。
  const applyLod = useCallback((zoomNow: number) => {
    setNodes((prev) => {
      // 1) 每个父模块是否「过小」（带迟滞：已折叠的要放大到 EXPAND_PX 才展开）。
      //    这一步很便宜（O(父模块数)，无分配）。若没有任何父模块的折叠状态发生翻转，
      //    这一帧的 LOD 结果与上一帧完全相同 → 直接复用旧数组提前返回，跳过下面
      //    建 Map / 祖先回溯 / 全量 .map 的开销。连续缩放/平移时绝大多数帧走此快路，
      //    是消除缩放卡顿的关键。
      const below: Record<string, boolean> = {};
      let changedBelow = false;
      for (const n of prev) {
        if (!n.data?.isParent) { below[n.id] = false; continue; }
        const px = ((n.data?.groupW as number) ?? LEAF_W) * zoomNow;
        const wasBelow = lodBelowRef.current[n.id] ?? false;
        const b = wasBelow ? px < LOD_EXPAND_PX : px < LOD_COLLAPSE_PX;
        below[n.id] = b;
        if (b !== wasBelow) changedBelow = true;
      }
      if (!changedBelow) return prev;
      lodBelowRef.current = below;
      // 2) 某节点的任一「祖先」过小 → 该节点被折叠卡片吞掉，应隐藏
      const byId = new Map(prev.map((n) => [n.id, n]));
      const isHidden = (id: string): boolean => {
        let cur = byId.get(id);
        cur = cur?.parentNode ? byId.get(cur.parentNode) : undefined;
        while (cur) {
          if (below[cur.id]) return true;
          cur = cur.parentNode ? byId.get(cur.parentNode) : undefined;
        }
        return false;
      };
      const hiddenIds = new Set<string>();
      let changed = false;
      const next = prev.map((n) => {
        const hidden = isHidden(n.id);
        // collapsed：自己过小、但没有被更高层祖先吞掉 → 显示放大的名字卡片
        const collapsed = !!below[n.id] && !hidden;
        if (hidden) hiddenIds.add(n.id);
        const d = n.data as { lodHidden?: boolean; lodCollapsed?: boolean };
        if (d.lodHidden === hidden && d.lodCollapsed === collapsed) return n;
        changed = true;
        return { ...n, data: { ...n.data, lodHidden: hidden, lodCollapsed: collapsed } };
      });
      hiddenIdsRef.current = hiddenIds;
      return changed ? next : prev;
    });
    // 边：任一端被隐藏 → 淡出（opacity 过渡见 style）
    setEdges((prev) => {
      const hiddenIds = hiddenIdsRef.current;
      let changed = false;
      const next = prev.map((e) => {
        const hide = hiddenIds.has(e.source) || hiddenIds.has(e.target);
        const opacity = hide ? 0 : 1;
        if ((e.style?.opacity ?? 1) === opacity) return e;
        changed = true;
        return { ...e, style: { ...e.style, opacity, transition: "opacity 280ms ease" } };
      });
      return changed ? next : prev;
    });
  }, [setNodes, setEdges]);

  // onMove 高频触发，用 rAF 合并到每帧一次
  const scheduleLod = useCallback((zoomNow: number) => {
    zoomRef.current = zoomNow;
    if (lodRafRef.current != null) return;
    lodRafRef.current = requestAnimationFrame(() => {
      lodRafRef.current = null;
      applyLod(zoomRef.current);
    });
  }, [applyLod]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setNodes(buildRfNodes());
    // 重建的节点丢失了 LOD 标记，必须强制重算一次：清空迟滞/隐藏缓存，
    // 让下面的 applyLod 不会因「below 与旧值相同」而走快路跳过重算。
    lodBelowRef.current = {};
    hiddenIdsRef.current = new Set();
    applyLod(zoomRef.current);
  }, [modules]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setEdges(rfEdgesComputed); applyLod(zoomRef.current); }, [storeEdges]);

  useEffect(() => {
    if (addingChildTo) {
      const t = setTimeout(() => addChildRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [addingChildTo]);

  // ── Ctrl+Z / Ctrl+Shift+Z ────────────────────────────────────────────
  useEffect(() => {
    async function onKeyDown(e: KeyboardEvent) {
      if (!e.ctrlKey) return;
      if (adminLocked) return;  // 只读：禁用撤销/重做，避免误改公共图谱
      try {
        if (e.key === "z" && !e.shiftKey) {
          e.preventDefault();
          const entry = popUndo();
          if (entry) await entry.undo();
        } else if ((e.key === "z" && e.shiftKey) || e.key === "y") {
          e.preventDefault();
          const entry = popRedo();
          if (entry) await entry.redo();
        }
      } catch (err) {
        console.error("undo/redo failed:", err);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [popUndo, popRedo, adminLocked]);

  // ── Drag stop: handle nest / un-nest / save position ─────────────────
  // 完整逻辑（嵌套 / 解套 / 存位置）：admin 操作公共模块、user 操作自己私有模块
  // 精简逻辑（只存私有视图位置、不动 parent_id）：user 操作公共模块
  const onNodeDragStop: NodeDragHandler = useCallback(
    async (_, draggedNode) => {
      // draggedNode 偶发为 undefined（React Flow v11 在某些拖拽边缘场景下回调不带节点）——
      // 不守卫的话下面 draggedNode.id 会直接抛 "reading 'id' of undefined"。
      if (!rfInstance || !draggedNode) return;
      if (adminLocked) return;  // 只读：不落库任何拖拽结果
      const allNodes = rfInstance.getNodes();
      try {

      // Capture pre-drag state from store (before any storeUpdateModule call)
      const storeMod = modules.find((m) => m.id === draggedNode.id);
      const prevParentId = storeMod?.parent_id ?? null;
      const prevPosX = storeMod?.pos_x ?? 0;
      const prevPosY = storeMod?.pos_y ?? 0;

      const draggedIsOwned = !!storeMod?.owner_user_id;
      const draggedIsPending = !!storeMod?.pending_submit;
      // 审核中的私有模块也走「只存位置」分支——拖动允许，但不能触发
      // parent_id 变化（嵌套/解套都会被后端 400 拦截，留下不一致的本地 state）
      const canFullyDrag = (isAdmin || draggedIsOwned) && !draggedIsPending;

      // 仅存位置（私有视图位置 / 自有私有模块位置），不动 parent_id：
      //   - user 拖公共模块（私有视图位置）
      //   - owner 拖审核中的自有私有模块（防止改变与公共图谱的关系）
      if (!canFullyDrag) {
        const { x, y } = draggedNode.position;
        if (Math.round(x) === prevPosX && Math.round(y) === prevPosY) return;
        storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
        await updatePosition(draggedNode.id, x, y);
        pushHistory({
          undo: async () => {
            storeUpdateModule(draggedNode.id, { pos_x: prevPosX, pos_y: prevPosY });
            await updatePosition(draggedNode.id, prevPosX, prevPosY);
          },
          redo: async () => {
            storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
            await updatePosition(draggedNode.id, x, y);
          },
        });
        return;
      }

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
          const parentAbs = getAbsolutePosition(draggedNode.parentNode, allNodes);
          const absX = Math.round(parentAbs.x + x);
          const absY = Math.round(parentAbs.y + y);
          storeUpdateModule(draggedNode.id, { parent_id: null, pos_x: absX, pos_y: absY });
          await updateModule(draggedNode.id, { parent_id: null });
          await updatePosition(draggedNode.id, absX, absY);
          pushHistory({
            undo: async () => {
              storeUpdateModule(draggedNode.id, { parent_id: prevParentId, pos_x: prevPosX, pos_y: prevPosY });
              await updateModule(draggedNode.id, { parent_id: prevParentId });
              await updatePosition(draggedNode.id, prevPosX, prevPosY);
            },
            redo: async () => {
              storeUpdateModule(draggedNode.id, { parent_id: null, pos_x: absX, pos_y: absY });
              await updateModule(draggedNode.id, { parent_id: null });
              await updatePosition(draggedNode.id, absX, absY);
            },
          });
        } else {
          if (Math.round(x) !== prevPosX || Math.round(y) !== prevPosY) {
            storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
            await updatePosition(draggedNode.id, x, y);
            pushHistory({
              undo: async () => {
                storeUpdateModule(draggedNode.id, { pos_x: prevPosX, pos_y: prevPosY });
                await updatePosition(draggedNode.id, prevPosX, prevPosY);
              },
              redo: async () => {
                storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
                await updatePosition(draggedNode.id, x, y);
              },
            });
          }
        }
        return;
      }

      // ── Case 2: no parent → check if dropped onto another node ────
      const candidates = rfInstance
        .getIntersectingNodes(draggedNode, true)
        .filter((n) => n.id !== draggedNode.id && !isAncestor(draggedNode.id, n.id, allNodes));

      if (candidates.length > 0) {
        const newParent = candidates.reduce((best, n) =>
          getDepth(n.id, allNodes) > getDepth(best.id, allNodes) ? n : best
        );
        const parentAbs = getAbsolutePosition(newParent.id, allNodes);
        const relX = Math.round(draggedNode.position.x - parentAbs.x);
        const relY = Math.round(draggedNode.position.y - parentAbs.y);
        storeUpdateModule(draggedNode.id, { parent_id: newParent.id, pos_x: relX, pos_y: relY });
        await updateModule(draggedNode.id, { parent_id: newParent.id });
        await updatePosition(draggedNode.id, relX, relY);
        pushHistory({
          undo: async () => {
            storeUpdateModule(draggedNode.id, { parent_id: prevParentId, pos_x: prevPosX, pos_y: prevPosY });
            await updateModule(draggedNode.id, { parent_id: prevParentId });
            await updatePosition(draggedNode.id, prevPosX, prevPosY);
          },
          redo: async () => {
            storeUpdateModule(draggedNode.id, { parent_id: newParent.id, pos_x: relX, pos_y: relY });
            await updateModule(draggedNode.id, { parent_id: newParent.id });
            await updatePosition(draggedNode.id, relX, relY);
          },
        });
        return;
      }

      // ── Case 3: just save position ─────────────────────────────────
      const { x, y } = draggedNode.position;
      if (Math.round(x) !== prevPosX || Math.round(y) !== prevPosY) {
        storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
        await updatePosition(draggedNode.id, x, y);
        pushHistory({
          undo: async () => {
            storeUpdateModule(draggedNode.id, { pos_x: prevPosX, pos_y: prevPosY });
            await updatePosition(draggedNode.id, prevPosX, prevPosY);
          },
          redo: async () => {
            storeUpdateModule(draggedNode.id, { pos_x: x, pos_y: y });
            await updatePosition(draggedNode.id, x, y);
          },
        });
      }
      } catch (err) {
        console.error("drag save failed:", err);
      }
    },
    [rfInstance, storeUpdateModule, modules, pushHistory, isAdmin, adminLocked]
  );

  // ── Edge 删除可见性：判断当前用户是否能删某条边 ────────────────────
  // - 公共连线（owner=null）：仅 admin 可删
  // - 私有连线（owner=user.id）：仅 owner 自己可删
  const canDeleteEdge = useCallback(
    (edgeId: string) => {
      const e = storeEdges.find((ee) => ee.id === edgeId);
      if (!e) return false;
      if (e.owner_user_id === null) return isAdmin;
      return e.owner_user_id === currentUser?.id;
    },
    [storeEdges, isAdmin, currentUser],
  );

  // ── Connect (draw dependency edge) ───────────────────────────────────
  const onConnect = useCallback(
    async (connection: Connection) => {
      if (adminLocked) return;  // 只读：禁止连边
      if (!connection.source || !connection.target) return;
      try {
        const res = await createEdge(connection.source, connection.target);
        const newEdge = res.data;
        // 后端对重复连线会返回已存在的边（同 ID），此时跳过本地 add 和 history，
        // 否则会出现两条同 ID 的边触发 React 的 duplicate key 警告。
        const alreadyExists = useGraphStore.getState().edges.some((e) => e.id === newEdge.id);
        if (alreadyExists) return;
        storeAddEdge(newEdge);
        pushHistory({
          undo: async () => {
            await deleteEdge(newEdge.id);
            storeRemoveEdge(newEdge.id);
          },
          redo: async () => {
            const r = await createEdge(newEdge.source_id, newEdge.target_id, newEdge.id);
            storeAddEdge(r.data);
          },
        });
      } catch {}
    },
    [storeAddEdge, storeRemoveEdge, pushHistory, adminLocked]
  );

  // ── Double-click edge → delete ────────────────────────────────────────
  const onEdgeDoubleClick: EdgeMouseHandler = useCallback(
    async (_, edge) => {
      if (adminLocked) return;  // 只读：禁止删边
      if (!canDeleteEdge(edge.id)) return;  // 没权限的边静默忽略双击
      if (!confirm(t("kg.deleteEdgeConfirm"))) return;
      const deletedEdge = storeEdges.find((e) => e.id === edge.id);
      await deleteEdge(edge.id);
      storeRemoveEdge(edge.id);
      if (deletedEdge) {
        pushHistory({
          undo: async () => {
            const r = await createEdge(deletedEdge.source_id, deletedEdge.target_id, deletedEdge.id);
            storeAddEdge(r.data);
          },
          redo: async () => {
            await deleteEdge(deletedEdge.id);
            storeRemoveEdge(deletedEdge.id);
          },
        });
      }
    },
    [storeEdges, storeRemoveEdge, storeAddEdge, pushHistory, canDeleteEdge, t, adminLocked]
  );

  const onNodeContextMenu = useCallback((e: React.MouseEvent, node: Node) => {
    e.preventDefault();
    setContextMenu({ nodeId: node.id, nodeTitle: node.data.title, x: e.clientX, y: e.clientY });
  }, []);

  // ── Context menu actions ──────────────────────────────────────────────
  async function handleDeleteCascade(nodeId: string, nodeTitle: string) {
    setContextMenu(null);
    if (!confirm(t("kg.deleteCascadeConfirm", { title: nodeTitle }))) return;

    const toDelete = collectDescendants(nodeId, modules);
    const deletedModules = topoSort(modules.filter((m) => toDelete.has(m.id)));
    const deletedEdges = storeEdges.filter(
      (e) => toDelete.has(e.source_id) || toDelete.has(e.target_id)
    );

    try {
      await deleteModule(nodeId, true);
    } catch (err) {
      console.error("delete failed:", err);
      return;
    }
    storeRemoveModule(nodeId);

    pushHistory({
      undo: async () => {
        for (const m of deletedModules) {
          await createModule({ id: m.id, title: m.title, module_type: m.module_type, parent_id: m.parent_id, price: m.price, pos_x: m.pos_x, pos_y: m.pos_y });
          storeAddModule(m);
        }
        for (const e of deletedEdges) {
          const r = await createEdge(e.source_id, e.target_id, e.id);
          storeAddEdge(r.data);
        }
      },
      redo: async () => {
        await deleteModule(nodeId, true);
        storeRemoveModule(nodeId);
      },
    });
  }

  async function handleDeleteSelf(nodeId: string, nodeTitle: string) {
    setContextMenu(null);
    const mod = modules.find((m) => m.id === nodeId);
    if (!confirm(t("kg.deleteSelfConfirm", { title: nodeTitle }))) return;

    const orphanedChildren = modules.filter((m) => m.parent_id === nodeId);
    const newParentId = mod?.parent_id ?? null;

    try {
      await deleteModule(nodeId, false);
    } catch (err) {
      console.error("delete failed:", err);
      return;
    }
    storeOrphanModule(nodeId, newParentId);

    if (mod) {
      pushHistory({
        undo: async () => {
          await createModule({ id: mod.id, title: mod.title, module_type: mod.module_type, parent_id: mod.parent_id, price: mod.price, pos_x: mod.pos_x, pos_y: mod.pos_y });
          storeAddModule(mod);
          for (const child of orphanedChildren) {
            await updateModule(child.id, { parent_id: nodeId });
            storeUpdateModule(child.id, { parent_id: nodeId });
          }
        },
        redo: async () => {
          await deleteModule(nodeId, false);
          storeOrphanModule(nodeId, newParentId);
        },
      });
    }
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

  function handleRequestIteration(nodeId: string) {
    setIterationFor(nodeId);
    setContextMenu(null);
  }

  function handleViewContributors(nodeId: string) {
    setContributorsFor(nodeId);
    setContextMenu(null);
  }

  function handleSubmitModule(nodeId: string) {
    setSubmittingFor(nodeId);
    setContextMenu(null);
  }

  async function handleCancelSubmit(nodeId: string) {
    setContextMenu(null);
    if (!confirm(t("kg.cancelSubmitConfirm"))) return;
    try {
      // 找到这个模块的 pending 申请 ID（用户自己的列表）
      const r = await listMySubmits();
      const req = r.data.find((s) => s.module_id === nodeId && s.status === "pending");
      if (!req) {
        alert(t("kg.cancelSubmitNotFound"));
        await refreshModules();
        return;
      }
      await cancelSubmit(req.id);
      await refreshModules();
    } catch (err) {
      console.error("cancel submit failed:", err);
      alert(t("kg.cancelSubmitFailed"));
    }
  }

  function handlePriceSettings(nodeId: string) {
    const mod = modules.find((m) => m.id === nodeId);
    setPriceInput(String(mod?.price ?? 0));
    setSettingsFor(nodeId);
    setContextMenu(null);
  }

  async function submitSettings() {
    if (!settingsFor) return;
    const targetId = settingsFor;
    const mod = modules.find((m) => m.id === targetId);
    setSettingsFor(null);
    if (!mod) return;

    const newPrice = Math.max(0, parseFloat(priceInput) || 0);
    const prevPrice = mod.price;
    if (newPrice === prevPrice) return;

    try {
      await updateModule(targetId, { price: newPrice });
    } catch (err) {
      console.error("update price failed:", err);
      return;
    }
    storeUpdateModule(targetId, { price: newPrice });

    pushHistory({
      undo: async () => {
        await updateModule(targetId, { price: prevPrice });
        storeUpdateModule(targetId, { price: prevPrice });
      },
      redo: async () => {
        await updateModule(targetId, { price: newPrice });
        storeUpdateModule(targetId, { price: newPrice });
      },
    });
  }

  async function submitAddChild() {
    if (!addingChildTo || !newChildTitle.trim()) return;
    let res;
    try {
      res = await createModule({
        title: newChildTitle.trim(),
        module_type: "tool",
        parent_id: addingChildTo,
        pos_x: 20,
        pos_y: 90,
      });
    } catch (err) {
      console.error("create module failed:", err);
      return;
    }
    const created = res.data;
    storeAddModule(created);
    setAddingChildTo(null);
    setNewChildTitle("");

    pushHistory({
      undo: async () => {
        await deleteModule(created.id, true);
        storeRemoveModule(created.id);
      },
      redo: async () => {
        const r = await createModule({ id: created.id, title: created.title, module_type: created.module_type, parent_id: created.parent_id, price: created.price, pos_x: created.pos_x, pos_y: created.pos_y });
        storeAddModule(r.data);
      },
    });
  }

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <div style={{ width: "100%", height: "100%" }}>
      {/* zoomOnDoubleClick=false：防止双击节点进详情页时被画布的缩放手势抢掉事件 */}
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
        onInit={(inst) => {
          setRfInstance(inst);
          rfRef.current = inst;
          // fitView 在 init 之后才定缩放，延后一拍读取真实 zoom 再算 LOD
          setTimeout(() => scheduleLod(inst.getViewport().zoom), 60);
        }}
        onMove={(_, vp) => scheduleLod(vp.zoom)}
        nodesDraggable={!adminLocked}
        nodesConnectable={!adminLocked}
        zoomOnDoubleClick={false}
        // 指针需移动 >4px 才算拖拽：原地（双）击不再被误判为零距离拖拽，
        // 否则已选中节点的双击会被拖拽手势吞掉 dblclick → 模块第二次打不开
        // （也是 onNodeDragStop 收到 undefined 节点的根因）。
        nodeDragThreshold={4}
        connectionRadius={60}
        // React Flow 默认 maxZoom=2（放大到 2 倍即到顶）。放宽到 8 倍，
        // 可以贴近任意区域把局部看清；minZoom 同步放宽便于缩小看全局。
        minZoom={0.1}
        maxZoom={8}
        fitView
        deleteKeyCode={null}
      >
        <Background variant={BackgroundVariant.Lines} gap={26} color={isDark ? "#262626" : "#e4e4e7"} />
        <Controls />
        <MiniMap
          nodeColor={(n) => {
            if (n.data?.isOwned) return "#a7f3d0";  // 私有模块：绿
            const t = n.data?.module_type;
            if (t === "tool") return "#bfdbfe";
            if (t === "skill") return "#fde68a";
            if (t === "principle") return "#e9d5ff";
            return "#e5e7eb";
          }}
        />
      </ReactFlow>

      {contextMenu && (
        <ContextMenu
          {...contextMenu}
          readOnly={adminLocked}
          isAdmin={isAdmin}
          isOwned={isOwnedById(contextMenu.nodeId)}
          pendingSubmit={modules.find((m) => m.id === contextMenu.nodeId)?.pending_submit}
          locked={modules.find((m) => m.id === contextMenu.nodeId)?.locked}
          onClose={() => setContextMenu(null)}
          onDeleteSelf={() => handleDeleteSelf(contextMenu.nodeId, contextMenu.nodeTitle)}
          onDeleteCascade={() => handleDeleteCascade(contextMenu.nodeId, contextMenu.nodeTitle)}
          onAddChild={() => handleAddChild(contextMenu.nodeId)}
          onRename={() => handleRename(contextMenu.nodeId)}
          onPriceSettings={() => handlePriceSettings(contextMenu.nodeId)}
          onRequestIteration={() => handleRequestIteration(contextMenu.nodeId)}
          onViewContributors={() => handleViewContributors(contextMenu.nodeId)}
          onSubmitModule={() => handleSubmitModule(contextMenu.nodeId)}
          onCancelSubmit={() => handleCancelSubmit(contextMenu.nodeId)}
        />
      )}

      {submittingFor && (() => {
        const m = modules.find((mm) => mm.id === submittingFor);
        if (!m) return null;
        return (
          <SubmitModuleDialog
            module={m}
            onClose={() => setSubmittingFor(null)}
            onSubmitted={refreshModules}
          />
        );
      })()}

      {iterationFor && (() => {
        const m = modules.find((mm) => mm.id === iterationFor);
        if (!m) return null;
        return <IterationDialog module={m} onClose={() => setIterationFor(null)} />;
      })()}

      {contributorsFor && (() => {
        const m = modules.find((mm) => mm.id === contributorsFor);
        if (!m) return null;
        return (
          <ContributorsDialog
            moduleId={m.id}
            moduleTitle={m.title}
            onClose={() => setContributorsFor(null)}
          />
        );
      })()}

      {addingChildTo && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/20 dark:bg-black/50"
          onClick={(e) => { if (e.target === e.currentTarget) setAddingChildTo(null); }}
        >
          <div className="bg-paper border border-rule rounded-2xl shadow-soft p-5 w-72">
            <div className="font-semibold text-ink mb-3">{t("ctx.addChild")}</div>
            <input
              ref={addChildRef}
              value={newChildTitle}
              onChange={(e) => setNewChildTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitAddChild();
                if (e.key === "Escape") setAddingChildTo(null);
              }}
              placeholder={t("toolbar.titlePlaceholder")}
              className="w-full border border-rule bg-paper-2 text-ink placeholder-muted rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft mb-3"
            />
            <div className="flex gap-2">
              <button
                onClick={submitAddChild}
                disabled={!newChildTitle.trim()}
                className="flex-1 bg-accent text-accent-fg rounded-lg py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50"
              >
                {t("kg.add")}
              </button>
              <button
                onClick={() => setAddingChildTo(null)}
                className="px-4 py-2 text-sm text-muted hover:text-ink"
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {settingsFor && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center bg-black/20 dark:bg-black/50"
          onClick={(e) => { if (e.target === e.currentTarget) setSettingsFor(null); }}
        >
          <div className="bg-paper border border-rule rounded-2xl shadow-soft p-5 w-80">
            <div className="font-semibold text-ink mb-1">{t("kg.settingsTitle")}</div>
            <div className="text-xs text-muted mb-4 truncate">
              {modules.find((m) => m.id === settingsFor)?.title}
            </div>

            <label className="text-xs text-muted mb-1 block">{t("kg.priceLabel")}</label>
            <div className="flex items-center gap-1 mb-4">
              <span className="text-sm text-muted">¥</span>
              <input
                autoFocus
                type="number"
                min={0}
                step="0.01"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitSettings();
                  if (e.key === "Escape") setSettingsFor(null);
                }}
                className="flex-1 border border-rule bg-paper-2 text-ink rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
              />
            </div>

            <div className="flex gap-2">
              <button
                onClick={submitSettings}
                className="flex-1 bg-accent text-accent-fg rounded-lg py-2 text-sm font-medium hover:opacity-90"
              >
                {t("common.save")}
              </button>
              <button
                onClick={() => setSettingsFor(null)}
                className="px-4 py-2 text-sm text-muted hover:text-ink"
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

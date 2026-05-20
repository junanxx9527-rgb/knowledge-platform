import type { ReactFlowInstance } from "reactflow";

/** 跨组件共享 ReactFlowInstance：KnowledgeGraph 在 onInit 时写入，
 *  Toolbar 等画布外的组件读取以拿到 screenToFlowPosition 等 viewport 工具。
 *  用 module-level ref 避免存到 store/state 中触发 re-render。 */
export const rfRef: { current: ReactFlowInstance | null } = { current: null };

const LEAF_W = 180;
const LEAF_H = 70;

/** 计算当前视口中心对应的画布坐标，扣掉节点尺寸的一半让节点中心对齐视口中心。
 *  没有 ReactFlow 实例（极早期）时回退到 (0, 0)。 */
export function viewportCenterFlowPos(): { x: number; y: number } {
  const inst = rfRef.current;
  if (!inst) return { x: 0, y: 0 };
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  const flow = inst.screenToFlowPosition({ x: cx, y: cy });
  return { x: flow.x - LEAF_W / 2, y: flow.y - LEAF_H / 2 };
}

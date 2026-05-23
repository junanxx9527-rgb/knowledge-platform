"use client";
import { useEffect, useRef } from "react";

// 登录页背景：一张发丝线知识图谱，缓慢漂移、可拖动。
// 黑色空心节点 + 均匀分布的橙色实心节点（与登录按钮同色 --accent）。
// 明暗两态由父层 color 令牌（--ink）自动翻转。
// 诚实性：纯抽象的点与线，不含任何伪造的标签/数据，只是「一张图谱」的视觉母题。

// viewBox 0 0 1200 760 内的节点基准坐标
const NODES: [number, number][] = [
  [90, 120], [240, 80], [200, 230], [360, 160], [330, 300],
  [470, 230], [520, 100], [640, 180], [610, 320], [760, 250],
  [730, 110], [880, 180], [900, 330], [1050, 250], [1080, 110],
  [1010, 420], [470, 380], [300, 440], [620, 460], [800, 420], [160, 360],
];

const EDGES: [number, number][] = [
  [0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [3, 5], [5, 6], [6, 7],
  [5, 8], [7, 8], [7, 9], [6, 10], [9, 10], [9, 11], [10, 11], [11, 12],
  [11, 14], [12, 13], [13, 14], [12, 15], [4, 16], [16, 5], [16, 18],
  [4, 17], [17, 20], [2, 20], [8, 18], [18, 19], [19, 12], [9, 19], [17, 16],
];

// 均匀分布的橙色实心节点（其余为黑色空心）
const ORANGE = new Set([1, 6, 9, 12, 17, 19]);

// 每个节点的漂移参数（按索引派生，确定性，避免 SSR 水合不一致）。
// 幅度与速度都比初版加大。
const MOTION = NODES.map((_, i) => ({
  ax: 14 + (i % 4) * 8,
  ay: 12 + ((i * 3) % 5) * 6,
  sx: 0.0006 + (i % 5) * 0.00012,
  sy: 0.0007 + ((i + 2) % 5) * 0.00012,
  px: i * 0.9,
  py: i * 1.3,
}));

export default function LoginGraphBackdrop({ className = "" }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const groupRefs = useRef<(SVGGElement | null)[]>([]);
  const edgeRefs = useRef<(SVGLineElement | null)[]>([]);
  const baseRef = useRef<[number, number][]>(NODES.map(([x, y]) => [x, y]));
  const dragRef = useRef<{ i: number; x: number; y: number } | null>(null);

  // 把客户端坐标换算到 SVG 用户坐标（兼容 preserveAspectRatio="slice" 的裁切缩放）
  function toSvg(clientX: number, clientY: number): [number, number] | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return [p.x, p.y];
  }

  // 漂移动画：直接改 DOM 属性，不走 React 重渲染
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = baseRef.current;
    let raf = 0;

    const frame = (now: number) => {
      const cur: [number, number][] = base.map(([bx, by], i) => {
        const d = dragRef.current;
        if (d && d.i === i) return [d.x, d.y]; // 正在拖动：钉在指针处
        if (reduce) return [bx, by];
        const m = MOTION[i];
        return [
          bx + Math.sin(now * m.sx + m.px) * m.ax,
          by + Math.cos(now * m.sy + m.py) * m.ay,
        ];
      });
      for (let i = 0; i < cur.length; i++) {
        const g = groupRefs.current[i];
        if (g) g.setAttribute("transform", `translate(${cur[i][0]} ${cur[i][1]})`);
      }
      for (let j = 0; j < EDGES.length; j++) {
        const [a, b] = EDGES[j];
        const l = edgeRefs.current[j];
        if (l) {
          l.setAttribute("x1", String(cur[a][0]));
          l.setAttribute("y1", String(cur[a][1]));
          l.setAttribute("x2", String(cur[b][0]));
          l.setAttribute("y2", String(cur[b][1]));
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 拖动：指针移动/松手挂在 window 上，离开节点也能继续拖
  useEffect(() => {
    function onMove(e: PointerEvent) {
      const d = dragRef.current;
      if (!d) return;
      const p = toSvg(e.clientX, e.clientY);
      if (p) dragRef.current = { i: d.i, x: p[0], y: p[1] };
    }
    function onUp() {
      const d = dragRef.current;
      if (d) {
        baseRef.current[d.i] = [d.x, d.y]; // 松手后从新位置继续漂移
        dragRef.current = null;
      }
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  function startDrag(i: number, e: React.PointerEvent) {
    e.preventDefault();
    const p = toSvg(e.clientX, e.clientY);
    if (p) dragRef.current = { i, x: p[0], y: p[1] };
  }

  return (
    <svg
      ref={svgRef}
      className={className}
      viewBox="0 0 1200 760"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      style={{ color: "var(--ink)" }}
    >
      <g stroke="currentColor" strokeOpacity={0.1} strokeWidth={1}>
        {EDGES.map(([a, b], j) => (
          <line
            key={j}
            ref={(el) => {
              edgeRefs.current[j] = el;
            }}
            x1={NODES[a][0]}
            y1={NODES[a][1]}
            x2={NODES[b][0]}
            y2={NODES[b][1]}
          />
        ))}
      </g>
      {NODES.map(([x, y], i) => {
        const orange = ORANGE.has(i);
        return (
          <g
            key={i}
            ref={(el) => {
              groupRefs.current[i] = el;
            }}
            transform={`translate(${x} ${y})`}
            style={{ pointerEvents: "all", cursor: "grab", touchAction: "none" }}
            onPointerDown={(e) => startDrag(i, e)}
          >
            {/* 透明大命中区，方便抓取小节点 */}
            <circle r={16} fill="transparent" />
            {/* 可见节点：橙=实心，黑=空心 */}
            {orange ? (
              <circle r={5} fill="var(--accent)" />
            ) : (
              <circle r={4} fill="var(--paper)" stroke="currentColor" strokeOpacity={0.4} strokeWidth={1} />
            )}
          </g>
        );
      })}
    </svg>
  );
}

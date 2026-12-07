// Hình vẽ nhỏ dùng chung: hình người tô nhóm cơ, vòng tiến độ, biểu đồ đường mini.
import type { ReactNode } from "react";
import type { Muscle } from "../types";

type Load = Partial<Record<Muscle, number>>;

/** Hình người mặt trước + mặt sau. `load` 0..1 theo nhóm cơ → đậm nhạt màu nhấn. */
export function BodyMap({
  load,
  width = 200,
  className,
}: {
  load: Load;
  width?: number;
  className?: string;
}) {
  const f = (m: Muscle) => {
    const v = load[m];
    return v
      ? { fill: "var(--accent)", fillOpacity: 0.28 + v * 0.72 }
      : { fill: "var(--line)" };
  };
  const limbs = (arm: Muscle, fore: Muscle) => (
    <>
      <rect x="9" y="32" width="6" height="17" rx="3" {...f(arm)} />
      <rect x="45" y="32" width="6" height="17" rx="3" {...f(arm)} />
      <rect x="7" y="50" width="5.5" height="17" rx="2.7" {...f(fore)} />
      <rect x="47.5" y="50" width="5.5" height="17" rx="2.7" {...f(fore)} />
      <rect x="22" y="91" width="6" height="22" rx="3" {...f("calves")} />
      <rect x="32" y="91" width="6" height="22" rx="3" {...f("calves")} />
    </>
  );
  return (
    <svg
      viewBox="0 0 130 122"
      width={width}
      height={(width * 122) / 130}
      className={className}
      role="img"
      aria-label="Nhóm cơ"
    >
      <g>
        <circle cx="30" cy="10" r="7" fill="var(--line)" />
        <ellipse cx="17" cy="27" rx="6" ry="5" {...f("shoulders")} />
        <ellipse cx="43" cy="27" rx="6" ry="5" {...f("shoulders")} />
        <rect x="22" y="23" width="7.5" height="13" rx="3" {...f("chest")} />
        <rect x="30.5" y="23" width="7.5" height="13" rx="3" {...f("chest")} />
        <rect x="23" y="37" width="14" height="20" rx="3" {...f("core")} />
        {limbs("biceps", "forearms")}
        <rect
          x="18.5"
          y="58"
          width="3"
          height="14"
          rx="1.5"
          {...f("abductors")}
        />
        <rect
          x="38.5"
          y="58"
          width="3"
          height="14"
          rx="1.5"
          {...f("abductors")}
        />
        <rect x="22" y="59" width="7.5" height="29" rx="3.7" {...f("quads")} />
        <rect
          x="30.5"
          y="59"
          width="7.5"
          height="29"
          rx="3.7"
          {...f("quads")}
        />
        <path d="M28.5 60 h3 l-0.6 14 h-1.8 z" {...f("adductors")} />
        <text
          x="30"
          y="121"
          textAnchor="middle"
          fontSize="6"
          fill="var(--mute)"
        >
          Trước
        </text>
      </g>
      <g transform="translate(70 0)">
        <circle cx="30" cy="10" r="7" fill="var(--line)" />
        <ellipse cx="17" cy="27" rx="6" ry="5" {...f("rear_delts")} />
        <ellipse cx="43" cy="27" rx="6" ry="5" {...f("rear_delts")} />
        <rect x="22" y="22" width="16" height="10" rx="3" {...f("back")} />
        <path d="M22 33 h16 l-3 18 h-10 z" {...f("lats")} />
        {limbs("triceps", "forearms")}
        <rect x="21" y="52" width="18" height="9" rx="4" {...f("glutes")} />
        <rect x="21" y="62" width="8" height="26" rx="4" {...f("hamstrings")} />
        <rect x="31" y="62" width="8" height="26" rx="4" {...f("hamstrings")} />
        <text
          x="30"
          y="121"
          textAnchor="middle"
          fontSize="6"
          fill="var(--mute)"
        >
          Sau
        </text>
      </g>
    </svg>
  );
}

/** Vòng tiến độ (0..1). */
export function Ring({
  value,
  size = 64,
  stroke = 7,
  color = "var(--accent)",
  track = "var(--card2)",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={track}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          style={{ transition: "stroke-dasharray .25s linear", opacity: v > 0 ? 1 : 0 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        {children}
      </div>
    </div>
  );
}

/** Biểu đồ đường mini (không trục). */
export function Sparkline({
  values,
  width = 120,
  height = 28,
  color = "var(--accent)",
  fill = false,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
}) {
  if (values.length < 2) return <div style={{ height }} />;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const sx = width / (values.length - 1);
  const pts = values.map(
    (v, i) =>
      [
        i * sx,
        height - 3 - ((v - min) / (max - min || 1)) * (height - 6),
      ] as const,
  );
  const d = pts
    .map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
    .join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg
      width="100%"
      height={height}
      viewBox={`-3 0 ${width + 6} ${height}`}
      preserveAspectRatio="none"
      className="block overflow-visible"
    >
      {fill && (
        <path
          d={`${d} L${width} ${height} L0 ${height} Z`}
          fill={color}
          fillOpacity={0.15}
        />
      )}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r={2.8} fill={color} />
    </svg>
  );
}

/** Cột đứng mini có nhãn. */
export function Bars({
  values,
  labels,
  height = 80,
  color = "var(--run)",
  dim,
}: {
  values: number[];
  labels?: string[];
  height?: number;
  color?: string;
  dim?: (i: number) => boolean;
}) {
  const max = Math.max(1, ...values);
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }}>
        {values.map((v, i) => (
          <div
            key={i}
            className="flex-1 rounded-md"
            style={{
              height: `${Math.max(4, (v / max) * 100)}%`,
              // Cột mờ = pha màu với nền thẻ (không dùng opacity: tránh ra màu xám/tím)
              background: dim?.(i)
                ? `color-mix(in oklab, ${color} 40%, var(--card))`
                : color,
            }}
          />
        ))}
      </div>
      {labels && (
        <div className="mt-1 flex gap-1.5 text-center text-[10px] text-mute">
          {labels.map((l, i) => (
            <div key={i} className="flex-1">
              {l}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


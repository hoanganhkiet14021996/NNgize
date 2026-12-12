import type { CSSProperties } from "react";
import type React from "react";

export interface IconProps {
  size?: number | string;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
}

type DayKind = "strength" | "run" | "sport" | "rest";

/** Khung chung cho icon nét (cùng kiểu Lucide: nét 2, đầu tròn, màu theo chữ). */
function Svg({ size = 16, className, style, strokeWidth = 2, label, children }: IconProps & { label: string; children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      role="img"
      aria-label={label}
    >
      {children}
    </svg>
  );
}

export const LiftIcon = (p: IconProps) => (
  <Svg {...p} label="Tạ">
    <rect x="5" y="6" width="3.5" height="12" rx="1.2" />
    <rect x="15.5" y="6" width="3.5" height="12" rx="1.2" />
    <path d="M8.5 12h7M2.5 9.5v5M21.5 9.5v5" />
  </Svg>
);

export const RunIcon = (p: IconProps) => (
  <Svg {...p} label="Chạy">
    <circle cx="15" cy="4.2" r="2" />
    <path d="M6 10.5 9.5 8l4-.5 2.5 3 3 .5M13.5 7.5 11 13l3 3-1 5M11 13l-3 3H5" />
  </Svg>
);

export const BallIcon = (p: IconProps) => (
  <Svg {...p} label="Đá banh">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8.2l3.4 2.4-1.3 4h-4.2l-1.3-4zM12 3v5.2M15.4 10.6l4.8-1.6M14.1 14.6l2.9 4M9.9 14.6 7 18.6M8.6 10.6 3.8 9" />
  </Svg>
);

export const RestIcon = (p: IconProps) => (
  <Svg {...p} label="Nghỉ">
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </Svg>
);

export const TYPE_ICON: Record<DayKind, (p: IconProps) => React.ReactElement> = {
  strength: LiftIcon,
  run: RunIcon,
  sport: BallIcon,
  rest: RestIcon,
};

/** Màu khối đặc theo loại (nền ô vuông icon, nút): tạ = than chì, chạy + đá banh = xanh dương. */
export const TYPE_BLOCK: Record<DayKind, string> = {
  strength: "var(--lift-b)",
  run: "var(--run-b)",
  sport: "var(--run-b)",
  rest: "var(--card2)",
};

/** Màu nét icon khi đứng riêng (lịch, dải tuần): tạ = vàng nhấn, chạy/đá banh = xanh dương. */
export const TYPE_INK: Record<DayKind, string> = {
  strength: "var(--accent)",
  run: "var(--run)",
  sport: "var(--run)",
  rest: "var(--mute)",
};

/** Ô vuông màu + icon trắng (mẫu "dòng danh sách" iOS). size = cạnh ô. */
export function TypeBadge({ type, size = 30, className }: { type: DayKind; size?: number; className?: string }) {
  const I = TYPE_ICON[type];
  return (
    <span
      className={"grid shrink-0 place-items-center " + (className ?? "")}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        background: TYPE_BLOCK[type],
        color: type === "rest" ? "var(--mute)" : "#fff",
      }}
    >
      <I size={Math.round(size * 0.6)} />
    </span>
  );
}

/** Logo app (chữ N tia sét vàng trên ô tối bo góc) — giống icon màn hình chính, nguồn: assets/logo.svg. */
export function AppLogo({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="NNgize"
    >
      <rect width="1024" height="1024" rx="228" fill="#1d1d21" />
      <polygon points="281,242 471,462 391,462 391,676 281,782" fill="#f6dc95" />
      <polygon
        points="633,350 743,242 743,782 537,543 537,631 391,462 487,462 487,380 633,549"
        fill="#e3bd6a"
      />
      <polygon points="391,462 743,656 743,782 537,543 537,631" fill="#b98a3c" />
    </svg>
  );
}

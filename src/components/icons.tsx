import type { CSSProperties } from "react";

export interface IconProps {
  size?: number | string;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
}

/** Icon bằng emoji (đẹp sẵn trên iPhone, giống khung chat). Cùng props với icon lucide để thay thế được. */
export function emojiIcon(char: string, label: string) {
  function EmojiIcon({ size = 16, className, style }: IconProps) {
    return (
      <span
        role="img"
        aria-label={label}
        className={className}
        style={{
          fontSize: typeof size === "number" ? size * 0.95 : size,
          lineHeight: 1,
          display: "inline-block",
          ...style,
        }}
      >
        {char}
      </span>
    );
  }
  return EmojiIcon;
}

export const TYPE_EMOJI = {
  strength: "🏋️",
  run: "🏃",
  sport: "⚽",
  rest: "🌙",
} as const;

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

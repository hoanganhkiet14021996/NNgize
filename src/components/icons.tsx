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

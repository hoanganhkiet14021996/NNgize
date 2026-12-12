import { RUN_KINDS } from "../data/runKinds";
import type { RunKind } from "../types";
import { cx } from "./ui";

/** Chọn loại chạy: Easy / Zone 2 / Long run / Interval / Tempo / Hồi phục. Bấm lại để bỏ chọn. */
export function RunKindPicker({
  value,
  onChange,
}: {
  value?: RunKind;
  onChange: (v: RunKind | undefined) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {RUN_KINDS.map((k) => (
        <button
          key={k.v}
          type="button"
          onClick={() => onChange(value === k.v ? undefined : k.v)}
          className={cx(
            "h-10 rounded-xl text-foot font-medium",
            value === k.v ? "bg-run text-on-accent" : "bg-card2 text-sub",
          )}
        >
          {k.label}
        </button>
      ))}
    </div>
  );
}

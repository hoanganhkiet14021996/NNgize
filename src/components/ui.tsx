import { X } from 'lucide-react'
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { parseNum } from '../lib/format'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

type Variant = 'primary' | 'ghost' | 'soft' | 'danger' | 'run'
export function Button({ variant = 'soft', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v: Record<Variant, string> = {
    primary: 'bg-accent text-on-accent font-semibold',
    soft: 'bg-card2 text-ink font-medium',
    ghost: 'text-sub',
    danger: 'bg-bad-soft text-bad',
    run: 'bg-run text-on-accent font-semibold',
  }
  return (
    <button
      {...p}
      className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-body transition active:scale-[0.97] disabled:opacity-40', v[variant], className)}
    />
  )
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx('rounded-2xl bg-card p-4', onClick && 'cursor-pointer transition active:scale-[0.985] active:bg-card2', className)}>
      {children}
    </div>
  )
}

export function Chip({ children, tone = 'mute', className }: { children: ReactNode; tone?: 'mute' | 'accent' | 'run' | 'sport' | 'bad'; className?: string }) {
  const t = {
    mute: 'bg-card2 text-sub',
    accent: 'bg-accent-soft text-accent',
    run: 'bg-run-soft text-run',
    sport: 'bg-sport-soft text-sport',
    bad: 'bg-bad-soft text-bad',
  }[tone]
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-foot font-medium', t, className)}>{children}</span>
}

/** Bảng trượt từ dưới lên. Bấm ra ngoài KHÔNG đóng (tránh mất chữ đang gõ) trừ khi dismissOnBackdrop. */
export function Sheet({ open, onClose, title, children, dismissOnBackdrop = true }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; dismissOnBackdrop?: boolean }) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={dismissOnBackdrop ? onClose : undefined}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-up pb-safe flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[22px] bg-card"
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
          <div className="text-head font-semibold">{title}</div>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-full bg-card2 text-sub" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4">{children}</div>
      </div>
    </div>
  )
}

/** Ô số: cho phép gõ dở ("62." / "") mà không nhảy giá trị. Chấm = thập phân, phẩy = hàng nghìn. */
export function NumInput({ value, onChange, className, placeholder, step = 'any' }: { value?: number; onChange: (v?: number) => void; className?: string; placeholder?: string; step?: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value))
  useEffect(() => {
    const parsed = parseNum(text)
    if (parsed !== value) setText(value === undefined ? '' : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      inputMode="decimal"
      step={step}
      value={text}
      placeholder={placeholder}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value
        setText(t)
        if (t.trim() === '') return onChange(undefined)
        const v = parseNum(t)
        if (v !== undefined) onChange(v)
      }}
      // nền mặc định bg-bg, trừ khi className tự đặt nền (vd. bg-transparent trong bảng set)
      className={cx('h-11 w-full rounded-xl px-2 text-center tnum outline-none focus:ring-2 focus:ring-accent', !/bg-/.test(className ?? '') && 'bg-bg', className)}
    />
  )
}

/** Nút bấm 2 lần để xác nhận (không dùng window.confirm: trình duyệt trong app không hiện). */
export function ConfirmButton({ onConfirm, children, confirmText = 'Bấm lần nữa để xác nhận', variant = 'danger', className }: { onConfirm: () => void; children: ReactNode; confirmText?: string; variant?: Variant; className?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <Button variant={variant} className={className} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? confirmText : children}
    </Button>
  )
}

export function Scale({ value, onChange, from, to, labels }: { value?: number; onChange: (v?: number) => void; from: number; to: number; labels?: [string, string] }) {
  const n = to - from + 1
  return (
    <div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }, (_, i) => from + i).map((v) => (
          <button
            key={v}
            onClick={() => onChange(value === v ? undefined : v)}
            className={cx('h-10 rounded-lg text-foot tnum', value === v ? 'bg-seg-on font-semibold text-seg-on-ink' : 'bg-card2 text-sub')}
          >
            {v}
          </button>
        ))}
      </div>
      {labels && (
        <div className="mt-1 flex justify-between text-foot text-mute">
          <span>{labels[0]}</span>
          <span>{labels[1]}</span>
        </div>
      )}
    </div>
  )
}

/** Thanh chọn kiểu iPhone (đổi cách xem cùng 1 nội dung): rãnh xám, ô đang chọn = viên sáng hơn + chữ đậm.
 *  Dùng cho MỌI lựa chọn 2–4 ô ngang hàng trong app (không tô vàng: vàng chỉ dành cho nút chính). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: readonly (readonly [T, ReactNode])[]
  className?: string
}) {
  return (
    <div
      className={cx('grid rounded-[10px] bg-seg-track p-0.5', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map(([k, l]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={cx(
            'h-9 truncate rounded-lg px-1 text-body transition',
            value === k ? 'bg-seg-on font-semibold text-seg-on-ink shadow-[0_2px_6px_rgba(0,0,0,.22)]' : 'text-sub',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="mb-2 text-head font-semibold text-ink">{children}</div>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line p-6 text-center text-foot text-mute">{children}</div>
}

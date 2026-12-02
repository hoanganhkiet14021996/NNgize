// Âm báo + giữ màn hình sáng. iPhone (Safari) không hỗ trợ rung trên web → dùng âm thanh.

let ctx: AudioContext | undefined

/** Gọi trong một lần bấm của người dùng (iPhone chỉ cho phát âm thanh sau khi người dùng chạm). */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    /* không có âm thanh cũng không sao */
  }
}

/** Tiếng "bíp" ngắn. count = số tiếng. */
export function beep(count = 3, freq = 880) {
  try {
    if (!ctx) return
    const t0 = ctx.currentTime
    for (let i = 0; i < count; i++) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = freq
      const t = t0 + i * 0.28
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 0.22)
    }
  } catch {
    /* bỏ qua */
  }
}

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* iPhone không có */
  }
}

// ── Giữ màn hình sáng khi đang tập ──
let lock: WakeLockSentinel | undefined
let want = false

export async function keepAwake(on: boolean) {
  want = on
  try {
    if (on && !lock && 'wakeLock' in navigator) {
      lock = await navigator.wakeLock.request('screen')
      lock.addEventListener('release', () => (lock = undefined))
    } else if (!on && lock) {
      await lock.release()
      lock = undefined
    }
  } catch {
    /* trình duyệt không hỗ trợ / pin yếu */
  }
}

// Màn hình bị khoá rồi mở lại → wake lock mất, xin lại
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && want) void keepAwake(true)
  })
}

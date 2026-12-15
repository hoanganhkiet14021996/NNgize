import { todayKey } from './date'
import { mergeShots, parseRunShot, shotMismatch, type RunShot } from './runShot'

/**
 * Ảnh → chữ đen trên nền trắng, trả về theo từng cỡ cần đọc.
 *  - Nền tối (Fitness, chữ màu): lấy kênh sáng nhất rồi đảo; xoá các mảng màu dài (thanh biểu đồ).
 *  - Nền sáng (Strava, chữ đen): xoá hết phần có màu (thanh xanh), tăng tương phản chữ xám.
 */
export function cleanPixels(d: Uint8ClampedArray, w: number): void {
  let sum = 0
  for (let i = 0; i < d.length; i += 400) sum += d[i] + d[i + 1] + d[i + 2]
  const dark = sum / (d.length / 400) / 3 < 128
  const bar = Math.round(w * 0.05)
  let run = 0
  for (let p = 0, i = 0; i < d.length; p++, i += 4) {
    const max = Math.max(d[i], d[i + 1], d[i + 2])
    const min = Math.min(d[i], d[i + 1], d[i + 2])
    const color = max - min > 50
    if (p % w === 0) run = 0
    run = color ? run + 1 : 0
    const v = dark ? 255 - max : color ? 255 : (min - 60) * 1.6
    d[i] = d[i + 1] = d[i + 2] = v
    if (dark && run >= bar) for (let k = run === bar ? bar - 1 : 0; k >= 0; k--) d[i - k * 4] = d[i - k * 4 + 1] = d[i - k * 4 + 2] = 255
  }
}

async function toInk(file: Blob, width: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(width / img.naturalWidth, 6000 / img.naturalHeight, 2.5)
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale)
    c.height = Math.round(img.naturalHeight * scale)
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, c.width, c.height)
    const px = g.getImageData(0, 0, c.width, c.height)
    cleanPixels(px.data, c.width)
    g.putImageData(px, 0, 0)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Đọc số liệu chạy từ ảnh chụp màn hình. Chạy hoàn toàn trên máy, ảnh không gửi đi đâu. */
export async function readRunShots(files: Blob[]): Promise<RunShot> {
  const { createWorker, PSM } = await import('tesseract.js')
  const base = new URL('ocr/', document.baseURI).href
  const worker = await createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core.wasm.js', langPath: base.replace(/\/$/, '') })
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    const shots: RunShot[] = []
    for (const f of files) {
      // Đọc ở 2 cỡ ảnh: số nào cỡ này sót thì cỡ kia bù
      const pair: RunShot[] = []
      for (const w of [1600, 2000]) {
        const { data } = await worker.recognize(await toInk(f, w))
        pair.push(parseRunShot(data.text, todayKey()))
      }
      if (shotMismatch(pair[0]) && !shotMismatch(pair[1])) pair.reverse()
      shots.push(mergeShots(pair))
    }
    return mergeShots(shots)
  } finally {
    await worker.terminate()
  }
}

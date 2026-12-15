import { todayKey } from './date'
import { mergeShots, parseRunShot, shotMismatch, type RunShot } from './runShot'

/** Ảnh → đen trên trắng (Fitness nền đen chữ màu: lấy kênh sáng nhất rồi đảo). */
async function toInk(file: Blob, width: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(width / img.naturalWidth, 6000 / img.naturalHeight, 2)
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale)
    c.height = Math.round(img.naturalHeight * scale)
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0, c.width, c.height)
    const px = g.getImageData(0, 0, c.width, c.height)
    const d = px.data
    let sum = 0
    for (let i = 0; i < d.length; i += 400) sum += d[i] + d[i + 1] + d[i + 2]
    const dark = sum / (d.length / 400) / 3 < 128
    for (let i = 0; i < d.length; i += 4) {
      const v = dark ? 255 - Math.max(d[i], d[i + 1], d[i + 2]) : Math.min(d[i], d[i + 1], d[i + 2])
      d[i] = d[i + 1] = d[i + 2] = v
    }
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
      for (const w of [1600, 1180]) {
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

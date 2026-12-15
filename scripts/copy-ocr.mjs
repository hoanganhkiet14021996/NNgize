// Chép bộ đọc chữ trong ảnh (Tesseract, ~7 MB) vào public/ocr để app tự phục vụ, không gọi CDN ngoài.
// Chạy tự động trước `npm run dev` / `npm run build`; public/ocr nằm trong .gitignore.
import { copyFileSync, mkdirSync } from 'node:fs'

mkdirSync('public/ocr', { recursive: true })
for (const [from, to] of [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'core.wasm.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
])
  copyFileSync(`node_modules/${from}`, `public/ocr/${to}`)

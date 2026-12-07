// Tạo icon PWA / iPhone từ logo assets/logo.svg. Chạy: node scripts/make-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const logo = readFileSync('assets/logo.svg', 'utf8')
// Icon vuông tràn nền (iPhone/Android tự bo góc): bỏ bo góc của nền
const square = logo.replace('rx="228" fill="url(#bg)"', 'fill="url(#bg)"')
// Maskable: Android có thể cắt hình tròn → thu nhỏ hình vào giữa, nền tràn
const inner = square.replace(/^[\s\S]*?<\/defs>/, '').replace(/<\/svg>\s*$/, '')
const defs = square.match(/<defs>[\s\S]*?<\/defs>/)[0]
const bgRect = '<rect width="1024" height="1024" fill="url(#bg)"/>'
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${defs}
  ${bgRect}
  <g transform="translate(512 512) scale(0.78) translate(-512 -512)">${inner.replace(bgRect, '')}</g></svg>`

const out = [
  ['public/apple-touch-icon.png', 180, square],
  ['public/icon-192.png', 192, square],
  ['public/icon-512.png', 512, square],
  ['public/maskable-512.png', 512, maskable],
]
for (const [file, size, svg] of out) {
  await sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toFile(file)
  console.log('ok', file)
}
// Favicon trên tab trình duyệt: dùng logo gốc (bo góc)
writeFileSync('public/icon.svg', logo)
console.log('ok public/icon.svg')

// Tạo icon PNG cho PWA / iPhone từ SVG chữ "NN". Chạy: node scripts/make-icons.mjs
import sharp from 'sharp'

const svg = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#18181b"/>
  <g transform="translate(256 256) scale(${1 - pad}) translate(-256 -256)">
    <text x="256" y="338" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="250" letter-spacing="-12" fill="#d9b66e">NN</text>
    <rect x="136" y="372" width="240" height="22" rx="11" fill="#d9b66e" opacity="0.55"/>
  </g>
</svg>`

const out = [
  ['public/apple-touch-icon.png', 180, 0.05],
  ['public/icon-192.png', 192, 0.05],
  ['public/icon-512.png', 512, 0.05],
  ['public/maskable-512.png', 512, 0.25],
]
for (const [file, size, pad] of out) {
  await sharp(Buffer.from(svg(size, pad))).png().toFile(file)
  console.log('ok', file)
}

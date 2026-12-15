import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// base './' → chạy được ở mọi đường dẫn GitHub Pages. Cổng riêng 5195 (các app khác dùng 5173/5190).
export default defineConfig({
  base: './',
  // host: true → điện thoại cùng Wi-Fi mở được http://<IP máy tính>:5195
  server: { port: 5195, host: true },
  build: { chunkSizeWarningLimit: 900 },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'NNgize',
        short_name: 'NNgize',
        description: 'Theo dõi tập gym & chạy bộ',
        lang: 'vi',
        theme_color: '#18181b',
        background_color: '#18181b',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // ocr/ (7 MB) chỉ tải khi bấm nhập từ ảnh, rồi giữ lại trên máy
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['ocr/**'],
        runtimeCaching: [{ urlPattern: /\/ocr\//, handler: 'CacheFirst', options: { cacheName: 'ocr' } }],
      },
    }),
  ],
})

import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: ['react', 'react-dom'],
  },
  // Chuyển /api sang máy chủ FastAPI (mặc định backend/ ở cổng 8000; đổi bằng API_PROXY_TARGET trong frontend/.env)
  server: {
    proxy: { '/api': loadEnv(mode, process.cwd(), '').API_PROXY_TARGET || 'http://localhost:8000' },
  },
  // Gom sẵn khi khởi động để tránh "Invalid hook call" do re-bundle giữa phiên
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-dom/client', 'react-router-dom', 'swiper/react', 'swiper/modules', 'lucide-react', 'i18next', 'react-i18next'],
  },
  // Test giao diện: npm test
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
  },
}))


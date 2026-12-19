import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // ECharts 已拆为懒加载块，阈值按拆包后的最大单块放宽
    chunkSizeWarningLimit: 600,
  },
})

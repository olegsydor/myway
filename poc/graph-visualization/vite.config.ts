import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({command, isPreview}) => ({
  define: {
    __GUEST_DEMO__: JSON.stringify(process.env.MYWAY_GUEST_DEMO === 'true' ||
      (command === 'serve' && !isPreview && process.env.MYWAY_GUEST_DEMO !== 'false')),
    __BUILD_VERSION__: JSON.stringify('26.9 · ' + new Date().toISOString().slice(0,16).replace('T',' ') + ' UTC'),
  },
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: process.env.MYWAY_API_TARGET ?? 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
}))

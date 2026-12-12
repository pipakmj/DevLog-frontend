import { defineConfig } from 'vite'
import { imagetools } from 'vite-imagetools'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), imagetools()],
  // 요청 객체와 인증 응답이 배포된 앱의 콘솔에 남지 않게 한다.
  esbuild: command === 'build' ? { drop: ['console', 'debugger'] } : {},
}))

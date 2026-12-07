import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    // Vite 8 defaults to oxc minification, which can rewrite TeaVM
    // (PlantUML) labels. Keep JS unminified; covered by tests/build-minify.test.ts.
    minify: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**'],
  },
})

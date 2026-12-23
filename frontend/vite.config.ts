/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: { proxy: { '/api': 'http://localhost:8080' } },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // os testes que preenchem formulários são lentos quando correm todos ao mesmo tempo
    testTimeout: 15_000,
    // com um worker por núcleo ficavam sem CPU e passavam desse tempo
    maxWorkers: '50%',
    // os testes do Playwright (e2e/) correm com `npm run test:e2e`, não no Vitest
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})

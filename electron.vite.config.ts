import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'

/** Dev needs inline scripts for HMR, so the strict CSP is only added to production builds. */
const csp: Plugin = {
  name: 'pulsedesk-csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:",
      },
      injectTo: 'head-prepend',
    },
  ],
}

const page = (name: string) => resolve(import.meta.dirname, `src/renderer/${name}.html`)

export default defineConfig({
  main: {},
  preload: {
    build: {
      // Sandboxed preloads must be CommonJS.
      rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } },
    },
  },
  renderer: {
    plugins: [react(), csp],
    build: {
      // The CSP does not allow data: fonts.
      assetsInlineLimit: 0,
      rollupOptions: {
        input: { panel: page('panel'), overlay: page('overlay'), engine: page('engine') },
      },
    },
  },
})

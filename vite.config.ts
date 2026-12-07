import { defineConfig, type Connect, type Plugin } from 'vite'
import { diary } from './src/diary/compile'

const configureVoxism: Connect.NextHandleFunction = (request, response, next) => {
  const path = request.url?.split('?')[0]
  if (path === '/play/voxism' || path === '/play/voxism/') {
    response.writeHead(307, { Location: '/play/voxism/v1/index.html' }).end()
    return
  }
  if (path?.startsWith('/play/voxism/v1/')) {
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  }
  next()
}

const voxismHeaders: Plugin = {
  name: 'voxism-isolation',
  configureServer(server) { server.middlewares.use(configureVoxism) },
  configurePreviewServer(server) { server.middlewares.use(configureVoxism) },
}

export default defineConfig({
  plugins: [voxismHeaders, diary()],
  build: {
    target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500,
    // separate pages: the island, the cottage (/cottage/), the diary (/diary/), and account & photo curation (/account/)
    rollupOptions: { input: { island: 'index.html', cottage: 'cottage/index.html', diary: 'diary/index.html', account: 'account/index.html' } },
  },
  server: { port: 5173 },
})

import { defineConfig, type Connect, type Plugin } from 'vite'
import { diary } from './src/diary/compile'
import { fetchHevySummary } from './src/shared/hevyData'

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

const configureHevy: Connect.NextHandleFunction = async (request, response, next) => {
  const path = request.url?.split('?')[0]
  if (path !== '/api/hevy') {
    next()
    return
  }
  try {
    const data = await fetchHevySummary(fetch)
    response.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=120',
    })
    response.end(JSON.stringify(data))
  } catch (err) {
    response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
    response.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Hevy unavailable' }))
  }
}

const voxismHeaders: Plugin = {
  name: 'voxism-isolation',
  configureServer(server) { server.middlewares.use(configureVoxism); server.middlewares.use(configureHevy) },
  configurePreviewServer(server) { server.middlewares.use(configureVoxism); server.middlewares.use(configureHevy) },
}

export default defineConfig({
  plugins: [voxismHeaders, diary()],
  build: {
    target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500,
    // separate pages: the island, /cottage/, /diary/, /account/, and /forum/
    rollupOptions: { input: { island: 'index.html', cottage: 'cottage/index.html', diary: 'diary/index.html', account: 'account/index.html', forum: 'forum/index.html' } },
  },
  server: { port: 5173 },
})

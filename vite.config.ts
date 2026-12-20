import { Readable } from 'node:stream'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { diary } from './src/diary/compile.ts'
import { GET as readHevy } from './api/hevy.ts'
import { POST as importHevy } from './api/hevy-import.ts'
import { GET as readGoodreads } from './api/goodreads.ts'
import { GET as scheduledSync, POST as hevyWebhook } from './api/hevy-sync.ts'
import { POST as saveEndpoint } from './api/save.ts'
import { GET as readLeaderboard, POST as moderateLeaderboard } from './api/leaderboard.ts'
import { DELETE as deleteAvatar, GET as readAvatar, POST as uploadAvatar } from './api/avatar.ts'
import { DELETE as deleteChatImage, GET as readChatImage, POST as uploadChatImage } from './api/chat-image.ts'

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

type Handler = (request: Request) => Promise<Response>
const apiRoutes: Record<string, Partial<Record<string, Handler>>> = {
  '/api/goodreads': { GET: readGoodreads },
  '/api/hevy': { GET: readHevy },
  '/api/hevy-import': { POST: importHevy },
  '/api/hevy-sync': { GET: scheduledSync, POST: hevyWebhook },
  '/api/save': { POST: saveEndpoint },
  '/api/leaderboard': { GET: readLeaderboard, POST: moderateLeaderboard },
  '/api/avatar': { GET: readAvatar, POST: uploadAvatar, DELETE: deleteAvatar },
  '/api/chat-image': { GET: readChatImage, POST: uploadChatImage, DELETE: deleteChatImage },
}

const configureApi: Connect.NextHandleFunction = async (incoming, outgoing, next) => {
  const url = new URL(incoming.url ?? '/', 'http://localhost')
  if (!Object.hasOwn(apiRoutes, url.pathname)) {
    next()
    return
  }
  const method = incoming.method ?? 'GET'
  const handlers = apiRoutes[url.pathname]
  const run = Object.hasOwn(handlers, method) ? handlers[method] : undefined
  if (!run) {
    outgoing.writeHead(405, { Allow: Object.keys(handlers).join(', ') }).end()
    return
  }
  const headers = new Headers()
  for (const [name, value] of Object.entries(incoming.headers)) {
    if (typeof value === 'string') headers.set(name, value)
    else for (const part of value ?? []) headers.append(name, part)
  }
  try {
    const init: RequestInit & { duplex?: 'half' } = { method, headers }
    if (method === 'POST') {
      init.body = Readable.toWeb(incoming) as ReadableStream<Uint8Array>
      init.duplex = 'half'
    }
    const response = await run(new Request(url, init))
    outgoing.writeHead(response.status, Object.fromEntries(response.headers))
    if (response.status === 204 || response.status === 304) {
      outgoing.end()
    } else {
      outgoing.end(Buffer.from(await response.arrayBuffer()))
    }
  } catch {
    outgoing.writeHead(500, { 'Content-Type': 'application/json' })
    outgoing.end(JSON.stringify({ error: 'Service unavailable' }))
  }
}

const voxismHeaders: Plugin = {
  name: 'voxism-isolation',
  configureServer(server) { server.middlewares.use(configureVoxism); server.middlewares.use(configureApi) },
  configurePreviewServer(server) { server.middlewares.use(configureVoxism); server.middlewares.use(configureApi) },
}

export default defineConfig({
  plugins: [voxismHeaders, diary()],
  build: {
    target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500,
    rollupOptions: { input: {
      island: 'index.html',
      cottage: 'cottage/index.html',
      collection: 'cottage/collection/index.html',
      diary: 'diary/index.html',
      account: 'account/index.html',
      forum: 'forum/index.html',
    } },
  },
  server: { port: 5173 },
})

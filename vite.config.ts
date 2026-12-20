import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { diary } from './src/diary/compile.ts'
import { professional } from './src/content.ts'
import { SUBDOMAINS, getSubdomainConfig, type SubdomainConfig } from './src/shared/subdomains.ts'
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

const escAttr = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function replaceRequired(html: string, pattern: RegExp, replacement: string, label: string): string {
  if (!pattern.test(html)) throw new Error(`[subdomains] failed to rewrite ${label} in index.html`)
  return html.replace(pattern, () => replacement)
}

function applySubdomainHtml(indexHtml: string, cfg: SubdomainConfig): string {
  const title = cfg.seoKey === 'portfolio' ? professional.seo.portfolioTitle : professional.seo.prodevTitle
  const description = cfg.seoKey === 'portfolio' ? professional.seo.portfolioDescription : professional.seo.prodevDescription
  const eTitle = escAttr(title)
  const eDesc = escAttr(description)
  const eCanon = escAttr(cfg.canonicalUrl)
  const eRobots = escAttr(cfg.robots)
  let html = indexHtml
  html = replaceRequired(html, /<html lang="en">/, `<html lang="en" data-site-mode="${cfg.variant}" data-site-host="${cfg.host}">`, 'html tag')
  html = replaceRequired(html, /<title>[\s\S]*?<\/title>/, `<title>${eTitle}</title>`, 'title')
  html = replaceRequired(html, /<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${eDesc}" />`, 'meta description')
  html = replaceRequired(html, /<meta name="robots" content="[^"]*"\s*\/?>/, `<meta name="robots" content="${eRobots}" />`, 'meta robots')
  html = replaceRequired(html, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${eCanon}" />`, 'canonical link')
  html = replaceRequired(
    html,
    /<meta name="theme-color" content="[^"]*"\s*\/?>/,
    '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f8f6f1" />\n    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#141311" />',
    'theme-color',
  )
  html = replaceRequired(html, /<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${eTitle}" />`, 'og:title')
  html = replaceRequired(html, /<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${eDesc}" />`, 'og:description')
  html = replaceRequired(html, /<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${eCanon}" />`, 'og:url')
  html = replaceRequired(html, /<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${eTitle}" />`, 'twitter:title')
  html = replaceRequired(html, /<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${eDesc}" />`, 'twitter:description')
  return html
}

const subdomainHosts = ['matthewsuban.com', ...SUBDOMAINS.map((s) => s.host)]

const subdomainRouting: Plugin = {
  name: 'subdomain-routing',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const indexAsset = bundle['index.html']
      if (!indexAsset || indexAsset.type !== 'asset') {
        throw new Error('[subdomains] missing built index.html asset')
      }
      const indexHtml = typeof indexAsset.source === 'string'
        ? indexAsset.source
        : Buffer.from(indexAsset.source).toString('utf8')
      for (const cfg of SUBDOMAINS) {
        this.emitFile({
          type: 'asset',
          fileName: cfg.htmlPath.slice(1),
          source: applySubdomainHtml(indexHtml, cfg),
        })
      }
    },
  },
  configureServer(server) {
    server.middlewares.use(async (request, response, next) => {
      const method = request.method ?? 'GET'
      const cfg = getSubdomainConfig(request.headers.host)
      const rawUrl = request.url ?? '/'
      const qIndex = rawUrl.indexOf('?')
      const path = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex)
      if (!cfg) {
        if (path.startsWith('/sites/')) response.setHeader('X-Robots-Tag', 'noindex, follow')
        next()
        return
      }
      if (cfg.robots === 'noindex, follow') response.setHeader('X-Robots-Tag', cfg.robots)
      if ((method !== 'GET' && method !== 'HEAD') || (path !== '/' && path !== '/index.html')) {
        next()
        return
      }
      try {
        response.setHeader('X-Robots-Tag', cfg.robots)
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        const raw = readFileSync(join(server.config.root, 'index.html'), 'utf8')
        const html = await server.transformIndexHtml(rawUrl, applySubdomainHtml(raw, cfg))
        response.statusCode = 200
        response.end(method === 'HEAD' ? undefined : html)
      } catch (err) {
        next(err)
      }
    })
  },
  configurePreviewServer(server) {
    server.middlewares.use((request, response, next) => {
      const method = request.method ?? 'GET'
      const cfg = getSubdomainConfig(request.headers.host)
      const rawUrl = request.url ?? '/'
      const qIndex = rawUrl.indexOf('?')
      const path = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex)
      const query = qIndex === -1 ? '' : rawUrl.slice(qIndex)
      if (!cfg) {
        if (path.startsWith('/sites/')) response.setHeader('X-Robots-Tag', 'noindex, follow')
        next()
        return
      }
      if (cfg.robots === 'noindex, follow') response.setHeader('X-Robots-Tag', cfg.robots)
      if ((method === 'GET' || method === 'HEAD') && (path === '/' || path === '/index.html')) {
        response.setHeader('X-Robots-Tag', cfg.robots)
        request.url = `${cfg.htmlPath}${query}`
      }
      next()
    })
  },
}

const voxismHeaders: Plugin = {
  name: 'voxism-isolation',
  configureServer(server) { server.middlewares.use(configureVoxism); server.middlewares.use(configureApi) },
  configurePreviewServer(server) { server.middlewares.use(configureVoxism); server.middlewares.use(configureApi) },
}

export default defineConfig({
  plugins: [subdomainRouting, voxismHeaders, diary()],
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
  server: { port: 5173, allowedHosts: subdomainHosts },
  preview: { allowedHosts: subdomainHosts },
})

/// <reference types="node" />
/**
 * The diary's entries (task 44), compiled at build time by a Vite plugin (vite.config.ts), never shipped as code:
 * every `content/diary/*.md` becomes { slug, title, date, html }. Front matter on top:
 *
 *   ---
 *   title: A day at the tide pools
 *   date: 2026-12-05
 *   draft: true          (optional: shown by `npm run dev`, left out of the built site)
 *   ---
 *
 * The Markdown is a small, safe subset: paragraphs, ## and ### headings, **bold**, *italic*, `code`, [links](url),
 * ![pictures](url), - and 1. lists, > quotes, ``` code blocks and --- rules. Raw HTML is shown as text, never run.
 *
 *   virtual:diary        every entry with its HTML (the diary page)
 *   virtual:diary-index  slug, title and date only (the island's panel and simple page)
 */
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { Plugin } from 'vite'

export interface Entry { slug: string; title: string; date: string; html: string; draft: boolean }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
/** only web, site-relative and in-page links; anything else (javascript:, data:) is dropped */
const safeUrl = (u: string) => (/^(https?:\/\/|\/|#|\.\/|[\w-]+\.\w+)/i.test(u.trim()) && !/^\s*(javascript|data|vbscript):/i.test(u) ? u.trim() : '#')

function inline(text: string) {
  let s = esc(text)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt, url) => `<img src="${safeUrl(url)}" alt="${alt}" loading="lazy" />`)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, t, url) => {
    const href = safeUrl(url)
    return `<a href="${href}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`
  })
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>')
  s = s.replace(/(^|[^_\w])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>')
  return s.replace(/ {2,}\n/g, '<br />').replace(/\n/g, ' ')
}

export function markdown(src: string) {
  const out: string[] = []
  for (const block of src.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const b = block.replace(/^\n+|\s+$/g, '')
    if (!b) continue
    const lines = b.split('\n')
    let m: RegExpMatchArray | null
    if (/^```/.test(b) && /```$/.test(b) && lines.length > 1) out.push(`<pre><code>${esc(lines.slice(1, -1).join('\n'))}</code></pre>`)
    else if ((m = b.match(/^(#{1,3})\s+(.*)$/)) && lines.length === 1) out.push(`<h${Math.min(3, m[1].length + 1)}>${inline(m[2])}</h${Math.min(3, m[1].length + 1)}>`)
    else if (/^(-{3,}|\*{3,})$/.test(b)) out.push('<hr />')
    else if (lines.every((l) => /^>\s?/.test(l))) out.push(`<blockquote>${markdown(lines.map((l) => l.replace(/^>\s?/, '')).join('\n'))}</blockquote>`)
    else if (lines.every((l) => /^\s*[-*]\s+/.test(l))) out.push(`<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('')}</ul>`)
    else if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) out.push(`<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`).join('')}</ol>`)
    else out.push(`<p>${inline(b)}</p>`)
  }
  return out.join('\n')
}

function frontMatter(src: string) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/)
  const meta: Record<string, string> = {}
  if (m) for (const line of m[1].split('\n')) { const kv = line.match(/^(\w+):\s*(.*)$/); if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim() }
  return { meta, body: m ? src.slice(m[0].length) : src }
}

export function readEntries(dir: string, withDrafts: boolean): Entry[] {
  let files: string[] = []
  try { files = readdirSync(dir).filter((f) => f.endsWith('.md')) } catch { return [] }
  return files.map((f) => {
    const { meta, body } = frontMatter(readFileSync(join(dir, f), 'utf8').replace(/\r\n?/g, '\n'))
    const slug = basename(f, '.md').toLowerCase().replace(/[^a-z0-9-]+/g, '-')
    const date = /^\d{4}-\d{2}-\d{2}$/.test(meta.date ?? '') ? meta.date : ''
    if (!date) throw new Error(`content/diary/${f}: front matter needs "date: YYYY-MM-DD"`)
    return { slug, title: meta.title || slug, date, html: markdown(body), draft: meta.draft === 'true' }
  }).filter((e) => withDrafts || !e.draft).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}

/** The Vite plugin: the two virtual modules, rebuilt (and the page reloaded) when an entry changes in dev. */
export function diary(): Plugin {
  const ids = { full: 'virtual:diary', index: 'virtual:diary-index' }
  let dev = false
  let dir = ''
  return {
    name: 'diary-entries',
    config(_c, env) { dev = env.command === 'serve' },
    configResolved(c) { dir = join(c.root, 'content', 'diary') },
    resolveId(id) { return id === ids.full || id === ids.index ? `\0${id}` : null },
    load(id) {
      if (id !== `\0${ids.full}` && id !== `\0${ids.index}`) return null
      const entries = readEntries(dir, dev)
      const data = id === `\0${ids.full}` ? entries : entries.map(({ slug, title, date, draft }) => ({ slug, title, date, draft }))
      return `export default ${JSON.stringify(data)}`
    },
    configureServer(server) {
      server.watcher.add(dir)
      const reload = (file: string) => {
        if (!file.startsWith(dir)) return
        for (const id of [ids.full, ids.index]) { const m = server.moduleGraph.getModuleById(`\0${id}`); if (m) server.moduleGraph.invalidateModule(m) }
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', reload); server.watcher.on('change', reload); server.watcher.on('unlink', reload)
    },
  }
}

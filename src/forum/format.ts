export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const URL_RE = /(https?:\/\/[^\s<>"'`]+)/g

/**
 * Strictly plain-text formatting with line breaks and safe http(s) auto-links.
 * Any HTML markup (`<script>`, `<img onerror=...>`, etc.) stays escaped literal text.
 */
export function formatPlainText(raw: string): string {
  const parts = raw.split(URL_RE)
  return parts
    .map((part, i) => {
      if (i % 2 === 1) {
        const clean = part.replace(/[.,!?;:)\]]+$/, '')
        const tail = part.slice(clean.length)
        return `<a href="${esc(clean)}" target="_blank" rel="noopener noreferrer">${esc(clean)}</a>${esc(tail)}`
      }
      return esc(part).replace(/\r?\n/g, '<br />')
    })
    .join('')
}

/**
 * Safely extract plain text from legacy TipTap JSONContent blog posts without rendering raw HTML.
 */
export function extractTipTapText(doc: unknown): string {
  if (typeof doc === 'string') return doc
  if (!doc || typeof doc !== 'object') return ''
  const lines: string[] = []
  const walk = (n: unknown): string => {
    if (!n || typeof n !== 'object') return ''
    const node = n as { type?: string; text?: string; content?: unknown[] }
    if (node.type === 'text') return node.text ?? ''
    if (node.type === 'hardBreak') return '\n'
    const inner = Array.isArray(node.content) ? node.content.map(walk).join('') : ''
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' || node.type === 'codeBlock') {
      if (inner.trim()) lines.push(inner)
      return ''
    }
    return inner
  }
  walk(doc)
  return lines.join('\n\n')
}

export function fmtDate(ms: number): string {
  if (!ms) return '—'
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function fmtDateTime(ms: number): string {
  if (!ms) return '—'
  return new Date(ms).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

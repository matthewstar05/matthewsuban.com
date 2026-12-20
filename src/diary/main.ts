import '../shared/staleBuild'
import './diary.css'
import entries from 'virtual:diary'
import { prefersReducedMotion } from '../core/settings'

/*
 * The diary (task 44): one entry at a time on a paper page, newest first, with an index. The URL's hash is the
 * entry (/diary/#first-snow), so entries can be linked to; ← → (or the buttons) turn the page.
 */

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const calm = prefersReducedMotion()
const page = $('#page'), index = $('#index'), where = $('#where')
const older = $<HTMLButtonElement>('#older'), newer = $<HTMLButtonElement>('#newer')
const contentsBtn = $<HTMLButtonElement>('#contents-btn'), contents = $('#contents')

const stamp = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return { long: d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), short: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }
}

index.innerHTML = entries.map((e) => `<li><a href="#${esc(e.slug)}" data-slug="${esc(e.slug)}"><span class="i-date">${esc(stamp(e.date).short)}</span><span class="i-title">${esc(e.title)}</span>${e.draft ? '<span class="i-draft">draft</span>' : ''}</a></li>`).join('')

let current = -1

function show(i: number, dir = 0) {
  if (!entries.length) {
    page.innerHTML = `<header class="page-head"><h2 class="page-title">The first page is still blank</h2></header><p>Matthew hasn't written in the journal yet. Check back soon.</p>`
    older.hidden = newer.hidden = true
    where.textContent = ''
    return
  }
  i = Math.max(0, Math.min(entries.length - 1, i))
  const e = entries[i], d = stamp(e.date)
  const fill = () => {
    page.innerHTML = `<header class="page-head">
        <time class="stamp" datetime="${e.date}">${esc(d.short)}</time>
        <h2 class="page-title">${esc(e.title)}</h2>
        <p class="page-date">${esc(d.long)}${e.draft ? ' · <span class="draft">draft, only shown while developing</span>' : ''}</p>
      </header>
      <div class="page-body">${e.html}</div>`
    page.scrollTop = 0
    // a picture is any height: pad its block to whole ruled lines, so the text after it stays on the rules
    for (const img of page.querySelectorAll<HTMLImageElement>('.page-body img')) {
      const block = img.closest<HTMLElement>('.page-body > *')
      if (block) new ResizeObserver(() => snap(block)).observe(img)
    }
  }
  if (current < 0 || calm || !dir) fill()
  else turn(dir, fill)
  current = i
  document.title = `${e.title} · Matthew Suban's diary`
  where.textContent = `${i + 1} of ${entries.length}`
  older.disabled = i >= entries.length - 1
  newer.disabled = i <= 0
  index.querySelectorAll('a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.slug === e.slug))
}

function snap(block: HTMLElement) {
  const line = parseFloat(getComputedStyle(page).lineHeight)
  block.style.paddingBottom = ''
  const over = parseFloat(getComputedStyle(block).height) % line   // the layout height: a page turn's transform doesn't change it
  if (over > 0.5 && line - over > 0.5) block.style.paddingBottom = `${line - over}px`
}

/** a page turn: the old page lifts away to one side, the new one settles from the other */
function turn(dir: number, fill: () => void) {
  const out = page.animate([{ transform: 'none', opacity: 1 }, { transform: `perspective(1400px) rotateY(${dir * 14}deg) translateX(${dir * -40}px)`, opacity: 0 }], { duration: 220, easing: 'ease-in' })
  out.onfinish = () => {
    fill()
    page.animate([{ transform: `perspective(1400px) rotateY(${-dir * 10}deg) translateX(${dir * 30}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.75,.25,1)' })
  }
}

const slugIndex = () => Math.max(0, entries.findIndex((e) => e.slug === decodeURIComponent(location.hash.slice(1))))
const go = (i: number) => { if (entries[i]) location.hash = entries[i].slug }

addEventListener('hashchange', () => { const i = slugIndex(); show(i, i > current ? -1 : 1); closeContents(); page.focus({ preventScroll: true }) })
older.addEventListener('click', () => go(current + 1))
newer.addEventListener('click', () => go(current - 1))
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'ArrowLeft') go(current + 1)
  else if (e.key === 'ArrowRight') go(current - 1)
  else if (e.key === 'Escape') closeContents()
})

// phones: the index folds away behind a "contents" button
function closeContents() { document.body.classList.remove('contents-open'); contentsBtn.setAttribute('aria-expanded', 'false') }
contentsBtn.addEventListener('click', () => {
  const open = !document.body.classList.contains('contents-open')
  document.body.classList.toggle('contents-open', open)
  contentsBtn.setAttribute('aria-expanded', String(open))
  if (open) contents.querySelector<HTMLElement>('a')?.focus()
})

show(slugIndex())

import {
  about, arcadeHint, chess, contact, creative, currencyWords, elsewhere, labels, projects, resume, site, type CreativeId, type Project, type SectionId,
} from '../content'
import { discoveryLabel } from '../shared/discoveries'
import { groveIconSvg, groveTitleHeader, type GroveIconId } from './groveIcons'
import { stickerSvg } from './stickers'
import { sameOrigin } from './photoSync'
import diary from 'virtual:diary-index'

/** HTML for every panel, built from content.ts. Placeholders get a TODO badge in dev and read "coming soon" in prod. */

const DEV = import.meta.env.DEV
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const todo = (what: string) => (DEV ? `<span class="todo" title="edit src/content.ts">TODO · ${esc(what)}</span>` : '')
const ext = (href: string) => (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '')

function chip(label: string, href: string, soft = true) {
  if (!href) return DEV ? `<span class="chip soft disabled">${esc(label)}</span>${todo('link')}` : ''
  return `<a class="chip${soft ? ' soft' : ''}" href="${esc(href)}"${ext(href)}>${esc(label)}</a>`
}

function head(eyebrow: string, title: string, icon?: GroveIconId) {
  const heading = `<h2 id="panel-title">${esc(title)}</h2>`
  return `${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}${icon ? `<div class="panel-head-row">${groveIconSvg(icon, 'grove-head-icon')}${heading}</div>` : heading}`
}

function stickerCopy(id: CreativeId, admin = false) {
  const { title, hint: defaultHint } = labels[id]
  const hint = id === 'games' ? arcadeHint(admin) : defaultHint
  const name = `${title} (${hint})`
  return { title, hint, label: id === 'games' && !admin ? name : `${name}: ${creative[id].blurb}` }
}

export function syncArcadeSticker(root: HTMLElement, admin: boolean) {
  const sticker = root.querySelector('[data-sticker="games"]')
  if (!sticker) return
  const { hint, label } = stickerCopy('games', admin)
  sticker.setAttribute('aria-label', label)
  sticker.querySelector('small')!.textContent = hint
}

function card(p: Project) {
  return `<article class="card${p.placeholder ? ' placeholder' : ''}">
    ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)} screenshot" loading="lazy" data-lightbox data-caption="${esc(p.title)}" />` : ''}
    <div class="card-body">
      <div class="card-top"><h4>${esc(p.title)}</h4><span class="kind">${esc(p.kind)} · ${esc(p.year)}</span></div>
      <p>${esc(p.blurb)}${p.placeholder ? todo('project') : ''}</p>
      ${p.tech.length || p.play ? `<div class="game-meta">${p.tech.length ? `<div class="tags">${p.tech.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}${p.play ? chip(p.play.label, p.play.href, false) : ''}</div>` : ''}
      ${p.screenshots?.length ? `<div class="strip">${p.screenshots.map((s, i) => `<img src="${esc(s)}" alt="${esc(p.title)} screenshot ${i + 1}" decoding="async" loading="lazy" draggable="false" data-lightbox data-caption="${esc(p.title)}" />`).join('')}</div>` : ''}
      ${p.links?.length ? `<div class="links">${p.links.map((l) => chip(l.label, l.href)).join('')}</div>` : ''}
    </div>
  </article>`
}

export function section(id: SectionId): string {
  const L = labels[id]
  switch (id) {
    case 'about':
      return `${head(L.hint, L.title)}
        <div class="headshot"><img src="${about.headshot}" alt="${esc(site.name)}" /><p class="lede">${esc(about.intro)}</p></div>
        ${about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
        <dl class="facts">${about.facts.map(({ label, value, degrees }) => `
          <dt>${esc(label)}</dt>
          <dd>${esc(value)}${degrees ? `<ul class="fact-degrees" role="list">${degrees.map(({ title, focus }) => `
            <li><strong>${esc(title)}</strong><br />Focus on ${esc(focus)}</li>`).join('')}</ul>` : ''}</dd>`).join('')}</dl>
        <div class="links">${chip('step inside the cottage →', '/cottage/?from=door', false).replace('>', ' data-enter-cottage>')}${chip('résumé', resume.href, false)}${contact.links.map((l) => chip(l.label, l.href)).join('')}</div>`
    case 'projects':
      return `${head(L.hint, L.title)}
        <p class="lede">Things I've built: engines, games and the web. ${resume.href ? '' : todo('resume')}</p>
        ${resume.href ? `<div class="links">${chip('download my résumé', resume.href, false)}</div>` : ''}
        <div class="cards">${projects.filter((p) => DEV || !p.placeholder).map(card).join('')}</div>`
    case 'contact':
      return `${head(L.hint, L.title)}
        <div class="letter">
          <p>${esc(contact.note)}</p>
          <ul class="emails">${contact.emails.map((m) => `
            <li><a href="mailto:${esc(m.address)}"><span class="email-label">${esc(m.label)}</span> <span class="email-address">${esc(m.address)}</span></a>
            <button type="button" class="copy" data-copy="${esc(m.address)}" aria-label="Copy ${esc(m.label)} email address">copy</button></li>`).join('')}
          </ul>
        </div>
        <p class="visually-hidden" role="status" aria-live="polite" data-copy-status></p>
        <div class="contact-actions">
          ${chip('leave me a note on the forum', '/forum/', false)}
          <div class="contact-socials">
            <h3>Socials:</h3>
            <div class="links">
              ${[...contact.links, ...contact.more].map((l) => chip(l.label, l.href)).join('')}
            </div>
          </div>
        </div>`
    case 'creative':
      return `${groveTitleHeader(esc(L.hint), esc(L.title))}
        <p class="lede">${esc(creative.intro)}</p>
        <div class="stickers grove">${(['photography', 'games', 'video', 'studio'] as CreativeId[]).map((c) => {
          const { title, hint, label } = stickerCopy(c)
          return `<a class="sticker" href="#/creative/${c}" data-sticker="${c}" aria-label="${esc(label)}">
            ${stickerSvg(c)}
            <span class="sticker-label" aria-hidden="true">${esc(title)}<small>${esc(hint)}</small></span>
          </a>`
        }).join('')}
        </div>`
    case 'chess':
      // on the island the table opens the game itself (task 41); this is the simple page's way in
      return `${head('', L.title)}<p class="lede">${esc(chess.blurb)}</p>
        <div class="links"><button type="button" class="chip" data-chess-play>${esc(chess.play)}</button></div>`
  }
}

/** Every corner of the grove leads back to it the same way. */
const crumbs = `<nav class="crumbs" aria-label="Breadcrumb"><a class="chip soft grove-back" href="#/creative">← back to the grove</a></nav>`
const photoCrumbs = `<nav class="crumbs" aria-label="Breadcrumb"><a class="chip soft wall-open" href="#/creative/photography/all" aria-label="${esc(creative.photography.wall.openLabel)}" data-open-wall><svg class="wall-open-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"/></svg><span>${esc(creative.photography.wall.open)}</span></a><a class="chip soft grove-back" href="#/creative">← back to the grove</a></nav>`

/** A photo's caption and its note on one line, for the lightbox. */
export const photoCaption = (p: { caption?: string; note?: string }) => [p.caption, p.note].filter(Boolean).join(' · ')

const soonNote = () => `<p class="soon-note"><span class="soon-badge">${esc(creative.games.soon)}</span></p>`

export function simpleArcade(admin = false): string {
  return admin
    ? `<p class="lede">${esc(creative.games.blurb)}</p>
      <div class="links"><button type="button" class="chip" data-arcade-play>${esc(creative.games.play)}</button></div>`
    : soonNote()
}

export function creativePanel(id: CreativeId, { simple = false, playlist }: {
  simple?: boolean
  playlist?: readonly { id: string; title: string; artist?: string; file?: string }[]
} = {}): string {
  const L = labels[id]
  switch (id) {
    case 'photography': {
      const ph = creative.photography.photos
      // each photo opens its own route on the island (#/creative/photography/<n>); on the simple page, the lightbox.
      // crossorigin as three.js asks for the same picture, so the polaroid on the tree and this one share a download
      // (the site's own files only: an uploaded photo has no CORS headers, see photoSync's sameOrigin)
      const body = ph.length
        ? `<div class="masonry">${ph.map((p, i) => `<figure style="--tilt:${((i * 37) % 7) - 3}deg;--photo-ratio:${p.w}/${p.h}"><img src="${esc(p.thumb ?? p.src)}" alt="${esc(p.alt)}" width="${p.w}" height="${p.h}" loading="lazy"${sameOrigin(p.thumb ?? p.src) ? ' crossorigin="anonymous"' : ''} data-lightbox data-photo="${i + 1}" data-full="${esc(p.src)}" data-caption="${esc(photoCaption(p))}" />${p.caption ? `<figcaption>${esc(p.caption)}${p.note ? ` <span>${esc(p.note)}</span>` : ''}</figcaption>` : ''}</figure>`).join('')}</div>`
        : `<div class="empty">${DEV ? 'Drop photos in <code>public/photos/</code> and list them in <code>creative.photography.photos</code>.' : 'The first roll is still developing. Check back soon!'}</div>`
      const links = creative.photography.links.filter((l) => l.href)
      return `${photoCrumbs}
        ${head(L.hint, L.title, 'photography')}<p class="lede">${esc(creative.photography.blurb)}</p>
        <div class="links">${links.map((l) => chip(l.label, l.href)).join('')}${chip('manage photos →', simple ? '/account/' : '#/admin', simple)}</div>${body}`
    }
    case 'games':
      // The cabinet opens the deck itself for the admin.
      return `${crumbs}${head('', L.title, 'games')}${soonNote()}`
    case 'video':
      return `${crumbs}${head(L.hint, L.title, 'video')}<p class="lede">${esc(creative.video.blurb)}</p>
        <div class="links">${chip('visit the channel', creative.video.channel, false)}</div>
        ${creative.video.videos.map((v) => `<figure class="video-item"><div class="video"><button data-yt="${esc(v.id)}" aria-label="Play ${esc(v.title)}" style="background-image:url(https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg)"></button></div>
          <figcaption><strong>${esc(v.title)}</strong>${v.date ? ` <span class="muted">${esc(new Date(`${v.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</span>` : ''}</figcaption></figure>`).join('')}`
    case 'studio': {
      const s = creative.studio
      // generated songs get a play button on the island (main.ts marks the one playing); the simple page has no score
      const songs = s.music.filter((t) => DEV || !t.placeholder)
      const recordings = playlist?.filter(track => track.file)
      const music = recordings?.length && !simple
        ? `<ul class="list songs">${recordings.map(track => `<li><button type="button" class="song" data-song="${esc(track.id)}" aria-pressed="false"><span class="song-icon" aria-hidden="true">▶</span> <strong>${esc(track.title)}</strong></button>${track.artist ? `<span class="muted"> ${esc(track.artist)}</span>` : ''}</li>`).join('')}</ul>`
        : `<p class="muted">${esc(s.musicNote)}</p><ul class="list songs">${songs.map((t) => `<li class="${t.placeholder ? 'placeholder' : ''}"><div class="row">${t.song && !simple
        ? `<button type="button" class="song" data-song="${t.song}" aria-pressed="false"><span class="song-icon" aria-hidden="true">▶</span> <strong>${esc(t.title)}</strong></button>`
        : `<strong>${esc(t.title)}</strong>`}<span class="muted">${esc(t.note ?? '')}</span></div>${t.src ? `<audio controls preload="none" src="${esc(t.src)}"></audio>` : ''}${t.spotify ? `<div class="links">${chip('on Spotify', t.spotify)}</div>` : ''}${t.placeholder ? todo('track') : ''}</li>`).join('')}</ul>
        <div class="links">${chip('my Spotify ↗', s.spotify, false)}</div>`
      // the diary's entries (content/diary/*.md, task 44), newest first; each opens on the diary's own page
      const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      const writing = `<p class="muted">${esc(s.diaryNote)}</p>${diary.length
        ? `<ul class="list">${diary.map((e) => `<li><div class="row"><strong><a href="/diary/#${esc(e.slug)}">${esc(e.title)}</a></strong><span class="muted">${esc(day(e.date))}</span></div>${e.draft ? todo('draft, not on the built site') : ''}</li>`).join('')}</ul>`
        : `<div class="empty">The first page is still blank. Check back soon!</div>`}
        <div class="links">${chip('open the diary →', '/diary/', false)}</div>`
      return `${crumbs}${head(L.hint, L.title, 'studio')}<p class="lede">${esc(s.blurb)}</p>
        <div class="tabs" role="tablist">
          <button role="tab" aria-selected="true" data-tab="music">${groveIconSvg('music', 'grove-tab-icon')}music</button>
          <button role="tab" aria-selected="false" data-tab="writing">${groveIconSvg('writing', 'grove-tab-icon')}writing</button>
        </div>
        <div data-pane="music">${music}</div><div data-pane="writing" hidden>${writing}</div>`
    }
  }
}

/** Everything on one plain page: the no-WebGL fallback, the "simple version" link, and good for crawlers. */
export function simplePage(): string {
  const sec = (h: string, body: string, id: string, icon?: GroveIconId) =>
    `<section id="s-${id}" aria-labelledby="h-${id}"><h2 id="h-${id}">${icon ? groveIconSvg(icon, 'grove-simple-icon') : ''}${h}</h2>${body}</section>`
  const strip = (html: string) => html
    .replace(/<header class="grove-title">.*?<\/header>/s, '')
    .replace(/(?:<p class="eyebrow">.*?<\/p>)?(?:<div class="panel-head-row">.*?<\/div>|<h2 id="panel-title">.*?<\/h2>)/s, '')
    .replace(/<nav class="crumbs".*?<\/nav>/s, '')
  return `<div class="simple-inner">
    <p><a class="simple-back" href="#/">← back to the island</a></p>
    <h1>${esc(site.name)}</h1>${site.tagline ? `<p class="lede">${esc(site.tagline)}</p>` : ''}
    ${sec('About', strip(section('about')), 'about')}
    ${sec('Projects', strip(section('projects')), 'projects')}
    ${sec('Photography', strip(creativePanel('photography')), 'photography', 'photography')}
    ${sec(esc(labels.games.title), `<div data-simple-arcade>${simpleArcade()}</div>`, 'games', 'games')}
    ${sec('Video', strip(creativePanel('video')), 'video', 'video')}
    ${sec(esc(labels.studio.title), strip(creativePanel('studio', { simple: true })), 'studio', 'studio')}
    ${sec(esc(labels.chess.title), strip(section('chess')), 'chess')}
    ${sec('Fishing at the pond', `<p class="lede">On the island, the pond has a little fishing game: click the water, wait for the bite, then reel it in. What you catch goes into your fish journal, kept in this browser.</p>
      <div class="links"><button type="button" class="chip" data-fish-journal aria-expanded="false" aria-controls="simple-fish">show my fish journal</button>
      <button type="button" class="chip" data-open-leaderboards aria-haspopup="dialog">${esc(currencyWords.leaderboards)}</button></div><div id="simple-fish"></div>`, 'fishing')}
    ${sec('Elsewhere', `<p class="lede">${esc(elsewhere.blurb)}</p><div class="links">${elsewhere.links.map((l) => chip(l.label, l.href)).join('')}</div>
      <details id="simple-lifting"><summary>Public lifting log</summary><div data-lifting-log></div></details>
      <p class="simple-secrets muted">${esc(discoveryLabel())}</p>`, 'elsewhere')}
    ${sec('Contact', strip(section('contact')), 'contact')}
  </div>`
}

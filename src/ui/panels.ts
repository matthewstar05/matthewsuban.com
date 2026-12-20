import {
  about, arcadeHint, chess, contact, creative, currencyWords, elsewhere, labels, panelWords, projects, resume, site, type CreativeId, type Project, type SectionId,
} from '../content'
import { copyAttr, escCopy as esc, formatCopyInline, stripCopyMarkdown } from '../shared/copyOverrides'
import { discoveryLabel } from '../shared/discoveries'
import { groveIconSvg, groveTitleHeader, type GroveIconId } from './groveIcons'
import { stickerSvg } from './stickers'
import { sameOrigin } from './photoSync'
import diary from 'virtual:diary-index'

/** HTML for every panel, built from content.ts. Placeholders get a TODO badge in dev and read "coming soon" in prod. */

const DEV = import.meta.env.DEV
const todo = (what: string) => (DEV ? `<span class="todo" title="edit src/content.ts">TODO · ${esc(what)}</span>` : '')
const ext = (href: string) => (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '')
const rich = (text: string) => formatCopyInline(text, true)

function chip(label: string, href: string, soft = true, key?: string) {
  const attrs = key ? ` ${copyAttr(key)}` : ''
  if (!href) return DEV ? `<span class="chip soft disabled"${attrs}>${esc(label)}</span>${todo('link')}` : ''
  return `<a class="chip${soft ? ' soft' : ''}" href="${esc(href)}"${ext(href)}${attrs}>${esc(label)}</a>`
}

function head(eyebrow: string, title: string, icon?: GroveIconId, keyPrefix?: string) {
  const tAttr = keyPrefix ? ` ${copyAttr(`${keyPrefix}.title`)}` : ''
  const hAttr = keyPrefix ? ` ${copyAttr(`${keyPrefix}.hint`)}` : ''
  const heading = `<h2 id="panel-title"${tAttr}>${esc(title)}</h2>`
  return `${eyebrow ? `<p class="eyebrow"${hAttr}>${esc(eyebrow)}</p>` : ''}${icon ? `<div class="panel-head-row">${groveIconSvg(icon, 'grove-head-icon')}${heading}</div>` : heading}`
}

function stickerCopy(id: CreativeId, admin = false) {
  const { title, hint: defaultHint } = labels[id]
  const hint = id === 'games' ? arcadeHint(admin) : defaultHint
  const plainTitle = stripCopyMarkdown(title)
  const plainHint = stripCopyMarkdown(hint)
  const name = `${plainTitle} (${plainHint})`
  return { title, hint, label: id === 'games' && !admin ? name : `${name}: ${stripCopyMarkdown(creative[id].blurb)}` }
}

/** Shows or hides what only the admin should see (rendered hidden, `data-admin-only`), such as "manage photos". */
export function syncAdminOnly(root: ParentNode, admin: boolean) {
  root.querySelectorAll<HTMLElement>('[data-admin-only]').forEach((el) => { el.hidden = !admin })
}

export function syncArcadeSticker(root: HTMLElement, admin: boolean) {
  const sticker = root.querySelector('[data-sticker="games"]')
  if (!sticker) return
  const { hint, label } = stickerCopy('games', admin)
  sticker.setAttribute('aria-label', label)
  sticker.querySelector('small')!.textContent = hint
}

function card(p: Project, index: number) {
  const base = `projects.${index}`
  return `<article class="card${p.placeholder ? ' placeholder' : ''}">
    ${p.image ? `<img src="${esc(p.image)}" alt="${esc(stripCopyMarkdown(p.title))} screenshot" loading="lazy" data-lightbox data-caption="${esc(stripCopyMarkdown(p.title))}" />` : ''}
    <div class="card-body">
      <div class="card-top"><h4 ${copyAttr(`${base}.title`)}>${esc(p.title)}</h4><span class="kind"><span ${copyAttr(`${base}.kind`)}>${esc(p.kind)}</span> · <span ${copyAttr(`${base}.year`)}>${esc(p.year)}</span></span></div>
      <p ${copyAttr(`${base}.blurb`)}>${rich(p.blurb)}${p.placeholder ? todo('project') : ''}</p>
      ${p.tech.length || p.play ? `<div class="game-meta">${p.tech.length ? `<div class="tags">${p.tech.map((t, ti) => `<span class="tag" ${copyAttr(`${base}.tech.${ti}`)}>${esc(t)}</span>`).join('')}</div>` : ''}${p.play ? chip(p.play.label, p.play.href, false, `${base}.play.label`) : ''}</div>` : ''}
      ${p.screenshots?.length ? `<div class="strip">${p.screenshots.map((s, i) => `<img src="${esc(s)}" alt="${esc(stripCopyMarkdown(p.title))} screenshot ${i + 1}" decoding="async" loading="lazy" draggable="false" data-lightbox data-caption="${esc(stripCopyMarkdown(p.title))}" />`).join('')}</div>` : ''}
      ${p.links?.length ? `<div class="links">${p.links.map((l, li) => chip(l.label, l.href, true, `${base}.links.${li}.label`)).join('')}</div>` : ''}
    </div>
  </article>`
}

export function section(id: SectionId): string {
  const L = labels[id]
  const keyPrefix = `labels.${id}`
  switch (id) {
    case 'about':
      return `${head(L.hint, L.title, undefined, keyPrefix)}
        <div class="headshot"><img src="${about.headshot}" alt="${esc(stripCopyMarkdown(site.name))}" /><p class="lede" ${copyAttr('about.intro')}>${rich(about.intro)}</p></div>
        ${about.paragraphs.map((p, i) => `<p ${copyAttr(`about.paragraphs.${i}`)}>${rich(p)}</p>`).join('')}
        <dl class="facts">${about.facts.map(({ label, value, degrees }, i) => `
          <dt ${copyAttr(`about.facts.${i}.label`)}>${esc(label)}</dt>
          <dd><span ${copyAttr(`about.facts.${i}.value`)}>${formatCopyInline(value)}</span>${degrees ? `<ul class="fact-degrees" role="list">${degrees.map(({ title, focus }, j) => `
            <li><strong ${copyAttr(`about.facts.${i}.degrees.${j}.title`)}>${esc(title)}</strong><br />Focus on <span ${copyAttr(`about.facts.${i}.degrees.${j}.focus`)}>${esc(focus)}</span></li>`).join('')}</ul>` : ''}</dd>`).join('')}</dl>
        <div class="links">${chip(panelWords.aboutEnterCottage, '/cottage/?from=door', false, 'panelWords.aboutEnterCottage').replace('>', ' data-enter-cottage>')}${chip(panelWords.aboutResumeLink, resume.href, false, 'panelWords.aboutResumeLink')}${contact.links.map((l, i) => chip(l.label, l.href, true, `contact.links.${i}.label`)).join('')}</div>`
    case 'projects':
      return `${head(L.hint, L.title, undefined, keyPrefix)}
        <p class="lede"><span ${copyAttr('panelWords.projectsLead')}>${formatCopyInline(panelWords.projectsLead)}</span> ${resume.href ? '' : todo('resume')}</p>
        ${resume.href ? `<div class="links">${chip(panelWords.projectsResumeLink, resume.href, false, 'panelWords.projectsResumeLink')}</div>` : ''}
        <div class="cards">${projects.map((p, i) => (DEV || !p.placeholder ? card(p, i) : '')).join('')}</div>`
    case 'contact':
      return `${head(L.hint, L.title, undefined, keyPrefix)}
        <div class="letter">
          <p ${copyAttr('contact.note')}>${rich(contact.note)}</p>
          <ul class="emails">${contact.emails.map((m, i) => `
            <li><a href="mailto:${esc(m.address)}"><span class="email-label" ${copyAttr(`contact.emails.${i}.label`)}>${esc(m.label)}</span> <span class="email-address">${esc(m.address)}</span></a>
            <button type="button" class="copy" data-copy="${esc(m.address)}" aria-label="Copy ${esc(stripCopyMarkdown(m.label))} email address">copy</button></li>`).join('')}
          </ul>
        </div>
        <p class="visually-hidden" role="status" aria-live="polite" data-copy-status></p>
        <div class="contact-actions">
          ${chip(panelWords.contactForumLink, '/forum/', false, 'panelWords.contactForumLink')}
          <div class="contact-socials">
            <h3 ${copyAttr('panelWords.contactSocialsHeading')}>${esc(panelWords.contactSocialsHeading)}</h3>
            <div class="links">
              ${contact.links.map((l, i) => chip(l.label, l.href, true, `contact.links.${i}.label`)).join('')}${contact.more.map((l, i) => chip(l.label, l.href, true, `contact.more.${i}.label`)).join('')}
            </div>
          </div>
        </div>`
    case 'creative':
      return `${groveTitleHeader(esc(L.hint), esc(L.title), copyAttr('labels.creative.hint'), copyAttr('labels.creative.title'))}
        <p class="lede" ${copyAttr('creative.intro')}>${rich(creative.intro)}</p>
        <div class="stickers grove">${(['photography', 'games', 'video', 'studio'] as CreativeId[]).map((c) => {
          const { title, hint, label } = stickerCopy(c)
          return `<a class="sticker" href="#/creative/${c}" data-sticker="${c}" aria-label="${esc(label)}">
            ${stickerSvg(c)}
            <span class="sticker-label" aria-hidden="true"><span ${copyAttr(`labels.${c}.title`)}>${esc(title)}</span><small ${copyAttr(`labels.${c}.hint`)}>${esc(hint)}</small></span>
          </a>`
        }).join('')}
        </div>`
    case 'chess':
      // on the island the table opens the game itself (task 41); this is the simple page's way in
      return `${head('', L.title, undefined, keyPrefix)}<p class="lede" ${copyAttr('chess.blurb')}>${rich(chess.blurb)}</p>
        <div class="links"><button type="button" class="chip" data-chess-play ${copyAttr('chess.play')}>${esc(chess.play)}</button></div>`
  }
}

/** Every corner of the grove leads back to it the same way. */
const crumbs = `<nav class="crumbs" aria-label="Breadcrumb"><a class="chip soft grove-back" href="#/creative">← back to the grove</a></nav>`
const photoCrumbs = () => `<nav class="crumbs" aria-label="Breadcrumb"><a class="chip soft wall-open" href="#/creative/photography/all" aria-label="${esc(stripCopyMarkdown(creative.photography.wall.openLabel))}" data-open-wall><svg class="wall-open-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"/></svg><span ${copyAttr('creative.photography.wall.open')}>${esc(creative.photography.wall.open)}</span></a><a class="chip soft grove-back" href="#/creative">← back to the grove</a></nav>`

/** A photo's caption and its note on one line, for the lightbox. */
export const photoCaption = (p: { caption?: string; note?: string }) => [p.caption, p.note].filter(Boolean).join(' · ')

const soonNote = () => `<p class="soon-note"><span class="soon-badge" ${copyAttr('creative.games.soon')}>${esc(creative.games.soon)}</span></p>`

export function simpleArcade(admin = false): string {
  return admin
    ? `<p class="lede" ${copyAttr('creative.games.blurb')}>${rich(creative.games.blurb)}</p>
      <div class="links"><button type="button" class="chip" data-arcade-play ${copyAttr('creative.games.play')}>${esc(creative.games.play)}</button></div>`
    : soonNote()
}

export function creativePanel(id: CreativeId, { simple = false, playlist }: {
  simple?: boolean
  playlist?: readonly { id: string; title: string; artist?: string; file?: string }[]
} = {}): string {
  const L = labels[id]
  const keyPrefix = `labels.${id}`
  switch (id) {
    case 'photography': {
      const ph = creative.photography.photos
      // each photo opens its own route on the island (#/creative/photography/<n>); on the simple page, the lightbox.
      // crossorigin as three.js asks for the same picture, so the polaroid on the tree and this one share a download
      // (the site's own files only: an uploaded photo has no CORS headers, see photoSync's sameOrigin)
      const body = ph.length
        ? `<div class="masonry">${ph.map((p, i) => `<figure style="--tilt:${((i * 37) % 7) - 3}deg;--photo-ratio:${p.w}/${p.h}"><img src="${esc(p.thumb ?? p.src)}" alt="${esc(p.alt)}" width="${p.w}" height="${p.h}" loading="lazy"${sameOrigin(p.thumb ?? p.src) ? ' crossorigin="anonymous"' : ''} data-lightbox data-photo="${i + 1}" data-full="${esc(p.src)}" data-caption="${esc(photoCaption(p))}" />${p.caption ? `<figcaption>${esc(p.caption)}${p.note ? ` <span>${esc(p.note)}</span>` : ''}</figcaption>` : ''}</figure>`).join('')}</div>`
        : `<div class="empty">${DEV ? 'Drop photos in <code>public/photos/</code> and list them in <code>creative.photography.photos</code>.' : 'The first roll is still developing. Check back soon!'}</div>`
      const links = creative.photography.links.map((l, i) => ({ l, i })).filter(({ l }) => l.href)
      // only the admin manages photos: hidden until syncAdminOnly hears the visitor is the admin
      const manage = chip('manage photos →', simple ? '/account/' : '#/admin', simple).replace('<a ', '<a data-admin-only hidden ')
      return `${photoCrumbs()}
        ${head(L.hint, L.title, 'photography', keyPrefix)}<p class="lede" ${copyAttr('creative.photography.blurb')}>${rich(creative.photography.blurb)}</p>
        <div class="links">${links.map(({ l, i }) => chip(l.label, l.href, true, `creative.photography.links.${i}.label`)).join('')}${manage}</div>${body}`
    }
    case 'games':
      // The cabinet opens the deck itself for the admin.
      return `${crumbs}${head('', L.title, 'games', keyPrefix)}${soonNote()}`
    case 'video':
      return `${crumbs}${head(L.hint, L.title, 'video', keyPrefix)}<p class="lede" ${copyAttr('creative.video.blurb')}>${rich(creative.video.blurb)}</p>
        <div class="links">${chip('visit the channel', creative.video.channel, false)}</div>
        ${creative.video.videos.map((v, i) => `<figure class="video-item"><div class="video"><button data-yt="${esc(v.id)}" aria-label="Play ${esc(stripCopyMarkdown(v.title))}" style="background-image:url(https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg)"></button></div>
          <figcaption><strong ${copyAttr(`creative.video.videos.${i}.title`)}>${esc(v.title)}</strong>${v.date ? ` <span class="muted">${esc(new Date(`${v.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</span>` : ''}</figcaption></figure>`).join('')}`
    case 'studio': {
      const s = creative.studio
      // generated songs get a play button on the island (main.ts marks the one playing); the simple page has no score
      const songs = s.music.map((t, i) => ({ t, i })).filter(({ t }) => DEV || !t.placeholder)
      const recordings = playlist?.filter(track => track.file)
      const music = recordings?.length && !simple
        ? `<ul class="list songs">${recordings.map(track => `<li><button type="button" class="song" data-song="${esc(track.id)}" aria-pressed="false"><span class="song-icon" aria-hidden="true">▶</span> <strong>${esc(track.title)}</strong></button>${track.artist ? `<span class="muted"> ${esc(track.artist)}</span>` : ''}</li>`).join('')}</ul>`
        : `<p class="muted" ${copyAttr('creative.studio.musicNote')}>${rich(s.musicNote)}</p><ul class="list songs">${songs.map(({ t, i }) => `<li class="${t.placeholder ? 'placeholder' : ''}"><div class="row">${t.song && !simple
        ? `<button type="button" class="song" data-song="${t.song}" aria-pressed="false"><span class="song-icon" aria-hidden="true">▶</span> <strong ${copyAttr(`creative.studio.music.${i}.title`)}>${esc(t.title)}</strong></button>`
        : `<strong ${copyAttr(`creative.studio.music.${i}.title`)}>${esc(t.title)}</strong>`}<span class="muted" ${copyAttr(`creative.studio.music.${i}.note`)}>${esc(t.note ?? '')}</span></div>${t.src ? `<audio controls preload="none" src="${esc(t.src)}"></audio>` : ''}${t.spotify ? `<div class="links">${chip('on Spotify', t.spotify)}</div>` : ''}${t.placeholder ? todo('track') : ''}</li>`).join('')}</ul>
        <div class="links">${chip('my Spotify ↗', s.spotify, false)}</div>`
      // the diary's entries (content/diary/*.md, task 44), newest first; each opens on the diary's own page
      const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      const writing = `<p class="muted" ${copyAttr('creative.studio.diaryNote')}>${rich(s.diaryNote)}</p>${diary.length
        ? `<ul class="list">${diary.map((e) => `<li><div class="row"><strong><a href="/diary/#${esc(e.slug)}">${esc(e.title)}</a></strong><span class="muted">${esc(day(e.date))}</span></div>${e.draft ? todo('draft, not on the built site') : ''}</li>`).join('')}</ul>`
        : `<div class="empty">The first page is still blank. Check back soon!</div>`}
        <div class="links">${chip('open the diary →', '/diary/', false)}</div>`
      return `${crumbs}${head(L.hint, L.title, 'studio', keyPrefix)}<p class="lede" ${copyAttr('creative.studio.blurb')}>${rich(s.blurb)}</p>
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
  const sec = (h: string, body: string, id: string, icon?: GroveIconId, titleKey?: string) =>
    `<section id="s-${id}" aria-labelledby="h-${id}"><h2 id="h-${id}"${titleKey ? ` ${copyAttr(titleKey)}` : ''}>${icon ? groveIconSvg(icon, 'grove-simple-icon') : ''}${h}</h2>${body}</section>`
  const strip = (html: string) => html
    .replace(/<header class="grove-title">.*?<\/header>/s, '')
    .replace(/(?:<p class="eyebrow"[^>]*>.*?<\/p>)?(?:<div class="panel-head-row">.*?<\/div>|<h2 id="panel-title"[^>]*>.*?<\/h2>)/s, '')
    .replace(/<nav class="crumbs".*?<\/nav>/s, '')
  const sw = panelWords.simple
  return `<div class="simple-inner">
    <p><a class="simple-back" href="#/" ${copyAttr('panelWords.simple.back')}>${esc(sw.back)}</a></p>
    <h1 ${copyAttr('site.name')}>${esc(site.name)}</h1>${site.tagline ? `<p class="lede" ${copyAttr('site.tagline')}>${esc(site.tagline)}</p>` : ''}
    ${sec(esc(sw.about), strip(section('about')), 'about', undefined, 'panelWords.simple.about')}
    ${sec(esc(sw.projects), strip(section('projects')), 'projects', undefined, 'panelWords.simple.projects')}
    ${sec(esc(sw.photography), strip(creativePanel('photography')), 'photography', 'photography', 'panelWords.simple.photography')}
    ${sec(esc(labels.games.title), `<div data-simple-arcade>${simpleArcade()}</div>`, 'games', 'games', 'labels.games.title')}
    ${sec(esc(sw.video), strip(creativePanel('video')), 'video', 'video', 'panelWords.simple.video')}
    ${sec(esc(labels.studio.title), strip(creativePanel('studio', { simple: true })), 'studio', 'studio', 'labels.studio.title')}
    ${sec(esc(labels.chess.title), strip(section('chess')), 'chess', undefined, 'labels.chess.title')}
    ${sec(esc(sw.fishingTitle), `<p class="lede" ${copyAttr('panelWords.simple.fishingLead')}>${rich(sw.fishingLead)}</p>
      <div class="links"><button type="button" class="chip" data-fish-journal aria-expanded="false" aria-controls="simple-fish">show my fish journal</button>
      <button type="button" class="chip" data-open-leaderboards aria-haspopup="dialog">${esc(currencyWords.leaderboards)}</button></div><div id="simple-fish"></div>`, 'fishing', undefined, 'panelWords.simple.fishingTitle')}
    ${sec(esc(sw.elsewhereTitle), `<p class="lede" ${copyAttr('elsewhere.blurb')}>${rich(elsewhere.blurb)}</p><div class="links">${elsewhere.links.map((l, i) => chip(l.label, l.href, true, `elsewhere.links.${i}.label`)).join('')}</div>
      <details id="simple-lifting"><summary ${copyAttr('panelWords.simple.liftingSummary')}>${esc(sw.liftingSummary)}</summary><div data-lifting-log></div></details>
      <p class="simple-secrets muted">${esc(discoveryLabel())}</p>`, 'elsewhere', undefined, 'panelWords.simple.elsewhereTitle')}
    ${sec(esc(sw.contact), strip(section('contact')), 'contact', undefined, 'panelWords.simple.contact')}
  </div>`
}

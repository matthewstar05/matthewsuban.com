import './simple.css'
import diary from 'virtual:diary-index'
import {
  about,
  chess,
  contact,
  creative,
  currencyWords,
  elsewhere,
  labels,
  leaderboardsWords,
  panelWords,
  professional,
  projects,
  resume,
  site,
  type Project,
} from '../content'
import {
  copyAttr,
  escCopy as esc,
  fetchCopyOverrides,
  formatCopyInline,
  registerIslandCopy,
  stripCopyMarkdown,
  subscribeCopy,
} from '../shared/copyOverrides'
import { discoveryLabel } from '../shared/discoveries'
import { mountCopyButtons } from '../ui/copy'
import type { SiteVariant, SubdomainConfig } from '../shared/subdomains'

const DEV = import.meta.env.DEV
const ext = (href: string) => (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '')
const rich = (text: string) => formatCopyInline(text, true)
const todo = (what: string) => (DEV ? `<span class="pro-todo">TODO · ${esc(what)}</span>` : '')
const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

function normalizeSmsHref(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '')
  return digits.length >= 7 ? `sms:${digits}` : ''
}

function exifLine(details?: { camera?: string; aperture?: string; shutter?: string; iso?: string }): string {
  if (!details) return ''
  return [details.camera, details.aperture, details.shutter, details.iso ? `ISO ${details.iso}` : '']
    .filter(Boolean)
    .join(' · ')
}

function emailRowsHtml(): string {
  return `<ul class="pro-emails">${contact.emails.map((m, i) => `
    <li>
      <a href="mailto:${esc(m.address)}">
        <span class="pro-email-label" ${copyAttr(`contact.emails.${i}.label`)}>${esc(m.label)}</span>
        <span class="pro-email-addr">${esc(m.address)}</span>
      </a>
      <button type="button" class="pro-copy-btn copy" data-copy="${esc(m.address)}" aria-label="Copy ${esc(stripCopyMarkdown(m.label))} email address">copy</button>
    </li>`).join('')}
  </ul>`
}

function arcadeHtml(admin: boolean): string {
  if (!admin) {
    return `<p class="soon-note"><span class="soon-badge" ${copyAttr('creative.games.soon')}>${esc(creative.games.soon)}</span></p>`
  }
  return `<p class="lede" ${copyAttr('creative.games.blurb')}>${rich(creative.games.blurb)}</p>
    <div class="pro-chip-row"><button type="button" class="pro-chip-btn" data-arcade-play ${copyAttr('creative.games.play')}>${esc(creative.games.play)}</button></div>`
}

function projectPlateHtml(p: Project, index: number): string {
  const base = `projects.${index}`
  const media = professional.projectMedia[p.title]
  const coverSrc = media?.image ?? p.image
  const coverAlt = media?.alt ?? `${stripCopyMarkdown(p.title)} screenshot`
  const coverW = media?.width ?? 1600
  const coverH = media?.height ?? 1000
  const shots = (p.screenshots ?? []).filter((s) => s !== coverSrc).slice(0, 3)
  const mediaHtml = coverSrc
    ? `<div class="pro-plate-media">
        <button type="button" class="pro-plate-img-btn" data-pro-lightbox data-full="${esc(coverSrc)}" data-alt="${esc(coverAlt)}" data-caption="${esc(stripCopyMarkdown(p.title))}" aria-label="Open larger image for ${esc(stripCopyMarkdown(p.title))}">
          <img src="${esc(coverSrc)}" alt="${esc(coverAlt)}" width="${coverW}" height="${coverH}" loading="lazy" decoding="async" />
        </button>
        ${shots.length > 1 ? `<div class="pro-shot-strip" role="group" aria-label="${esc(stripCopyMarkdown(p.title))} screenshots">${shots.map((s, si) => `
          <button type="button" class="pro-shot-btn" data-pro-lightbox data-full="${esc(s)}" data-alt="${esc(stripCopyMarkdown(p.title))} screenshot ${si + 1}" data-caption="${esc(stripCopyMarkdown(p.title))} · ${si + 1}" aria-label="View ${esc(stripCopyMarkdown(p.title))} screenshot ${si + 1}">
            <img src="${esc(s)}" alt="${esc(stripCopyMarkdown(p.title))} screenshot ${si + 1}" width="1600" height="938" loading="lazy" decoding="async" />
          </button>`).join('')}</div>` : ''}
      </div>`
    : ''
  const links: string[] = []
  if (p.play?.href) {
    links.push(`<a class="pro-plate-link" href="${esc(p.play.href)}"${ext(p.play.href)} ${copyAttr(`${base}.play.label`)}>${esc(p.play.label)}</a>`)
  }
  for (const [li, l] of (p.links ?? []).entries()) {
    if (!l.href) continue
    links.push(`<a class="pro-plate-link" href="${esc(l.href)}"${ext(l.href)}><span ${copyAttr(`${base}.links.${li}.label`)}>${esc(l.label)}</span><span aria-hidden="true">↗</span></a>`)
  }
  return `<article class="pro-plate card${coverSrc ? '' : ' is-no-media'}${p.placeholder ? ' placeholder' : ''}">
    ${mediaHtml}
    <div>
      <div class="pro-plate-meta">
        <span ${copyAttr(`${base}.kind`)}>${esc(p.kind)}</span>
        <span ${copyAttr(`${base}.year`)}>${esc(p.year)}</span>
      </div>
      <h3 ${copyAttr(`${base}.title`)}>${esc(p.title)}</h3>
      <p ${copyAttr(`${base}.blurb`)}>${rich(p.blurb)}${p.placeholder ? todo('project') : ''}</p>
      ${p.tech.length ? `<p class="pro-tech">${p.tech.map((t, ti) => `<span ${copyAttr(`${base}.tech.${ti}`)}>${esc(t)}</span>`).join(' · ')}</p>` : ''}
      ${links.length ? `<div class="pro-plate-links">${links.join('')}</div>` : ''}
    </div>
  </article>`
}

function renderIslandFab(variant: SiteVariant, noWebgl: boolean): string {
  if (variant !== 'simple') return ''
  const label = esc(stripCopyMarkdown(professional.islandButton.label))
  if (noWebgl) {
    return `<button type="button" class="pro-island-fab" data-webgl-info aria-haspopup="dialog">
      <img src="/island-favicon.png" alt="" width="26" height="26" />
      <span ${copyAttr('professional.islandButton.label')}>${esc(professional.islandButton.label)}</span>
    </button>`
  }
  return `<a class="pro-island-fab" href="#/" data-enter-island aria-label="${label}">
    <img src="/island-favicon.png" alt="" width="26" height="26" />
    <span ${copyAttr('professional.islandButton.label')}>${esc(professional.islandButton.label)}</span>
  </a>`
}

function renderPortfolioHtml(subdomain?: SubdomainConfig | null): string {
  const smsHref = normalizeSmsHref(professional.contactPhone)
  const firstEmail = contact.emails[0]?.address ?? ''
  const fullSiteHref = subdomain ? 'https://prodev.matthewsuban.com/' : '/?site=prodev'
  const portfolioLinks = [
    ...contact.links.map((l, i) => ({ ...l, key: `contact.links.${i}.label` })),
    ...creative.photography.links.map((l, i) => ({ ...l, key: `creative.photography.links.${i}.label` })),
    ...contact.more.map((l, i) => ({ ...l, key: `contact.more.${i}.label` })),
  ].filter((l) => l.href)
  return `<div class="pro-portfolio-shell">
    <main id="pro-main" class="pro-portfolio-card">
      <header class="pro-portfolio-head">
        <img src="${esc(about.headshot)}" alt="${esc(stripCopyMarkdown(site.name))}" width="78" height="78" decoding="async" />
        <div>
          <p class="pro-kicker" ${copyAttr('professional.portfolio.kicker')}>${esc(professional.portfolio.kicker)}</p>
          <h1 ${copyAttr('site.name')}>${esc(site.name)}</h1>
        </div>
      </header>
      <p class="pro-portfolio-pitch" ${copyAttr('professional.portfolio.pitch')}>${rich(professional.portfolio.pitch)}</p>
      <div class="pro-portfolio-actions">
        ${firstEmail ? `<a class="pro-cta" href="mailto:${esc(firstEmail)}" ${copyAttr('professional.ctaEmail')}>${esc(professional.ctaEmail)}</a>` : ''}
        ${smsHref ? `<a class="pro-cta pro-cta-secondary" href="${esc(smsHref)}" ${copyAttr('professional.smsLabel')}>${esc(professional.smsLabel)}</a>` : ''}
        ${resume.href ? `<a class="pro-cta pro-cta-secondary" href="${esc(resume.href)}"${ext(resume.href)} ${copyAttr('panelWords.aboutResumeLink')}>${esc(panelWords.aboutResumeLink)}</a>` : ''}
      </div>
      <section class="pro-portfolio-section" aria-labelledby="h-pf-email">
        <h2 id="h-pf-email" class="pro-subhead" ${copyAttr('professional.portfolio.emailHeading')}>${esc(professional.portfolio.emailHeading)}</h2>
        ${emailRowsHtml()}
        <p class="pro-sr-only" role="status" aria-live="polite" data-copy-status></p>
      </section>
      <section class="pro-portfolio-section" aria-labelledby="h-pf-links">
        <h2 id="h-pf-links" class="pro-subhead" ${copyAttr('professional.portfolio.linksHeading')}>${esc(professional.portfolio.linksHeading)}</h2>
        <ul class="pro-portfolio-links">
          ${portfolioLinks.map((l) => `<li><a href="${esc(l.href)}"${ext(l.href)}><span ${copyAttr(l.key)}>${esc(l.label)}</span><span aria-hidden="true">↗</span></a></li>`).join('')}
        </ul>
      </section>
      <footer class="pro-portfolio-foot">
        <span ${copyAttr('site.place')}>${esc(site.place)}</span>
        <a class="pro-quiet-link" href="${fullSiteHref}" ${copyAttr('professional.portfolio.fullSiteLabel')}>${esc(professional.portfolio.fullSiteLabel)}</a>
      </footer>
    </main>
  </div>`
}

function renderFullSiteHtml(variant: SiteVariant, noWebgl: boolean): string {
  const firstEmail = contact.emails[0]?.address ?? ''
  const linkedin = contact.links.find((l) => l.label === 'LinkedIn')
  const github = contact.links.find((l) => l.label === 'GitHub')
  const schoolFact = about.facts.find((f) => f.degrees?.length)
  const expItems = professional.experience.filter((e) => DEV || !e.placeholder)
  const projItems = projects.filter((p) => DEV || !p.placeholder)
  const photos = creative.photography.photos
  const smsHref = normalizeSmsHref(professional.contactPhone)
  const year = new Date().getFullYear()
  const sw = panelWords.simple

  return `<a class="pro-skip" href="#pro-main">Skip to content</a>
  <div class="pro-wrap">
    <header class="pro-masthead">
      <a class="pro-brand" href="#top" ${copyAttr('site.name')}>${esc(site.name)}</a>
      <nav class="pro-nav" aria-label="Primary">
        <a href="#about" ${copyAttr('professional.aboutTitle')}>${esc(professional.aboutTitle)}</a>
        <a href="#projects" ${copyAttr('professional.projectsTitle')}>${esc(professional.projectsTitle)}</a>
        <a href="#experience">Experience</a>
        <a href="#photography" ${copyAttr('professional.photographyTitle')}>${esc(professional.photographyTitle)}</a>
        <a href="#writing" ${copyAttr('professional.writingTitle')}>${esc(professional.writingTitle)}</a>
        <a href="#contact" ${copyAttr('professional.contactTitle')}>${esc(professional.contactTitle)}</a>
      </nav>
    </header>

    <main id="pro-main">
      <section id="top" class="pro-hero" aria-labelledby="pro-hero-title">
        <div>
          <p class="pro-kicker" ${copyAttr('professional.kicker')}>${esc(professional.kicker)}</p>
          <h1 id="pro-hero-title" ${copyAttr('site.name')}>${esc(site.name)}</h1>
          ${site.tagline ? `<p class="pro-tagline" ${copyAttr('site.tagline')}>${esc(site.tagline)}</p>` : ''}
          <p class="pro-pitch" ${copyAttr('professional.pitch')}>${rich(professional.pitch)}</p>
          <div class="pro-actions">
            ${firstEmail ? `<a class="pro-cta" href="mailto:${esc(firstEmail)}" ${copyAttr('professional.ctaEmail')}>${esc(professional.ctaEmail)}</a>` : ''}
            ${resume.href ? `<a class="pro-quiet-link" href="${esc(resume.href)}"${ext(resume.href)}><span ${copyAttr('panelWords.aboutResumeLink')}>${esc(panelWords.aboutResumeLink)}</span><span aria-hidden="true">↗</span></a>` : ''}
            ${linkedin ? `<a class="pro-quiet-link" href="${esc(linkedin.href)}"${ext(linkedin.href)}><span>LinkedIn</span><span aria-hidden="true">↗</span></a>` : ''}
            ${github ? `<a class="pro-quiet-link" href="${esc(github.href)}"${ext(github.href)}><span>GitHub</span><span aria-hidden="true">↗</span></a>` : ''}
            <a class="pro-quiet-link" href="#projects"><span ${copyAttr('professional.ctaWork')}>${esc(professional.ctaWork)}</span><span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <figure class="pro-portrait-col">
          <img class="pro-portrait" src="${esc(about.headshot)}" alt="${esc(stripCopyMarkdown(site.name))}" width="196" height="196" fetchpriority="high" decoding="async" />
          <figcaption>${esc(about.facts[0]?.value ?? site.place)}${about.facts[1]?.value ? `<br />From ${esc(about.facts[1].value)}` : ''}</figcaption>
        </figure>
        <dl class="pro-meta-strip">
          ${professional.meta.map((m, i) => `<div><dt ${copyAttr(`professional.meta.${i}.label`)}>${esc(m.label)}</dt><dd ${copyAttr(`professional.meta.${i}.value`)}>${esc(m.value)}</dd></div>`).join('')}
        </dl>
      </section>

      <section id="about" class="pro-section" aria-labelledby="h-about">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-about" ${copyAttr('professional.aboutTitle')}>${esc(professional.aboutTitle)}</h2>
            <p ${copyAttr('professional.aboutNote')}>${esc(professional.aboutNote)}</p>
          </div>
          <div class="pro-sec-body">
            <p class="pro-prose pro-prose-lead" ${copyAttr('about.intro')}>${rich(about.intro)}</p>
            ${about.paragraphs.map((p, i) => `<p class="pro-prose" ${copyAttr(`about.paragraphs.${i}`)}>${rich(p)}</p>`).join('')}
            <dl class="pro-facts">
              ${about.facts.map(({ label, value, degrees }, i) => `
                <div class="pro-fact">
                  <dt ${copyAttr(`about.facts.${i}.label`)}>${esc(label)}</dt>
                  <dd>
                    <span ${copyAttr(`about.facts.${i}.value`)}>${formatCopyInline(value)}</span>
                    ${degrees ? `<ul class="pro-fact-degrees">${degrees.map(({ title, focus }, j) => `<li><strong ${copyAttr(`about.facts.${i}.degrees.${j}.title`)}>${esc(title)}</strong> — <span ${copyAttr(`about.facts.${i}.degrees.${j}.focus`)}>${esc(focus)}</span></li>`).join('')}</ul>` : ''}
                  </dd>
                </div>`).join('')}
            </dl>
          </div>
        </div>
      </section>

      <section id="projects" class="pro-section" aria-labelledby="h-projects">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-projects" ${copyAttr('professional.projectsTitle')}>${esc(professional.projectsTitle)}</h2>
            <p ${copyAttr('professional.projectsNote')}>${esc(professional.projectsNote)}</p>
          </div>
          <div class="pro-sec-body pro-projects">
            ${projItems.map((p, i) => projectPlateHtml(p, i)).join('')}
          </div>
        </div>
      </section>

      <section id="experience" class="pro-section" aria-labelledby="h-experience">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-experience" ${copyAttr('professional.experienceTitle')}>${esc(professional.experienceTitle)}</h2>
            <p ${copyAttr('professional.experienceNote')}>${esc(professional.experienceNote)}</p>
          </div>
          <div class="pro-sec-body">
            ${expItems.length ? `<div class="pro-ledger-group">
              <p class="pro-subhead">Experience</p>
              ${expItems.map((item, i) => `
                <article class="pro-ledger-row${item.placeholder ? ' placeholder' : ''}">
                  <h3 ${copyAttr(`professional.experience.${i}.role`)}>${esc(item.role)}${item.placeholder ? todo('experience') : ''}</h3>
                  <span class="pro-ledger-org"><span ${copyAttr(`professional.experience.${i}.org`)}>${esc(item.org)}</span> · <span ${copyAttr(`professional.experience.${i}.period`)}>${esc(item.period)}</span></span>
                  <p ${copyAttr(`professional.experience.${i}.summary`)}>${rich(item.summary)}</p>
                </article>`).join('')}
            </div>` : ''}
            ${schoolFact?.degrees ? `<div class="pro-ledger-group">
              <p class="pro-subhead">Education</p>
              ${schoolFact.degrees.map((d, j) => `
                <article class="pro-ledger-row">
                  <h3 ${copyAttr(`about.facts.${about.facts.indexOf(schoolFact)}.degrees.${j}.title`)}>${esc(d.title)}</h3>
                  <span class="pro-ledger-org">${esc(schoolFact.value)}</span>
                  <p>Focus on <span ${copyAttr(`about.facts.${about.facts.indexOf(schoolFact)}.degrees.${j}.focus`)}>${esc(d.focus)}</span>.</p>
                </article>`).join('')}
            </div>` : ''}
            ${professional.coursework.length ? `<div class="pro-ledger-group">
              <p class="pro-subhead">Selected Coursework &amp; Systems</p>
              ${professional.coursework.map((c, i) => `
                <article class="pro-ledger-row">
                  <h3 ${copyAttr(`professional.coursework.${i}.role`)}>${esc(c.role)}</h3>
                  <span class="pro-ledger-org"><span ${copyAttr(`professional.coursework.${i}.org`)}>${esc(c.org)}</span> · <span ${copyAttr(`professional.coursework.${i}.period`)}>${esc(c.period)}</span></span>
                  <p ${copyAttr(`professional.coursework.${i}.summary`)}>${rich(c.summary)}</p>
                </article>`).join('')}
            </div>` : ''}
          </div>
        </div>
      </section>

      <section id="photography" class="pro-section" aria-labelledby="h-photography">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-photography" ${copyAttr('professional.photographyTitle')}>${esc(professional.photographyTitle)}</h2>
            <p ${copyAttr('professional.photographyNote')}>${esc(professional.photographyNote)}</p>
          </div>
          <div class="pro-sec-body">
            <div class="pro-photo-actions">
              ${creative.photography.links.filter((l) => l.href).map((l, i) => `<a class="pro-quiet-link" href="${esc(l.href)}"${ext(l.href)}><span ${copyAttr(`creative.photography.links.${i}.label`)}>${esc(l.label)}</span><span aria-hidden="true">↗</span></a>`).join('')}
              <a class="pro-quiet-link" href="/account/" data-admin-only hidden>manage photos →</a>
            </div>
            <div class="pro-contact-sheet">
              ${photos.map((p) => {
                const full = p.src
                const thumb = p.thumb ?? p.src
                const cap = [p.caption, p.note].filter(Boolean).join(' · ')
                const meta = exifLine(p.details)
                const imgW = p.w > p.h ? 640 : 427
                const imgH = p.w > p.h ? 427 : 640
                return `<figure class="pro-photo-card">
                  <button type="button" class="pro-photo-btn" data-pro-lightbox data-full="${esc(full)}" data-alt="${esc(p.alt)}" data-caption="${esc(cap)}" aria-label="View larger photo: ${esc(p.caption || p.alt)}">
                    <img src="${esc(thumb)}" alt="${esc(p.alt)}" width="${imgW}" height="${imgH}" loading="lazy" decoding="async" />
                  </button>
                  <figcaption>
                    <strong>${esc(p.caption ?? 'Untitled')}</strong>
                    ${meta ? `<span>${esc(meta)}</span>` : p.note ? `<span>${esc(p.note)}</span>` : ''}
                  </figcaption>
                </figure>`
              }).join('')}
            </div>
          </div>
        </div>
      </section>

      <section id="writing" class="pro-section" aria-labelledby="h-writing">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-writing" ${copyAttr('professional.writingTitle')}>${esc(professional.writingTitle)}</h2>
            <p ${copyAttr('professional.writingNote')}>${esc(professional.writingNote)}</p>
          </div>
          <div class="pro-sec-body">
            ${diary.length ? `<ul class="pro-diary-list">${diary.map((e) => `
              <li>
                <a href="/diary/#${esc(e.slug)}">${esc(e.title)}${e.draft ? todo('draft') : ''}</a>
                <time datetime="${esc(e.date)}">${esc(formatDate(e.date))}</time>
              </li>`).join('')}</ul>` : `<p class="pro-empty-note" ${copyAttr('professional.diaryEmpty')}>${esc(professional.diaryEmpty)}</p>`}
            <a class="pro-quiet-link" href="/diary/" ${copyAttr('professional.openDiary')}>${esc(professional.openDiary)}</a>
          </div>
        </div>
      </section>

      <section id="films" class="pro-section" aria-labelledby="h-films">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-films" ${copyAttr('professional.videoTitle')}>${esc(professional.videoTitle)}</h2>
            <p ${copyAttr('professional.videoNote')}>${esc(professional.videoNote)}</p>
          </div>
          <div class="pro-sec-body">
            <div class="pro-videos">
              ${creative.video.videos.map((v, i) => `
                <figure class="pro-video-item">
                  <div class="pro-video-box">
                    <button type="button" data-yt="${esc(v.id)}" aria-label="Play ${esc(stripCopyMarkdown(v.title))}" style="background-image:url(https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg)"></button>
                  </div>
                  <figcaption>
                    <strong ${copyAttr(`creative.video.videos.${i}.title`)}>${esc(v.title)}</strong>
                    ${v.date ? `<time datetime="${esc(v.date)}">${esc(formatDate(v.date))}</time>` : ''}
                  </figcaption>
                </figure>`).join('')}
            </div>
            <p style="margin:18px 0 0"><a class="pro-quiet-link" href="${esc(creative.video.channel)}"${ext(creative.video.channel)}>Visit YouTube channel ↗</a></p>
          </div>
        </div>
      </section>

      <section id="contact" class="pro-section pro-contact" aria-labelledby="h-contact">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-contact" ${copyAttr('professional.contactTitle')}>${esc(professional.contactTitle)}</h2>
            <p ${copyAttr('professional.contactNote')}>${esc(professional.contactNote)}</p>
          </div>
          <div class="pro-sec-body">
            <p class="pro-prose" ${copyAttr('contact.note')}>${rich(contact.note)}</p>
            ${emailRowsHtml()}
            <p class="pro-sr-only" role="status" aria-live="polite" data-copy-status></p>
            <div class="pro-link-row">
              ${smsHref ? `<a class="pro-cta pro-cta-secondary" href="${esc(smsHref)}" ${copyAttr('professional.smsLabel')}>${esc(professional.smsLabel)}</a>` : ''}
              ${resume.href ? `<a class="pro-cta" href="${esc(resume.href)}"${ext(resume.href)} ${copyAttr('panelWords.projectsResumeLink')}>${esc(panelWords.projectsResumeLink)}</a>` : DEV ? todo('resume PDF in public/resume.pdf') : ''}
              ${contact.links.map((l, i) => `<a class="pro-quiet-link" href="${esc(l.href)}"${ext(l.href)}><span ${copyAttr(`contact.links.${i}.label`)}>${esc(l.label)}</span><span aria-hidden="true">↗</span></a>`).join('')}
            </div>
            <div class="pro-contact-secondary">
              ${contact.more.map((l, i) => `<a class="pro-quiet-link" href="${esc(l.href)}"${ext(l.href)}><span ${copyAttr(`contact.more.${i}.label`)}>${esc(l.label)}</span><span aria-hidden="true">↗</span></a>`).join('')}
              <a class="pro-quiet-link" href="/forum/"><span ${copyAttr('panelWords.contactForumLink')}>${esc(panelWords.contactForumLink)}</span><span aria-hidden="true">→</span></a>
            </div>
          </div>
        </div>
      </section>

      ${variant === 'simple' ? `<section id="island-extras" class="pro-appendix" aria-labelledby="h-extras">
        <div class="pro-sec-grid">
          <div class="pro-sec-label">
            <h2 id="h-extras" ${copyAttr('professional.islandTitle')}>${esc(professional.islandTitle)}</h2>
            <p ${copyAttr('professional.islandNote')}>${esc(professional.islandNote)}</p>
          </div>
          <div class="pro-sec-body">
            <div class="pro-appendix-grid">
              <div class="pro-appendix-card" id="s-games">
                <h2 ${copyAttr('labels.games.title')}>${esc(labels.games.title)}</h2>
                <div data-simple-arcade>${arcadeHtml(false)}</div>
              </div>
              <div class="pro-appendix-card">
                <h3 ${copyAttr('labels.chess.title')}>${esc(labels.chess.title)}</h3>
                <p ${copyAttr('chess.blurb')}>${rich(chess.blurb)}</p>
                <div class="pro-chip-row">
                  <button type="button" class="pro-chip-btn" data-chess-play ${copyAttr('chess.play')}>${esc(chess.play)}</button>
                </div>
              </div>
              <div class="pro-appendix-card" style="grid-column: 1 / -1">
                <h3 ${copyAttr('panelWords.simple.fishingTitle')}>${esc(sw.fishingTitle)}</h3>
                <p ${copyAttr('panelWords.simple.fishingLead')}>${rich(sw.fishingLead)}</p>
                <div class="pro-chip-row">
                  <button type="button" class="pro-chip-btn" data-fish-journal aria-expanded="false" aria-controls="simple-fish">show my fish journal</button>
                  <button type="button" class="pro-chip-btn" data-open-leaderboards aria-haspopup="dialog">${esc(currencyWords.leaderboards)}</button>
                </div>
                <div id="simple-fish"></div>
              </div>
            </div>

            <details id="simple-lifting" class="pro-lifting-details">
              <summary ${copyAttr('panelWords.simple.liftingSummary')}>${esc(sw.liftingSummary)}</summary>
              <div data-lifting-log></div>
            </details>

            <div class="pro-elsewhere-row">
              <div class="pro-elsewhere-links">
                ${elsewhere.links.map((l, i) => `<a class="pro-quiet-link" href="${esc(l.href)}"${ext(l.href)} ${copyAttr(`elsewhere.links.${i}.label`)}>${esc(l.label)}</a>`).join('')}
              </div>
              <span class="simple-secrets">${esc(discoveryLabel())}</span>
            </div>
          </div>
        </div>
      </section>` : ''}
    </main>

    <footer class="pro-footer">
      <span>© ${year} ${esc(site.name)}</span>
      <span>${esc(site.place)}${variant === 'simple' && !noWebgl ? ' · <a href="#/" data-enter-island>visit the 3D island</a>' : ''}</span>
    </footer>
  </div>
  ${renderIslandFab(variant, noWebgl)}
  <dialog class="pro-lightbox" id="pro-lightbox" aria-label="Image viewer">
    <img class="pro-lightbox-img" alt="" />
    <div class="pro-lightbox-bar">
      <p class="pro-lightbox-caption"></p>
      <button type="button" class="pro-chip-btn" data-pro-lightbox-close>Close</button>
    </div>
  </dialog>
  ${variant === 'simple' && noWebgl ? `<dialog class="pro-dialog" id="pro-webgl-dialog" aria-labelledby="pro-webgl-title">
    <h2 id="pro-webgl-title" ${copyAttr('professional.islandButton.noWebglTitle')}>${esc(professional.islandButton.noWebglTitle)}</h2>
    <p ${copyAttr('professional.islandButton.noWebglBody')}>${esc(professional.islandButton.noWebglBody)}</p>
    <button type="button" class="pro-cta" data-webgl-close ${copyAttr('professional.islandButton.noWebglClose')}>${esc(professional.islandButton.noWebglClose)}</button>
  </dialog>` : ''}`
}

function updateSeoMeta(variant: SiteVariant, subdomain?: SubdomainConfig | null) {
  const title = variant === 'portfolio'
    ? professional.seo.portfolioTitle
    : variant === 'prodev'
      ? professional.seo.prodevTitle
      : professional.seo.title
  const desc = variant === 'portfolio'
    ? professional.seo.portfolioDescription
    : variant === 'prodev'
      ? professional.seo.prodevDescription
      : professional.seo.description
  const hasSiteParam = new URLSearchParams(location.search).has('site')
  const canonicalHref = subdomain
    ? subdomain.canonicalUrl
    : variant === 'portfolio'
      ? 'https://portfolio.matthewsuban.com/'
      : variant === 'prodev'
        ? 'https://prodev.matthewsuban.com/'
        : `${site.url}/`
  const robots = subdomain
    ? subdomain.robots
    : hasSiteParam
      ? 'noindex, follow'
      : 'index, follow'
  document.title = title
  const setMeta = (sel: string, attr: string, value: string) => {
    const el = document.querySelector(sel)
    if (el) el.setAttribute(attr, value)
  }
  setMeta('meta[name="description"]', 'content', desc)
  setMeta('meta[name="robots"]', 'content', robots)
  setMeta('meta[property="og:title"]', 'content', title)
  setMeta('meta[property="og:description"]', 'content', desc)
  setMeta('meta[property="og:url"]', 'content', canonicalHref)
  setMeta('meta[name="twitter:title"]', 'content', title)
  setMeta('meta[name="twitter:description"]', 'content', desc)
  setMeta('link[rel="canonical"]', 'href', canonicalHref)
}

function applyThemeFromUrl() {
  const time = new URLSearchParams(location.search).get('time')
  if (time === 'night') {
    document.documentElement.dataset.theme = 'dark'
    document.body.classList.add('night')
  } else if (time === 'day') {
    document.documentElement.dataset.theme = 'light'
    document.body.classList.remove('night')
  }
}

async function hasSavedFirebaseSession(): Promise<boolean> {
  if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === '1') return true
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return false
  try {
    const dbs = await indexedDB.databases()
    return dbs.some((d) => d.name === 'firebaseLocalStorageDb')
  } catch {
    return false
  }
}

export interface SimpleMountOptions {
  variant: SiteVariant
  subdomain?: SubdomainConfig | null
  noWebgl?: boolean
  fromIsland?: boolean
  onEnterIsland?: () => void
}

export interface SimpleController {
  refresh(): void
  setVisible(on: boolean): void
  unmount(): void
}

let chessLoading: Promise<import('../chess/game').ChessGame> | null = null
const loadChess = () => chessLoading ??= import('../chess/game')
  .then(({ ChessGame }) => new ChessGame())
  .catch((err) => { chessLoading = null; throw err })

let arcadeLoading: Promise<import('../arcade/deck').ArcadeDeck> | null = null
const loadArcade = () => arcadeLoading ??= import('../arcade/deck')
  .then(({ ArcadeDeck }) => new ArcadeDeck())

export function mountSimplePage(container: HTMLElement, opts: SimpleMountOptions): SimpleController {
  registerIslandCopy()
  void fetchCopyOverrides()
  mountCopyButtons()

  const variant = opts.variant
  const subdomain = opts.subdomain ?? null
  const noWebgl = Boolean(opts.noWebgl)
  let admin = false
  let authStarted = false
  let disposed = false
  let closeLifting: (() => void) | undefined
  let lastTrigger: HTMLElement | null = null
  const prevTitle = document.title

  const syncAdminUi = () => {
    container.querySelectorAll<HTMLElement>('[data-admin-only]').forEach((el) => { el.hidden = !admin })
    const arcadeSlot = container.querySelector<HTMLElement>('[data-simple-arcade]')
    if (arcadeSlot) arcadeSlot.innerHTML = arcadeHtml(admin)
  }

  const startAuthIfNeeded = () => {
    if (authStarted || variant !== 'simple' || disposed) return
    authStarted = true
    void Promise.all([import('../shared/save'), import('../shared/auth')])
      .then(([{ initSaveSync }, { subscribeAuth }]) => {
        if (disposed) return
        initSaveSync(subscribeAuth)
        subscribeAuth((state) => {
          if (disposed) return
          const next = state.isAdmin && !state.loading
          if (next === admin) return
          admin = next
          syncAdminUi()
        })
      }).catch(() => {})
  }

  const renderHtml = () => variant === 'portfolio' ? renderPortfolioHtml(subdomain) : renderFullSiteHtml(variant, noWebgl)

  const mountDom = () => {
    container.classList.add('pro-site')
    container.dataset.variant = variant
    container.setAttribute('aria-label', variant === 'portfolio' ? 'Contact and links' : 'Professional site')
    container.innerHTML = renderHtml()
    syncAdminUi()
    wireLifting()
    wireFish()
    wireDialogs()
  }

  const wireLifting = () => {
    const lifting = container.querySelector<HTMLDetailsElement>('#simple-lifting')
    const log = lifting?.querySelector<HTMLElement>('[data-lifting-log]')
    if (!lifting || !log || lifting.dataset.wired) return
    lifting.dataset.wired = '1'
    lifting.addEventListener('toggle', async () => {
      if (!lifting.open) {
        closeLifting?.()
        closeLifting = undefined
        log.replaceChildren()
        return
      }
      startAuthIfNeeded()
      try {
        const { mountLiftingCard } = await import('../cottage/liftingCard')
        if (lifting.open && !closeLifting && !disposed) closeLifting = mountLiftingCard(log)
      } catch {
        if (lifting.open) log.textContent = 'The lifting log could not load. Use the Hevy link above.'
      }
    })
  }

  const refreshJournal = () => {
    const fishBox = container.querySelector<HTMLElement>('#simple-fish')
    const fishBtn = container.querySelector<HTMLButtonElement>('[data-fish-journal]')
    if (!fishBox || fishBtn?.getAttribute('aria-expanded') !== 'true') return
    void import('../fishing/fish').then(({ mountFishJournal }) => {
      if (fishBtn.getAttribute('aria-expanded') === 'true' && !disposed) mountFishJournal(fishBox)
    }).catch((err) => console.error('[simple] the fish journal could not load', err))
  }

  const toggleJournal = (open: boolean) => {
    const fishBox = container.querySelector<HTMLElement>('#simple-fish')
    const fishBtn = container.querySelector<HTMLButtonElement>('[data-fish-journal]')
    if (!fishBox || !fishBtn) return
    fishBtn.setAttribute('aria-expanded', String(open))
    fishBtn.textContent = open ? 'hide my fish journal' : 'show my fish journal'
    if (open) {
      startAuthIfNeeded()
      refreshJournal()
    } else {
      fishBox.replaceChildren()
    }
  }

  const wireFish = () => {
    const fishBtn = container.querySelector<HTMLButtonElement>('[data-fish-journal]')
    const fishBox = container.querySelector<HTMLElement>('#simple-fish')
    if (fishBtn && fishBox) fishBtn.setAttribute('aria-controls', fishBox.id)
  }

  const refresh = () => {
    if (disposed || !container.innerHTML) return
    const scrollY = window.scrollY
    const oldLifting = container.querySelector<HTMLDetailsElement>('#simple-lifting')
    const oldFish = container.querySelector<HTMLElement>('#simple-fish')
    const oldFishBtn = container.querySelector<HTMLButtonElement>('[data-fish-journal]')
    const oldLbBtn = container.querySelector<HTMLButtonElement>('[data-open-leaderboards]')
    const openDialog = container.querySelector<HTMLDialogElement>('dialog[open]')
    container.innerHTML = renderHtml()
    if (oldLifting) container.querySelector('#simple-lifting')?.replaceWith(oldLifting)
    if (oldFish) container.querySelector('#simple-fish')?.replaceWith(oldFish)
    if (oldFishBtn) container.querySelector('[data-fish-journal]')?.replaceWith(oldFishBtn)
    if (oldLbBtn) container.querySelector('[data-open-leaderboards]')?.replaceWith(oldLbBtn)
    syncAdminUi()
    wireLifting()
    wireFish()
    wireDialogs()
    if (openDialog?.id === 'pro-webgl-dialog') container.querySelector<HTMLDialogElement>('#pro-webgl-dialog')?.showModal()
    window.scrollTo(0, scrollY)
  }

  const closeDialog = (id: string) => {
    const dlg = container.querySelector<HTMLDialogElement>(`#${id}`)
    if (dlg?.open) dlg.close()
  }

  const onDialogClose = () => {
    lastTrigger?.focus()
    lastTrigger = null
  }

  const wireDialogs = () => {
    for (const id of ['pro-lightbox', 'pro-webgl-dialog']) {
      const dlg = container.querySelector<HTMLDialogElement>(`#${id}`)
      if (!dlg || dlg.dataset.wired) continue
      dlg.dataset.wired = '1'
      dlg.addEventListener('close', onDialogClose)
    }
  }

  const closeLightbox = () => closeDialog('pro-lightbox')

  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement
    const enterIsland = target.closest<HTMLElement>('[data-enter-island]')
    if (enterIsland && opts.onEnterIsland) {
      e.preventDefault()
      opts.onEnterIsland()
      return
    }
    const webglBtn = target.closest<HTMLElement>('[data-webgl-info]')
    if (webglBtn) {
      lastTrigger = webglBtn
      container.querySelector<HTMLDialogElement>('#pro-webgl-dialog')?.showModal()
      return
    }
    if (target.closest('[data-webgl-close]')) {
      closeDialog('pro-webgl-dialog')
      return
    }
    const webglDlg = container.querySelector<HTMLDialogElement>('#pro-webgl-dialog')
    if (webglDlg?.open && target === webglDlg) {
      closeDialog('pro-webgl-dialog')
      return
    }
    const lbTrigger = target.closest<HTMLElement>('[data-pro-lightbox]')
    if (lbTrigger) {
      const dlg = container.querySelector<HTMLDialogElement>('#pro-lightbox')
      const img = dlg?.querySelector<HTMLImageElement>('.pro-lightbox-img')
      const cap = dlg?.querySelector<HTMLElement>('.pro-lightbox-caption')
      if (dlg && img && cap) {
        lastTrigger = lbTrigger
        img.src = lbTrigger.dataset.full ?? ''
        img.alt = lbTrigger.dataset.alt ?? ''
        cap.textContent = lbTrigger.dataset.caption ?? ''
        dlg.showModal()
      }
      return
    }
    if (target.closest('[data-pro-lightbox-close]')) {
      closeLightbox()
      return
    }
    const lbDlg = container.querySelector<HTMLDialogElement>('#pro-lightbox')
    if (lbDlg?.open && target === lbDlg) {
      closeLightbox()
      return
    }
    const yt = target.closest<HTMLButtonElement>('button[data-yt]')
    if (yt) {
      const frame = document.createElement('iframe')
      frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt.dataset.yt ?? '')}?autoplay=1&rel=0`
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
      frame.title = yt.getAttribute('aria-label') ?? 'Video'
      yt.replaceWith(frame)
      return
    }
    if (target.closest('[data-chess-play]')) {
      startAuthIfNeeded()
      void loadChess().then((c) => c.open()).catch((err) => console.error('[simple] the chess game could not load', err))
      return
    }
    const arcadeBtn = target.closest<HTMLElement>('[data-arcade-play]')
    if (arcadeBtn) {
      void import('../shared/siteAdmin').then(({ isSiteAdmin }) => isSiteAdmin()).then(async (isAdmin) => {
        if (!isAdmin) return
        const deck = await loadArcade()
        if (arcadeBtn.isConnected && !container.classList.contains('hidden')) deck.open({ adminOnly: true })
      }).catch((err) => console.error('[simple] the arcade could not load', err))
      return
    }
    if (target.closest('[data-fish-journal]')) {
      const btn = container.querySelector<HTMLButtonElement>('[data-fish-journal]')
      toggleJournal(btn?.getAttribute('aria-expanded') !== 'true')
      return
    }
    const leaderboardBtn = target.closest<HTMLButtonElement>('[data-open-leaderboards]')
    if (leaderboardBtn) {
      startAuthIfNeeded()
      void import('../shared/leaderboards').then(({ openLeaderboards }) => {
        if (!container.classList.contains('hidden')) openLeaderboards(leaderboardBtn)
      }).catch(() => {
        leaderboardBtn.textContent = leaderboardsWords.error
      })
    }
  }

  const onKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    const fishBox = container.querySelector<HTMLElement>('#simple-fish')
    const fishBtn = container.querySelector<HTMLButtonElement>('[data-fish-journal]')
    if (fishBtn?.getAttribute('aria-expanded') === 'true' && (fishBox?.contains(e.target as Node) || e.target === fishBtn)) {
      e.preventDefault()
      toggleJournal(false)
      fishBtn.focus()
    }
  }

  const onSaveChanged = () => {
    refreshJournal()
    const counts = container.querySelector('.simple-secrets')
    if (counts) counts.textContent = discoveryLabel()
  }

  const unsubCopy = subscribeCopy(refresh)
  container.addEventListener('click', onClick)
  container.addEventListener('keydown', onKeydown)
  addEventListener('island-save-changed', onSaveChanged)

  mountDom()
  applyThemeFromUrl()

  // Keep first load for guests/Lighthouse free of Firebase; load auth only when already relevant.
  if (variant === 'simple') {
    if (opts.fromIsland || import.meta.env.VITE_USE_FIREBASE_EMULATOR === '1') {
      startAuthIfNeeded()
    } else {
      void hasSavedFirebaseSession().then((has) => { if (has) startAuthIfNeeded() })
    }
  }

  const setVisible = (on: boolean) => {
    container.classList.toggle('hidden', !on)
    document.documentElement.classList.toggle('simple-active', on)
    document.body.classList.toggle('simple-active', on)
    if (on) {
      updateSeoMeta(variant, subdomain)
      const counts = container.querySelector('.simple-secrets')
      if (counts) counts.textContent = discoveryLabel()
      window.scrollTo(0, 0)
    } else {
      const lifting = container.querySelector<HTMLDetailsElement>('#simple-lifting')
      if (lifting) lifting.open = false
      document.title = prevTitle
    }
  }

  setVisible(true)

  return {
    refresh,
    setVisible,
    unmount() {
      disposed = true
      unsubCopy()
      closeLifting?.()
      container.removeEventListener('click', onClick)
      container.removeEventListener('keydown', onKeydown)
      removeEventListener('island-save-changed', onSaveChanged)
      setVisible(false)
    },
  }
}

export function mountStandaloneSimple(opts: SimpleMountOptions): SimpleController {
  const container = document.getElementById('simple')
  if (!container) throw new Error('#simple element missing')
  const ctrl = mountSimplePage(container, opts)
  const paramLocked = new URLSearchParams(location.search).has('site')
  const onHash = () => {
    if (paramLocked || opts.variant !== 'simple' || opts.noWebgl) return
    const first = location.hash.split('?')[0].replace(/^#\/?/, '').split('/').filter(Boolean)[0]
    if (first !== 'simple') opts.onEnterIsland?.()
  }
  addEventListener('hashchange', onHash)
  const origUnmount = ctrl.unmount
  return {
    refresh: ctrl.refresh,
    setVisible: ctrl.setVisible,
    unmount() {
      removeEventListener('hashchange', onHash)
      origUnmount()
    },
  }
}

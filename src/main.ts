import './styles.css'
import gsap from 'gsap'
import { Vector2, Vector3, Raycaster } from 'three'
import { Experience, type Rect } from './core/Experience'
import { G } from './core/globals'
import { Ambient } from './audio/Ambient'
import { Playlist } from './audio/Playlist'
import { MusicDock } from './ui/musicDock'
import { creativePanel, section, simpleArcade, simplePage, syncAdminOnly, syncArcadeSticker } from './ui/panels'
import { groveIconSvg, type GroveIconId } from './ui/groveIcons'
import { isSiteAdmin } from './shared/siteAdmin'
import { mountStrips } from './ui/strip'
import { mountCopyButtons } from './ui/copy'
import { arcadeHint, creative, currencyWords, extraLabels, labels, leaderboardsWords, menuWords, musicDockWords, panelWords, seenMarkerDescription, site, type CreativeId, type SectionId } from './content'
import { fetchCopyOverrides, markCopyEl, registerIslandCopy, stripCopyMarkdown, subscribeCopy } from './shared/copyOverrides'
import { gateForumLinks, warmForumAccess, watchForumAccess, wipNoteOpen } from './shared/forumAccess'
import { addScreens } from './world/Screens'
import { addPond } from './fishing/pond'
import { prefersReducedMotion, saveSettings, settings, systemReducedMotion } from './core/settings'
import { autoTier } from './core/quality'
import type { AccountSettingsSection, OverlayController } from './shared/accountSettings'
import { mountTimePicker } from './ui/timePicker'
import { IslandMap } from './ui/map'
import { discoveryLabel, markDiscovered, readDiscoveries } from './shared/discoveries'
import { mountCurrencyCounter } from './shared/currencyCounter'
import { celebrateCollectible, mountStarlightRewards } from './shared/starlights'
import { IslandStars } from './world/IslandStars'
import { SkyStarbits } from './world/SkyStarbits'
import { loadPublishedPhotos } from './ui/photoSync'
import { markSeen } from './shared/seen'
import { SeenMarkers } from './shared/SeenMarkers'
import cottageRoomUrl from './assets/cottage/room.glb?url'
import cottageNight2kUrl from './assets/cottage/light_night_2k.webp?url'
import cottageNight1kUrl from './assets/cottage/light_night_1k.webp?url'
import cottageFireUrl from './assets/cottage/light_fire.webp?url'
import cottageFire1kUrl from './assets/cottage/light_fire_1k.webp?url'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T

type Route =
  | { kind: 'overview' }
  | { kind: 'section'; id: SectionId }
  | { kind: 'creative'; id: CreativeId; photo?: number; wall?: boolean }   // photo: 0-based (1-based in URL); wall: full-screen polaroid wall
  | { kind: 'simple' }
  | { kind: 'settings' }
  | { kind: 'account' }
  | { kind: 'admin' }
  | { kind: 'words' }
  | { kind: 'map' }
  | { kind: 'fishing' }

const isOverlayRoute = (r: Route): r is { kind: AccountSettingsSection } =>
  r.kind === 'settings' || r.kind === 'account' || r.kind === 'admin' || r.kind === 'words'

const SECTIONS: SectionId[] = ['about', 'projects', 'contact', 'creative', 'chess']
const CREATIVE: CreativeId[] = ['photography', 'games', 'video', 'studio']
const GROVE_ICON_SET = new Set<string>(['creative', 'photography', 'games', 'video', 'studio', 'writing', 'guitar', 'viola', 'selene'])
const groveIconFor = (id: string): GroveIconId | null =>
  id.startsWith('photo:') ? 'photography' : GROVE_ICON_SET.has(id) ? (id as GroveIconId) : null

/** things on the island that make a sound instead of opening a panel */
const INSTRUMENTS = ['guitar', 'viola'] as const

function parse(hash: string): Route {
  const parts = hash.split('?')[0].replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts[0] === 'simple') return { kind: 'simple' }
  if (parts[0] === 'settings') return { kind: 'settings' }
  if (parts[0] === 'account') return { kind: 'account' }
  if (parts[0] === 'admin') return { kind: 'admin' }
  if (parts[0] === 'words') return { kind: 'words' }
  if (parts[0] === 'map') return { kind: 'map' }
  if (parts[0] === 'fishing') return { kind: 'fishing' }
  if (parts[0] === 'creative' && parts[1] === 'photography' && parts[2] === 'all') {
    if (parts[3]) {
      const n = Number(parts[3])
      if (Number.isInteger(n) && n >= 1) return { kind: 'creative', id: 'photography', wall: true, photo: n - 1 }
    }
    return { kind: 'creative', id: 'photography', wall: true }
  }
  if (parts[0] === 'creative' && parts[1] === 'photography' && parts[2]) {
    const n = Number(parts[2])
    if (Number.isInteger(n) && n >= 1 && n <= creative.photography.photos.length) return { kind: 'creative', id: 'photography', photo: n - 1 }
  }
  if (parts[0] === 'creative' && CREATIVE.includes(parts[1] as CreativeId)) return { kind: 'creative', id: parts[1] as CreativeId }
  if (SECTIONS.includes(parts[0] as SectionId)) return { kind: 'section', id: parts[0] as SectionId }
  return { kind: 'overview' }
}
const hrefFor = (id: string) => (CREATIVE.includes(id as CreativeId) ? `#/creative/${id}` : `#/${id}`)
const photoHref = (i: number) => `#/creative/photography/${i + 1}`
const wallHref = '#/creative/photography/all'
const wallPhotoHref = (i: number) => `#/creative/photography/all/${i + 1}`
const hashFor = (r: Route) =>
  r.kind === 'overview' ? '#/'
    : r.kind === 'creative' && r.wall ? (r.photo !== undefined ? wallPhotoHref(r.photo) : wallHref)
    : r.kind === 'creative' && r.photo !== undefined ? photoHref(r.photo)
    : 'id' in r ? hrefFor(r.id) : `#/${r.kind}`

async function boot() {
  registerIslandCopy()
  void fetchCopyOverrides()
  const params = new URLSearchParams(location.search)
  const from = params.get('from') ?? new URLSearchParams(location.hash.split('?')[1]).get('from')
  const fromCottage = from === 'cottage'
  const prior = document.referrer ? new URL(document.referrer) : null
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  const returning = !!from || navigation?.type === 'back_forward' ||
    (prior?.origin === location.origin && prior.pathname !== location.pathname)
  const loader = $('#loader')
  loader.classList.toggle('returning', returning || params.has('skip') || parse(location.hash).kind === 'simple')
  const doorFade = $('#door-fade')
  const brandName = $('.brand-name')
  const brandHint = $('.brand-hint')
  const tagline = $('.brand-tag')
  const syncStaticCopy = () => {
    brandName.textContent = stripCopyMarkdown(panelWords.brandName)
    markCopyEl(brandName, 'panelWords.brandName')
    tagline.textContent = stripCopyMarkdown(site.tagline)
    tagline.hidden = !site.tagline
    markCopyEl(tagline, 'site.tagline')
    brandHint.textContent = stripCopyMarkdown(panelWords.brandHint)
    markCopyEl(brandHint, 'panelWords.brandHint')
    const enterSpan = document.querySelector('#menu-enter-cottage span')
    if (enterSpan) {
      enterSpan.textContent = stripCopyMarkdown(menuWords.enterCottage)
      markCopyEl(enterSpan, 'menuWords.enterCottage')
    }
    const hintEl = document.querySelector('#hint')
    if (hintEl) {
      const touchHint = matchMedia('(hover: none)').matches
      hintEl.textContent = stripCopyMarkdown(touchHint ? panelWords.hintTouch : panelWords.hintDesktop)
      markCopyEl(hintEl, touchHint ? 'panelWords.hintTouch' : 'panelWords.hintDesktop')
    }
  }
  syncStaticCopy()
  const audio = new Ambient()
  const songTracks = creative.studio.music.filter((t) => t.song)
  audio.setSongs(songTracks.map((t) => t.song!))
  const playlist = new Playlist(audio, songTracks)
  const musicDock = new MusicDock(playlist, musicDockWords, true)
  musicDock.setVisible(false)
  let dockVisible = false
  /** the dock's first appearance waits a moment after the intro lands, so it doesn't compete with it */
  let dockFrom = Infinity
  document.body.classList.toggle('muted', audio.muted)
  document.body.classList.toggle('reduce-motion', prefersReducedMotion())
  document.body.classList.toggle('no-hints', !settings.hints)

  // no WebGL 2 (three.js needs it), or the island fails to start: go straight to the simple page
  const probe = document.createElement('canvas').getContext('webgl2')
  if (!probe) {
    document.documentElement.classList.remove('from-cottage')
    showSimple(true)
    return
  }
  probe.getExtension('WEBGL_lose_context')?.loseContext()   // free it: phones allow few contexts and have little memory

  // Resolve one photo catalog while the island loads so its tree slots and gallery share the same order.
  const photoCatalogReady = loadPublishedPhotos()

  const canvas = $<HTMLCanvasElement>('#scene')
  const pct = $('#loader-pct'), text = $('#loader-text')
  let progress = 0
  let vines: NonNullable<ReturnType<typeof import('./ui/entranceVines').mountEntranceVines>> | null = null
  const updateVines = () => vines?.setProgress(progress)
  const finishVines = () => {
    vines?.dispose()
    vines = null
  }
  if (!loader.classList.contains('returning')) {
    void import('./ui/entranceVines').then(({ mountEntranceVines }) => {
      if (loader.classList.contains('gone')) return
      vines = mountEntranceVines($<HTMLCanvasElement>('#entrance-vines'), prefersReducedMotion(), autoTier() === 'low')
      updateVines()
    }).catch(() => {})
  }
  let exp: Experience
  try {
    exp = new Experience(canvas)
    ;(window as any).exp = exp
    ;(window as any).audio = audio   // for QA scripts and the console, like exp
    await exp.load((p, label) => {
      progress = Math.max(progress, p)
      pct.textContent = `${Math.round(progress * 100)}%`
      if (text.textContent !== label) text.textContent = label
      updateVines()
    })
  } catch (err) {
    console.error('[island] could not start, showing the simple page instead', err)
    document.documentElement.classList.remove('from-cottage')
    finishVines()
    showSimple(true)
    return
  }
  await photoCatalogReady
  if (params.has('stats')) import('./ui/stats').then((m) => m.mountStats(exp))
  const screens = addScreens(exp.island, { calm: exp.reducedMotion || exp.q.tier === 'low' })
  exp.addPickables(screens.polaroids.meshes)
  exp.addPickables(addPond(exp.island))
  exp.add({ update: (_t, dt) => screens.polaroids.update(exp.hoverId, dt) })
  const islandStars = new IslandStars(exp, (ev) => {
    audio.starlight()
    celebrateCollectible('starlights', ev.amount, currencyWords.celebrations.islandStar, ev.screen)
  })
  const skyStarbits = new SkyStarbits(exp, (ev) => {
    audio.starbits()
    celebrateCollectible('starlights', ev.amount, currencyWords.celebrations.skyStarbits, ev.screen)
  })
  exp.add(islandStars)
  exp.add(skyStarbits)
  const atGrove = () => current.kind === 'section' && current.id === 'creative'
  const atCottage = () => current.kind === 'section' && current.id === 'about'
  const atPhotography = () => current.kind === 'creative' && current.id === 'photography'
  const atStudio = () => current.kind === 'creative' && current.id === 'studio'
  const seenMarkers = new SeenMarkers({
    camera: exp.camera,
    enabled: () => settings.hints && entered && !doorBusy && !exp.tweening && !exp.walkActive
      && menu.hidden && (current.kind === 'overview' || atGrove() || atCottage() || atPhotography() || atStudio())
      && !timePicker.isOpen && !currencyCounter.isOpen && !viewer?.isOpen && !photoWall?.isOpen
      && !accountOverlay?.isOpen && !wipNoteOpen()
      && !document.querySelector('.island-profile-panel:not([hidden]), dialog[open]'),
    low: exp.q.tier === 'low',
    reducedMotion: () => exp.reducedMotion,
    description: seenMarkerDescription,
    panelBounds: () => panel.classList.contains('open') ? panel.getBoundingClientRect() : undefined,
  })
  const mark = (id: string) => markSeen(`island:${id}`)
  const topLevel = ['windmill', 'about', 'projects', 'contact', 'creative', 'chess', 'fishing', 'map']
  const nested = ['photography', 'games', 'video', 'studio', 'guitar', 'viola', 'selene']
  const addMarker = (id: string, inPlace: () => boolean, offset: number, selector?: string) => {
    seenMarkers.add({
      id: `island:${id}`,
      control: selector ? () => document.querySelector<HTMLElement>(selector) : undefined,
      position: (out) => {
        if (!inPlace()) return null
        if (id === 'selene') return selene?.labelAt(out) ?? null
        const hotspot = exp.island.hotspots.get(id)
        if (!hotspot) return null
        out.copy(hotspot.center).applyMatrix4(exp.island.group.matrixWorld)
        out.y += offset
        return out
      },
    })
  }
  const atOverview = () => current.kind === 'overview'
  for (const id of topLevel) addMarker(id, atOverview, 0.75, `.hud-nav a[href="#/${id}"]`)
  for (const id of nested) addMarker(id, atGrove, 0.38, `#panel [data-sticker="${id}"]`)
  addMarker('door', atCottage, 0.55, '#panel [data-enter-cottage]')
  addMarker('writing', atStudio, 0.2, '#panel [data-tab="writing"]')
  for (let i = 0; i < creative.photography.photos.length; i++) addMarker(`photo:${i}`, atPhotography, 0.25)
  exp.add(seenMarkers)
  ;(window as any).collectibles = { stars: islandStars, starbits: skyStarbits }
  progress = 1
  updateVines()
  pct.textContent = ''
  text.textContent = ''
  exp.start()

  // ------------------------------------------------------------------ panel + routing
  const panel = $('#panel'), body = $('#panel-body'), back = $('#back'), hint = $('#hint')
  const currencyCounter = mountCurrencyCounter($('#island-currency'), {
    variant: 'island',
    onOpen: () => {
      if (!menu.hidden) closeMenu(false)
      if (timePicker.isOpen) timePicker.close('outside', false)
    },
  })
  const isTouchDevice = matchMedia('(hover: none)').matches
  hint.textContent = stripCopyMarkdown(isTouchDevice ? panelWords.hintTouch : panelWords.hintDesktop)
  markCopyEl(hint, isTouchDevice ? 'panelWords.hintTouch' : 'panelWords.hintDesktop')
  let entered = false
  const starlightRewards = mountStarlightRewards({
    page: 'island',
    canClaim: () => entered && !doorBusy,
  })
  let current: Route = { kind: 'overview' }
  let signInNudge: ReturnType<typeof import('./shared/signInNudge').mountSignInNudge> | undefined
  let fittedFor = ''   // layoutKey() the current close-up was framed for
  let openTimer = 0
  let selene: import('./world/Selene').Selene | null = null
  let arcadeAdmin = false
  let copyEditor: typeof import('./shared/copyEditor') | null = null
  const extraLabelMap = (): Record<string, { title: string; hint: string }> => ({ ...extraLabels, selene: creative.selene })
  const labelFor = (id: string) => {
    const raw = id === 'games' ? { title: labels.games.title, hint: arcadeHint(arcadeAdmin) }
      : labels[id as keyof typeof labels] ?? extraLabelMap()[id] ?? { title: id, hint: '' }
    return { title: stripCopyMarkdown(raw.title), hint: stripCopyMarkdown(raw.hint) }
  }

  const openPanel = (html: string, delay: number) => {
    clearTimeout(openTimer)
    openTimer = window.setTimeout(() => {
      body.innerHTML = html
      if (arcadeAdmin) syncArcadeSticker(body, arcadeAdmin)
      syncAdminOnly(body, arcadeAdmin)
      mountStrips(body)
      markSong()
      ;(panel.querySelector('.panel-scroll') as HTMLElement).scrollTop = 0
      panel.inert = wallBlockedBg
      panel.classList.add('open')
      document.body.classList.add('panel-open')
      panel.setAttribute('aria-hidden', 'false')
      panel.setAttribute('aria-labelledby', 'panel-title')
      if (!wallBlockedBg) {
        panel.focus({ preventScroll: true })
        audio.open()
      }
    }, delay)
  }
  // ------------------------------------------------------------------ fishing at the pond (#/fishing, task 42)
  let fishing: import('./fishing/Fishing').Fishing | null = null
  let fishingLoading: Promise<import('./fishing/Fishing').Fishing> | null = null
  let fishingVisit = 0
  const loadFishing = () => fishingLoading ??= import('./fishing/Fishing').then(({ Fishing }) => {
    fishing = new Fishing(exp, audio, { easy: () => settings.easyReel })
    exp.add({ update: (t, dt) => fishing!.update(t, dt) })
    return fishing
  })
  // ------------------------------------------------------------------ Selene, asleep on the swing (task 28)
  // her model comes after the island is up and the intro is over, when the page is quiet
  const loadSelene = () => import('./world/Selene').then(({ Selene }) => Selene.load(exp, audio)).then((s) => {
    selene = s
    if (s) exp.addPickables([s.proxy])
  }).catch((e) => console.warn('[island] Selene could not load', e))
  // ------------------------------------------------------------------ chess with Matthew (#/chess, task 41)
  // the game opens once the camera has sat down at the table; the island holds still behind it
  let chessTimer = 0
  let pausedForChess = false
  const openChess = (delay = exp.reducedMotion ? 0 : 1100) => {
    clearTimeout(chessTimer)
    const ready = loadChess()
    chessTimer = window.setTimeout(() => ready.then((c) => {
      if (current.kind !== 'section' || current.id !== 'chess') return
      if (!c.isOpen) {
        c.open({ onClose: () => up() })
        audio.open()
      }
      chessTimer = window.setTimeout(() => { if (c.isOpen && !exp.paused) { exp.paused = true; pausedForChess = true } }, 700)
    }).catch((e) => console.error('[island] the chess game could not load', e)), delay)
  }
  const closeChess = () => {
    clearTimeout(chessTimer)
    chessLoading?.then((c) => { if (c.isOpen) { c.close(); audio.close() } })
    if (pausedForChess) { pausedForChess = false; exp.paused = false }
  }
  // ------------------------------------------------------------------ The Arcade (#/creative/games, task 78)
  // the deck opens once the camera is at the cabinet; the island holds still behind it, as for chess. Only for the
  // admin for now: anyone else gets the cabinet's panel saying it's coming soon (and the deck never loads).
  let arcadeTimer = 0
  let arcadeVisit = 0
  let pausedForArcade = false
  /** the coming-soon panel is up instead of the deck (so the music dock may show, as for any panel) */
  let arcadeSoon = false
  const atArcade = () => current.kind === 'creative' && current.id === 'games'
  const openArcade = () => {
    clearTimeout(arcadeTimer)
    const visit = ++arcadeVisit
    arcadeSoon = false
    void isSiteAdmin().then((admin) => {
      if (visit !== arcadeVisit || !atArcade()) return
      if (!admin) {
        arcadeSoon = true
        openPanel(creativePanel('games'), exp.reducedMotion ? 0 : 700)
        return
      }
      const ready = loadArcade()
      arcadeTimer = window.setTimeout(() => ready.then((deck) => {
        if (visit !== arcadeVisit || !atArcade()) return
        deck.open({ onClose: () => up(), sfx: (k) => audio.arcade(k), adminOnly: true })
        audio.open()
        arcadeTimer = window.setTimeout(() => { if (deck.isOpen && !exp.paused) { exp.paused = true; pausedForArcade = true } }, 700)
      }).catch((e) => console.error('[island] the arcade could not load', e)), exp.reducedMotion ? 0 : 1100)
    })
  }
  const closeArcade = () => {
    clearTimeout(arcadeTimer)
    arcadeVisit++
    arcadeSoon = false
    arcadeLoading?.then((d) => { if (d.isOpen) { d.close(); audio.close() } })
    if (pausedForArcade) { pausedForArcade = false; exp.paused = false }
  }
  // ------------------------------------------------------------------ the photo viewer & wall (#/creative/photography/..., tasks 15 & 96)
  // Both load on first use; `photoFrom` is where the photo was on screen when clicked, for the flight out of it.
  let viewer: import('./ui/viewer').Viewer | null = null
  let viewerLoading: Promise<import('./ui/viewer').Viewer> | null = null
  let photoWall: import('./ui/photoWall').PhotoWall | null = null
  let photoWallLoading: Promise<import('./ui/photoWall').PhotoWall> | null = null
  let photoFrom: DOMRect | null = null
  let pausedForPhotos = false
  let photoPauseTimer = 0
  let wallBlockedBg = false
  let lastWallPhoto: number | undefined
  const loadViewer = () => viewerLoading ??= import('./ui/viewer').then(({ Viewer }) => (viewer = new Viewer(creative.photography.photos, {
    go: (i) => go(current.kind === 'creative' && current.wall ? wallPhotoHref(i) : photoHref(i)),
    close: () => up(),
    click: () => audio.click(),
  }, { reducedMotion: () => exp.reducedMotion })))
  const loadPhotoWall = () => photoWallLoading ??= import('./ui/photoWall').then(({ PhotoWall }) => (photoWall = new PhotoWall({
    openPhoto: (i, from) => { photoFrom = from; go(wallPhotoHref(i)) },
    close: () => up(),
    click: () => audio.click(),
    isBlocked: () => !!viewer?.isOpen,
    onPhotosChange: (photos) => {
      if (current.kind === 'creative' && current.wall && viewer?.isOpen) viewer.setPhotos(photos)
    },
  }, { reducedMotion: () => exp.reducedMotion })))
  const syncBackgroundInert = (blocked: boolean) => {
    if (blocked === wallBlockedBg) return
    wallBlockedBg = blocked
    if (blocked) {
      panel.inert = true
      hud.inert = true
      back.inert = true
    } else {
      if (!doorBusy) hud.inert = false
      back.inert = false
      panel.inert = !panel.classList.contains('open')
    }
  }
  const syncPhotoPause = (wantPaused: boolean) => {
    if (!wantPaused) {
      clearTimeout(photoPauseTimer)
      photoPauseTimer = 0
      if (pausedForPhotos) { pausedForPhotos = false; exp.paused = false }
      return
    }
    if (pausedForPhotos || exp.paused || photoPauseTimer) return
    // the island holds still behind the blur: smooth panning/floating, and no GPU spent on a scene you can't see
    photoPauseTimer = window.setTimeout(() => {
      photoPauseTimer = 0
      const stillOpen = (current.kind === 'creative' && (current.wall || current.photo !== undefined)) && (!!photoWall?.isOpen || !!viewer?.isOpen)
      if (stillOpen && !exp.paused) { exp.paused = true; pausedForPhotos = true }
    }, 700)
  }
  const showPhotos = (wallOn: boolean, i: number | undefined, prevPhoto?: number) => {
    const from = photoFrom
    photoFrom = null
    if (!wallOn) {
      photoWall?.setInert(false)
      photoWall?.hide()
      syncBackgroundInert(false)
      if (i === undefined) {
        viewer?.hide()
        lastWallPhoto = undefined
        syncPhotoPause(false)
        return
      }
      loadViewer().then((v) => {
        if (current.kind !== 'creative' || current.wall || current.photo !== i) return
        v.setPhotos(creative.photography.photos)
        v.show(i, from)
        syncPhotoPause(true)
      }).catch((e) => console.error('[island] the photo viewer could not load', e))
      return
    }
    const wallWasOpen = !!photoWall?.isOpen
    if (i === undefined) {
      photoWall?.setInert(false)
      viewer?.hide()
    } else {
      lastWallPhoto = i
    }
    syncBackgroundInert(true)
    loadPhotoWall().then((w) => {
      if (current.kind !== 'creative' || !current.wall) {
        w.setInert(false)
        w.hide()
        syncBackgroundInert(false)
        return
      }
      const justOpened = !w.isOpen
      const ready = w.open()
      if (justOpened) audio.open()
      syncPhotoPause(true)
      if (i === undefined) {
        w.setInert(false)
        const targetFocus = prevPhoto ?? lastWallPhoto
        lastWallPhoto = undefined
        if (wallWasOpen && targetFocus !== undefined) w.focusPhoto(targetFocus)
        return
      }
      const openInViewer = (photos: import('./content').Photo[]) => {
        if (current.kind !== 'creative' || !current.wall || current.photo !== i) return
        if (i >= photos.length) {
          go(wallHref)
          return
        }
        return loadViewer().then((v) => {
          if (current.kind !== 'creative' || !current.wall || current.photo !== i) return
          v.setPhotos(photos)
          w.setInert(true)
          v.show(i, from)
          syncPhotoPause(true)
        })
      }
      if (i < w.count) void openInViewer(w.currentPhotos)
      else void ready.then(openInViewer)
    }).catch((e) => console.error('[island] the photo wall could not load', e))
  }
  /** A polaroid's rectangle on screen, from its parts' bounds. */
  const polaroidRect = (i: number) => {
    const h = exp.island.hotspots.get(`photo:${i}`)
    if (!h) return null
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    const v = new Vector3()
    for (const m of h.meshes) {
      m.geometry.computeBoundingBox()
      const b = m.geometry.boundingBox!
      for (let k = 0; k < 8; k++) {
        v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z)
        m.localToWorld(v).project(exp.camera)
        const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
      }
    }
    return new DOMRect(x0, y0, x1 - x0, y1 - y0)
  }
  const closePanel = (quiet = false) => {
    clearTimeout(openTimer)
    if (panel.classList.contains('open') && !quiet) audio.close()
    if (panel.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    panel.classList.remove('open')
    document.body.classList.remove('panel-open')
    panel.setAttribute('aria-hidden', 'true')
    panel.inert = true
  }

  // the island map: it unrolls beside the signpost; choosing a place rolls it up, then goes there
  let mapReturn = '#/'   // where closing the map goes back to: wherever it was opened from
  const islandMap = new IslandMap({
    choose: (href) => { audio.click(); if (href.startsWith('#')) go(href); else location.assign(href) },
    close: () => up(),
    hover: () => audio.hover(),
  })

  let accountOverlay: OverlayController | null = null
  let overlayLoading: Promise<typeof import('./shared/accountSettings')> | null = null
  let overlayReturn = '#/'
  let overlayTrigger: HTMLElement | null = null
  let overlayFocus: 'avatar' | undefined
  let overlayRequestId = 0
  let closingOverlayByRoute = false
  let pendingShack = false
  let lastNonOverlay: Route = { kind: 'overview' }
  const loadAccountOverlay = () => overlayLoading ??= import('./shared/accountSettings')
  const openOverlay = (section: AccountSettingsSection, trigger?: HTMLElement | null, focus?: 'avatar') => {
    const req = ++overlayRequestId
    const chosenTrigger = trigger ?? overlayTrigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    const chosenFocus = focus ?? overlayFocus
    overlayTrigger = null
    overlayFocus = undefined
    if (accountOverlay?.isOpen) {
      accountOverlay.syncSettings()
      accountOverlay.setSection(section, chosenFocus)
      return
    }
    void loadAccountOverlay().then(({ openAccountSettingsOverlay }) => {
      if (req !== overlayRequestId || !isOverlayRoute(current)) return
      accountOverlay = openAccountSettingsOverlay({
        surface: 'island',
        section,
        focus: chosenFocus,
        trigger: chosenTrigger,
        calm: exp.reducedMotion,
        low: exp.q.tier === 'low',
        settings: {
          getMuted: () => audio.muted,
          setMuted: (muted) => { if (muted !== audio.muted) audio.toggle(); syncSound() },
          onChange: (key) => {
            if (key === 'volume' || key === 'music' || key === 'ambience' || key === 'effects') {
              playlist.setVolumes()
              musicDock.refresh()
            } else if (key === 'effectsPreview') {
              audio.click()
            } else if (key === 'motion') {
              applyMotion()
            } else if (key === 'time') {
              applyTime()
            } else if (key === 'hints') {
              document.body.classList.toggle('no-hints', !settings.hints)
            } else if (key === 'reset') {
              playlist.setVolumes()
              musicDock.refresh()
              applyMotion()
              applyTime()
              document.body.classList.toggle('no-hints', !settings.hints)
            }
          },
          bootQuality,
          autoTier: autoTier(),
          systemReduce: systemReducedMotion(),
          urlQuality: params.get('q'),
        },
        onOpenCottageThing: undefined,
        onOpenCopyEdit: () => {
          closingOverlayByRoute = true
          accountOverlay?.close(false)
          closingOverlayByRoute = false
          const target = overlayReturn
          current = parse(target)
          history.replaceState(null, '', target)
          void setCopyEditMode(true)
        },
        onSectionChange: (sec) => {
          current = { kind: sec }
          history.replaceState(null, '', `#/${sec}`)
        },
        onClose: () => {
          accountOverlay = null
          if (closingOverlayByRoute) return
          const target = overlayReturn
          current = parse(target)
          history.replaceState(null, '', target)
        },
      })
    }).catch((err) => console.error('[island] settings/account overlay could not load', err))
  }

  /** `arriving`: called as the intro ends, with the camera already at the overview. */
  function apply(r: Route, arriving = false) {
    if (doorBusy) return
    const prev = current
    const wasOverlay = isOverlayRoute(prev)
    const nextOverlay = isOverlayRoute(r)
    if (nextOverlay) {
      if (!wasOverlay) {
        overlayReturn = hashFor(prev)
        lastNonOverlay = prev
      }
      current = r
      if (!entered) return
      openOverlay(r.kind)
      return
    }
    if (r.kind === 'section') mark(r.id)
    else if (r.kind === 'creative') {
      mark(r.id)
      if (r.photo !== undefined) mark(`photo:${r.photo}`)
    }
    else if (r.kind === 'map' || r.kind === 'fishing') mark(r.kind)
    overlayRequestId++
    current = r
    if (wasOverlay && accountOverlay?.isOpen) {
      closingOverlayByRoute = true
      accountOverlay.close(true)
      closingOverlayByRoute = false
      // Returning to the exact underlying view keeps its camera and panel intact.
      if (hashFor(r) === hashFor(lastNonOverlay)) return
    }
    if (accountOverlay?.isOpen) {
      closingOverlayByRoute = true
      accountOverlay.close(false)
      closingOverlayByRoute = false
    }
    if (walk?.active) stopWalk(false)
    if (prev.kind === 'map' && r.kind !== 'map' && islandMap.isOpen) { islandMap.close(); audio.close() }
    if (prev.kind === 'section' && prev.id === 'chess' && !(r.kind === 'section' && r.id === 'chess')) closeChess()
    if (prev.kind === 'creative' && prev.id === 'games' && !(r.kind === 'creative' && r.id === 'games')) closeArcade()
    if (prev.kind === 'fishing' && r.kind !== 'fishing') {
      fishingVisit++
      pendingShack = false
      fishing?.leave()
    }
    document.body.classList.toggle('at-overview', r.kind === 'overview')
    $('#menu-enter-cottage').hidden = r.kind === 'simple'
    if (r.kind === 'simple') {
      seenMarkers.update(0, 0)
      signInNudge?.update()
      finishVines(); showSimple(true); exp.paused = true; return
    }
    if (prev.kind === 'simple') {
      showSimple(false); exp.paused = false
      if (!entered) { startIsland(false); return }
    }
    if (!entered) return
    const navId = r.kind === 'section' ? r.id : r.kind === 'creative' ? 'creative' : r.kind === 'map' ? 'map' : null
    document.querySelectorAll('.hud-nav a, #menu a').forEach((a) => {
      a.toggleAttribute('aria-current', !!navId && a.getAttribute('href') === `#/${navId}`)
    })
    const wallOn = r.kind === 'creative' && !!r.wall
    const prevPhoto = prev.kind === 'creative' ? prev.photo : undefined
    const wasWall = prev.kind === 'creative' && !!prev.wall
    showPhotos(wallOn, r.kind === 'creative' ? r.photo : undefined, wasWall && prevPhoto !== undefined ? prevPhoto : undefined)
    // opening or closing a photo or the wall keeps the camera where it is at the photography view
    if (r.kind === 'creative' && prev.kind === 'creative' && r.id === 'photography' && prev.id === 'photography' &&
        (r.photo !== prev.photo || !!r.wall !== !!prev.wall) && panel.classList.contains('open')) {
      if (wasWall && !wallOn) audio.close()
      return
    }
    if (r.kind === 'overview') {
      closePanel()
      back.classList.add('hidden')
      // (flying from the overview to itself would only lock the controls for two seconds)
      if (!arriving) exp.flyTo(null)
      return
    }
    hint.classList.add('hidden')
    back.classList.remove('hidden')
    if (r.kind === 'map') {
      if (prev.kind === 'map' && islandMap.isOpen) return
      if (prev.kind !== 'map') mapReturn = hashFor(prev)
      closePanel()
      // lay the map out first, so the camera can frame the signpost in the space it leaves
      islandMap.prepare()
      exp.flyTo('map', undefined, islandMap.frame())
      fittedFor = layoutKey()
      islandMap.open()
      audio.open()
      return
    }
    if (r.kind === 'fishing') {
      // stand on the dock; no panel, the whole screen is the pond (task 42)
      const wantShack = new URLSearchParams(location.hash.split('?')[1] ?? '').has('shack')
      if (prev.kind === 'fishing') {
        if (wantShack) {
          void loadFishing().then((game) => {
            if (current.kind === 'fishing') game?.openShack('inventory')
          })
          history.replaceState(null, '', '#/fishing')
        }
        return
      }
      pendingShack = wantShack
      closePanel()
      const visit = ++fishingVisit
      const ready = loadFishing().catch((e) => {
        fishingLoading = null
        console.error('[island] fishing could not load', e)
        return null
      })
      exp.flyTo('fishing', () => {
        void ready.then((game) => {
          if (current.kind === 'fishing' && fishingVisit === visit) {
            game?.enter()
            if (pendingShack) {
              pendingShack = false
              game?.openShack('inventory')
              history.replaceState(null, '', '#/fishing')
            }
          }
        })
      }, { x: 0, y: 0, w: innerWidth, h: innerHeight })
      fittedFor = layoutKey()
      return
    }
    if (r.kind === 'section' && r.id === 'chess') {
      // sit down at the table, and the game opens over it (task 41)
      closePanel()
      exp.flyTo('chess', undefined, freeFrame())
      fittedFor = layoutKey()
      openChess(prev.kind === 'section' && prev.id === 'chess' ? 0 : undefined)
      return
    }
    if (r.kind === 'creative' && r.id === 'games') {
      // step up to the cabinet, and the deck opens over it (task 78)
      closePanel()
      exp.flyTo('games', undefined, freeFrame())
      fittedFor = layoutKey()
      if (!(prev.kind === 'creative' && prev.id === 'games')) openArcade()
      return
    }
    const same = prev.kind === r.kind && (prev as any).id === r.id
    exp.flyTo(r.id, undefined, freeFrame())
    fittedFor = layoutKey()
    const html = r.kind === 'section' ? section(r.id) : creativePanel(r.id, { playlist: playlist.tracks })
    if (same && panel.classList.contains('open')) return
    // let the camera get most of the way there before the panel slides in
    const wasOpen = panel.classList.contains('open')
    const panelDelay = wallOn ? 0 : wasOpen ? 650 : (exp.reducedMotion ? 0 : 900)
    if (wasOpen) { closePanel(); openPanel(html, panelDelay) } else openPanel(html, panelDelay)
    if (wallOn) {
      // Keep the photography panel inert while the wall sits over it so Tab stays in the wall.
      panel.inert = true
    }
  }

  const go = (hash: string) => { if (location.hash !== hash) location.hash = hash; else apply(parse(hash)) }
  const up = () => {
    if (current.kind === 'map') go(mapReturn)
    else if (current.kind === 'creative' && current.wall && current.photo !== undefined) go(wallHref)
    else if (current.kind === 'creative' && current.wall) go('#/creative/photography')
    else if (current.kind === 'creative' && current.photo !== undefined) go('#/creative/photography')
    else if (current.kind === 'creative') go('#/creative')
    else if (current.kind !== 'overview') go('#/')
  }
  addEventListener('hashchange', () => apply(parse(location.hash)))
  // turning a phone changes what the panel covers: re-fit the close-up. Only on a real layout change (rotation,
  // desktop <-> phone size), not when a browser toolbar nudges the height, which would undo the visitor's orbiting.
  let refit = 0
  addEventListener('resize', () => {
    clearTimeout(refit)
    refit = window.setTimeout(() => {
      if (!entered || doorBusy || layoutKey() === fittedFor) return
      if (current.kind === 'map') { fittedFor = layoutKey(); exp.flyTo('map', undefined, islandMap.frame()); return }
      if (!('id' in current)) return
      fittedFor = layoutKey()
      exp.flyTo(current.id, undefined, freeFrame())
    }, 250)
  })
  back.addEventListener('click', up)
  panel.querySelector('.panel-close')!.addEventListener('click', up)
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.key !== 'Escape' || doorBusy) return
    if (accountOverlay?.isOpen) return
    if (document.querySelector('[data-copy-editor-open]')) return
    if (!$('#lightbox').classList.contains('hidden')) return closeLightbox()
    if (!menu.hidden) return closeMenu()
    if (currencyCounter.isOpen) return currencyCounter.close()
    if (timePicker.isOpen) return timePicker.close('escape')
    if (current.kind === 'fishing' && fishing?.escape()) return
    up()
  })

  // ------------------------------------------------------------------ hover label + clicks on the island
  const label = $('#label'), lIcon = label.querySelector<HTMLElement>('.label-icon')!, lTitle = label.querySelector('.label-title')!, lHint = label.querySelector('.label-hint')!
  let lastHover: string | null = null
  let hoverCollectible: { kind: 'star'; slot: string; worldPos: Vector3 } | { kind: 'starbits'; worldPos: Vector3 } | null = null
  const starRay = new Raycaster()
  const pickCollectible = (ndc: Vector2, maxDist: number) => {
    if (!entered || doorBusy || exp.tweening || exp.walkActive) return null
    if (current.kind === 'simple' || current.kind === 'fishing' || current.kind === 'map') return null
    starRay.setFromCamera(ndc, exp.camera)
    const starHit = islandStars.pick(starRay, maxDist)
    const bitsHit = skyStarbits.pick(starRay, starHit ? starHit.dist : maxDist)
    if (bitsHit) return { kind: 'starbits' as const, worldPos: bitsHit.worldPos }
    if (starHit) return { kind: 'star' as const, slot: starHit.slot, worldPos: starHit.worldPos }
    return null
  }
  // Canvas objects also need native controls for keyboard and screen-reader visitors.
  const collectibleControls = document.createElement('div')
  collectibleControls.setAttribute('role', 'group')
  collectibleControls.setAttribute('aria-label', currencyWords.collectibleLabels.group)
  document.body.append(collectibleControls)
  const controls = new Map<string, HTMLButtonElement>()
  const collectiblesAvailable = () => entered && !doorBusy && !exp.tweening && !exp.walkActive
      && current.kind !== 'simple' && current.kind !== 'fishing' && current.kind !== 'map'
      && menu.hidden && !panel.classList.contains('open') && !currencyCounter.isOpen && !timePicker.isOpen
      && !viewer?.isOpen && !photoWall?.isOpen && !islandMap.isOpen && !accountOverlay?.isOpen
  const syncCollectibleControls = () => {
    const available = collectiblesAvailable()
    const items = available ? islandStars.snapshot().map((star, index) => ({
      collected: star.collected,
      key: star.key, label: currencyWords.collectibleLabels.numberedStar(index + 1),
      collect: () => islandStars.collect(star.slot),
    })).filter((star) => !star.collected) : []
    if (available && skyStarbits.isVisible()) items.push({
      collected: false, key: skyStarbits.snapshot().key, label: currencyWords.collectibleLabels.starbits.title, collect: () => skyStarbits.collect(),
    })
    const keys = new Set(items.map((item) => item.key))
    for (const [key, button] of controls) {
      if (!keys.has(key)) { button.remove(); controls.delete(key) }
    }
    for (const item of items) {
      if (controls.has(item.key)) continue
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = item.label
      button.className = 'collectible-action'
      button.addEventListener('click', () => {
        const hadFocus = document.activeElement === button
        if (collectiblesAvailable()) item.collect()
        syncCollectibleControls()
        if (hadFocus) (controls.values().next().value ?? menuBtn).focus()
      })
      controls.set(item.key, button)
      collectibleControls.append(button)
    }
  }
  let controlsCheckedAt = 0
  // a tap has no hover, so a tapped instrument shows its label for a moment instead
  let flash: { id: string; until: number } | null = null
  const tmp = new Vector3()
  exp.add({
    update: (_t, dt) => {
      skyStarbits.setActive(entered && !doorBusy && !exp.tweening && !exp.walkActive && current.kind === 'overview')
      if (performance.now() - controlsCheckedAt > 250) {
        controlsCheckedAt = performance.now()
        syncCollectibleControls()
      }
      if (walk?.active && !doorBusy && walk.state().phase === 'walk') {
        islandStars.checkTouch(walk.avatar.position)
      }
      // the music box turns while the soundscape plays
      // (and spins up for a moment when the song changes)
      const spin = playlist.playing ? (performance.now() < songSpinUntil ? 3 : 1) : 0
      const dockRoute = current.kind === 'overview'
        || (current.kind === 'section' && current.id !== 'chess')
        || (current.kind === 'creative' && current.photo === undefined && !current.wall && (current.id !== 'games' || arcadeSoon))
        || current.kind === 'settings'
      const compactSheet = panel.classList.contains('open') && (innerWidth <= 760 || innerHeight <= 500)
      const overlayOpen = !!viewer?.isOpen || !!photoWall?.isOpen || islandMap.isOpen || pausedForChess || pausedForArcade || !!accountOverlay?.isOpen || !$('#lightbox').classList.contains('hidden')
      const showDock = entered && performance.now() >= dockFrom && dockRoute && !compactSheet && !overlayOpen
        && !doorBusy && !exp.walkActive && menu.hidden === true
      if (showDock !== dockVisible) { dockVisible = showDock; musicDock.setVisible(showDock) }
      if (dockVisible) {
        musicDock.meter(playlist.level)
        if (!document.hidden) musicDock.updateProgress()
      }
      exp.island.musicRate += (spin - exp.island.musicRate) * Math.min(1, dt * 1.5)
      if (flash && performance.now() > flash.until) flash = null
      const id = entered && !(current.kind === 'fishing' && fishing?.busy) ? exp.hoverId ?? flash?.id ?? null : null
      const outsideAbout = entered && current.kind === 'section' && current.id === 'about'
        && !exp.tweening && !exp.walkActive && !doorBusy && menu.hidden === true
      const invite = exp.island.inviteDoor(outsideAbout, id === 'door', exp.reducedMotion, exp.q.tier !== 'low', doorBusy)
      const doorChip = panel.querySelector<HTMLElement>('[data-enter-cottage]')
      if (doorChip && (outsideAbout || doorChip.style.getPropertyValue('--door-invite'))) {
        doorChip.style.setProperty('--door-invite', String(invite))
      }
      const labelId = id && !(id === 'fishing' && current.kind === 'fishing') ? id : null
      if (!labelId && entered && !doorBusy && !exp.tweening && !exp.walkActive && exp.ndc) {
        const gHit = exp.pick(exp.ndc)
        hoverCollectible = gHit.id ? null : pickCollectible(exp.ndc, gHit.sky ? Infinity : gHit.dist)
      } else {
        hoverCollectible = null
      }
      islandStars.setHover(hoverCollectible?.kind === 'star' ? hoverCollectible.slot : null)
      skyStarbits.setHover(hoverCollectible?.kind === 'starbits')
      const activeHoverKey = labelId
        ?? (hoverCollectible?.kind === 'star' ? `collectible:star:${hoverCollectible.slot}`
          : hoverCollectible?.kind === 'starbits' ? 'collectible:starbits' : null)
      document.body.classList.toggle('pointer', !!id || !!hoverCollectible)
      if (activeHoverKey !== lastHover) {
        lastHover = activeHoverKey
        if (labelId) {
          if (labelId === 'door') prefetchCottage()
          const photo = labelId.startsWith('photo:') ? creative.photography.photos[Number(labelId.slice(6))] : undefined
          const atBox = labelId === 'studio' && current.kind === 'creative' && current.id === 'studio'
          const L = photo ? { title: stripCopyMarkdown(photo.caption ?? 'a photo'), hint: stripCopyMarkdown(panelWords.photoHoverHint) }
            : atBox ? { title: stripCopyMarkdown(panelWords.musicBoxHoverTitle), hint: stripCopyMarkdown(panelWords.musicBoxHoverHint) }
            : labelFor(labelId)
          lTitle.textContent = L.title
          lHint.textContent = L.hint
          const iconId = groveIconFor(labelId)
          if (iconId) { lIcon.innerHTML = groveIconSvg(iconId, 'label-grove-svg'); lIcon.hidden = false }
          else { lIcon.innerHTML = ''; lIcon.hidden = true }
          label.classList.toggle('has-icon', !!iconId)
          audio.hover()
        } else if (hoverCollectible) {
          const L = hoverCollectible.kind === 'starbits'
            ? currencyWords.collectibleLabels.starbits
            : currencyWords.collectibleLabels.star
          lTitle.textContent = L.title
          lHint.textContent = L.hint
          lIcon.innerHTML = ''
          lIcon.hidden = true
          label.classList.remove('has-icon')
          audio.hover()
        } else {
          lTitle.textContent = ''
          lHint.textContent = ''
          lIcon.innerHTML = ''
          lIcon.hidden = true
          label.classList.remove('has-icon')
        }
        label.classList.toggle('show', !!activeHoverKey)
      }
      if (labelId) {
        const h = exp.island.hotspots.get(labelId)!
        const atBox = labelId === 'studio' && current.kind === 'creative' && current.id === 'studio'
        tmp.copy(atBox && h.innerCenter ? h.innerCenter : h.center).applyMatrix4(exp.island.group.matrixWorld)
        // label sits above the object's top rather than its middle (a polaroid is half a metre tall, the journal lies flat)
        tmp.y += labelId.startsWith('photo:') ? 0.32 : labelId === 'writing' ? 0.18 : labelId === 'door' ? 0.95 : atBox ? 0.35 : 0.6
        if (labelId === 'selene' && selene) selene.labelAt(tmp)
        tmp.project(exp.camera)
        label.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`
        label.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight}px`
      } else if (hoverCollectible) {
        tmp.copy(hoverCollectible.worldPos)
        tmp.y += hoverCollectible.kind === 'starbits' ? 1.55 : 0.58
        tmp.project(exp.camera)
        label.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`
        label.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight}px`
      }
      audio.update(exp.dayNight.night, G.uGust.value)
      audio.sails(Math.min(1, Math.max(0, (exp.island.whirl - 0.3) / 7)), exp.island.rotorSpeed)
    },
  })

  // ------------------------------------------------------------------ the music box's songs (task 24)
  // Disabled for now — flip to true (or replace) when re-enabling track announcements.
  const SHOW_SONG_TOAST = false
  let songSpinUntil = 0
  const toast = SHOW_SONG_TOAST ? document.createElement('div') : null
  if (toast) {
    toast.className = 'toast'
    toast.setAttribute('role', 'status')
    toast.setAttribute('aria-live', 'polite')
    document.body.append(toast)
  }
  let toastTimer = 0
  const markSong = () => {
    document.querySelectorAll<HTMLButtonElement>('button[data-song]').forEach((b) => {
      const on = b.dataset.song === playlist.current?.id && playlist.playing
      b.setAttribute('aria-pressed', String(on))
      b.querySelector('.song-icon')!.textContent = on ? '♪' : '▶'
    })
  }
  let lastSong = ''
  playlist.addEventListener('change', () => {
    markSong()
    syncSound()
    const t = playlist.current
    if (!t || !playlist.playing || lastSong === t.id) return
    lastSong = t.id
    songSpinUntil = performance.now() + 1400
    if (!toast) return
    const spotify = songTracks.find(track => track.song === t.id)?.spotify
    toast.innerHTML = `<span>♪ now playing: <strong></strong></span>${audio.muted ? '<span class="muted"> · sound is off</span>' : ''}${spotify ? ' <a target="_blank" rel="noopener">listen on Spotify</a>' : ''}`
    toast.querySelector('strong')!.textContent = t.title
    const a = toast.querySelector('a')
    if (a && spotify) a.href = spotify
    toast.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3200)
  })

  const tapSlop = 7
  let down: { id: number; x: number; y: number; t: number } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    down = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null
  })
  canvas.addEventListener('pointermove', (e) => {
    if (down?.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) > tapSlop) down = null
  })
  canvas.addEventListener('pointercancel', (e) => { if (down?.id === e.pointerId) down = null })
  canvas.addEventListener('pointerup', (e) => {
    if (down?.id !== e.pointerId) return
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
    // Stationary clicks delayed by a slow compositor frame or deliberate press still count; drags clear `down` above.
    const quick = performance.now() - down.t < 1500
    down = null
    if (!entered || doorBusy || moved > tapSlop || !quick || exp.walkActive) return
    if (current.kind === 'fishing' && fishing?.busy) return
    const finger = e.pointerType === 'touch'
    const hit = pickAt(e.clientX, e.clientY, finger)
    // The door is already visible near the end of a camera flight and can take over from it.
    if (exp.tweening && hit.id !== 'door') return
    if (hit.id) { activateHotspot(hit.id, finger, hit.point); return }
    // Collectibles never steal clicks from hotspots and never fire during intro/flights.
    const cHit = pickCollectible(new Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), hit.sky ? Infinity : hit.dist)
    if (cHit?.kind === 'starbits' && skyStarbits.collect()) return
    if (cHit?.kind === 'star' && islandStars.collect(cHit.slot)) return
    // a tap or click on grass tufts it (task 74). Paths and bare earth have no clumps, the plaza is the map, and a
    // click on a rock, lantern or tree (which only the ground behind it catches) is stopped by the prop's collider
    if (hit.turf && hit.ground && !exp.island.occluded(exp.island.group.worldToLocal(exp.camera.position.clone()), hit.ground) &&
      exp.grass.tap(hit.ground, exp.reducedMotion)) audio.rustle()
    if (hit.sky && current.kind !== 'overview') up()
  })

  function activateHotspot(id: string, isTouch = false, hitPoint: Vector3 | null = null) {
    if (id === 'windmill') {
      // with reduced motion, just the sound
      if (!exp.reducedMotion) exp.island.spinUp()
      audio.whirl()
      mark(id)
      return
    }
    if ((INSTRUMENTS as readonly string[]).includes(id)) {
      audio.instrument(id as (typeof INSTRUMENTS)[number])
      mark(id)
      if (isTouch) flash = { id, until: performance.now() + 2200 }
      return
    }
    if (id.startsWith('photo:')) {
      audio.click()
      const n = Number(id.slice(6))
      mark(id)
      photoFrom = polaroidRect(n)
      go(photoHref(n))
      return
    }
    if (id === 'selene') {
      if (selene?.poke()) { markDiscovered('selene'); mark(id) }
      if (isTouch) flash = { id: 'selene', until: performance.now() + 2200 }
      return
    }
    if (id === 'fishing' && current.kind === 'fishing') {
      if (fishing && hitPoint) fishing.cast(exp.island.group.worldToLocal(hitPoint.clone()))
      return
    }
    if (id === 'writing') {
      mark(id)
      audio.click()
      location.assign('/diary/')
      return
    }
    if (id === 'chess' && current.kind === 'section' && current.id === 'chess') {
      audio.click()
      openChess(0)
      return
    }
    if (id === 'door') { enterCottage(); return }
    if (id === 'studio' && current.kind === 'creative' && current.id === 'studio') {
      audio.click()
      playlist.next()
      return
    }
    audio.click()
    // charms only open their own panel once you are at the tree; from afar the tree comes first
    go(hrefFor(id))
  }

  // A fingertip covers ~10 mm and small things (the mailbox, charms) are ~35 px wide on a phone: when a tap
  // misses, look for a hotspot within ~22 px before treating it as a tap on nothing.
  function pickAt(x: number, y: number, finger: boolean) {
    const at = (px: number, py: number) => exp.pick(new Vector2((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1))
    const hit = at(x, y)
    if (hit.id || hit.selected) return hit
    if (!finger) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2
        const near = at(x + Math.cos(a) * 5, y + Math.sin(a) * 5)
        if (near.id === 'chess') return near
      }
      return hit
    }
    for (const [r, turn] of [[11, 0], [22, Math.PI / 8]]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + turn
        const near = at(x + Math.cos(a) * r, y + Math.sin(a) * r)
        if (near.id) return near
      }
    }
    return hit
  }

  // ------------------------------------------------------------------ when the device can't keep up
  exp.onContextLost = () => notice(
    'The island ran out of graphics memory on this device. <a href="" data-reload>Reload</a> or open the <a href="#/simple">simple version</a>.')
  // only offered, never forced: once per visit, after the frame rate stays low with resolution already at its floor
  let slow = 0
  exp.add({
    update: () => {
      if (!entered || slow < 0 || current.kind === 'simple' || !exp.fpsWindow) return
      const w = exp.fpsWindow
      exp.fpsWindow = null
      slow = w.fps < 22 && w.atFloor ? slow + 1 : 0
      if (slow >= 3 && !sessionStorage.getItem('slow-offered')) {
        slow = -1
        sessionStorage.setItem('slow-offered', '1')
        notice('Running slowly here? The <a href="#/simple">simple version</a> has everything, without the 3D.')
      }
    },
  })

  // ------------------------------------------------------------------ panel internals: lightbox, video, tabs, copy
  mountCopyButtons()
  gateForumLinks()
  const lb = $('#lightbox'), lbImg = lb.querySelector('img')!, lbCap = lb.querySelector('.lightbox-caption')!
  function closeLightbox() { lb.classList.add('hidden'); lbImg.src = '' }
  lb.addEventListener('click', closeLightbox)
  document.addEventListener('click', (e) => {
    const el = e.target as HTMLElement
    if (el.closest('#panel [data-enter-cottage]')) {
      e.preventDefault()
      enterCottage()
      return
    }
    // a grove sticker grows off the page for a moment, then its corner of the grove opens
    const sticker = el.closest<HTMLAnchorElement>('#panel-body a[data-sticker]')
    if (sticker && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      e.preventDefault()
      const href = sticker.getAttribute('href')!
      if (exp.reducedMotion || sticker.classList.contains('peel')) { go(href); return }
      sticker.classList.add('peel')
      sticker.parentElement?.classList.add('chosen')
      window.setTimeout(() => go(href), 300)
      return
    }
    const manageLink = el.closest<HTMLAnchorElement>('#panel-body a[href="#/admin"]')
    if (manageLink && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      overlayTrigger = manageLink
      return
    }
    const img = el.closest<HTMLImageElement>('img[data-lightbox]')
    if (img?.dataset.photo && img.closest('#panel-body')) { photoFrom = img.getBoundingClientRect(); go(photoHref(Number(img.dataset.photo) - 1)); return }
    if (img) {
      lbImg.src = img.dataset.full || img.currentSrc || img.src
      lbImg.alt = img.alt
      lbCap.textContent = img.dataset.caption ?? ''
      lb.classList.remove('hidden')
      return
    }
    const yt = el.closest<HTMLButtonElement>('button[data-yt]')
    if (yt) {
      const f = document.createElement('iframe')
      f.src = `https://www.youtube-nocookie.com/embed/${yt.dataset.yt}?autoplay=1&rel=0`
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
      f.title = yt.getAttribute('aria-label') ?? 'video'
      yt.replaceWith(f)
      audio.setMuted(true)
      syncSound()
      return
    }
    const song = el.closest<HTMLButtonElement>('button[data-song]')
    if (song) {
      const i = playlist.tracks.findIndex(track => track.id === song.dataset.song)
      if (i >= 0 && (playlist.current?.id !== song.dataset.song || !playlist.playing)) playlist.playIndex(i)
      return
    }
    const tab = el.closest<HTMLButtonElement>('[data-tab]')
    if (tab) {
      const root = tab.closest('#panel-body, #simple')!
      if (tab.dataset.tab === 'writing' && atStudio()) mark('writing')
      root.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === tab)))
      root.querySelectorAll<HTMLElement>('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== tab.dataset.tab))
    }
  })

  // ------------------------------------------------------------------ HUD tools
  const timeBtn = $<HTMLButtonElement>('#toggle-time'), soundBtn = $('#toggle-sound')
  const syncTimeSettings = (_choice: typeof settings.time) => {
    accountOverlay?.syncSettings()
  }
  const timePicker = mountTimePicker({
    root: $('#time-picker'),
    button: timeBtn,
    getPhase: () => exp.dayNight.phase,
    isClockMode: () => settings.time === 'clock',
    isReducedMotion: () => exp.reducedMotion,
    onOpen: () => closeMenu(false),
    onPick: (choice) => {
      saveSettings({ time: choice })
      applyTime()
      syncTimeSettings(choice)
      audio.click()
    },
  })
  const syncTime = () => {
    timePicker.sync()
  }
  exp.dayNight.listeners.push(syncTime)
  syncTime()
  const syncSound = () => {
    soundBtn.setAttribute('aria-checked', String(!audio.muted))
    soundBtn.querySelector('span')!.textContent = audio.muted ? 'sound off' : 'sound on'
    playlist.setVolumes()
    musicDock.refresh()
    accountOverlay?.syncSettings()
  }
  soundBtn.addEventListener('click', () => { audio.toggle(); syncSound() })
  syncSound()

  // ------------------------------------------------------------------ walk mode (task 43a, admin-only while in beta)
  const walkBtn = $<HTMLButtonElement>('#toggle-walk')
  let walk: import('./world/WalkMode').WalkMode | null = null
  let walkLoading: Promise<import('./world/WalkMode').WalkMode> | null = null
  let walkAllowed = false
  const syncWalk = () => {
    const on = !!walk?.active
    walkBtn.setAttribute('aria-checked', String(on))
    walkBtn.setAttribute('aria-disabled', String(!walkAllowed))
    walkBtn.title = walkAllowed ? '' : 'Admin only while in beta'
    walkBtn.querySelector('.walk-label')!.textContent = on ? 'exit walk' : 'walk around'
    walkBtn.querySelector<HTMLElement>('.menu-beta')!.hidden = on
  }
  const stopWalk = (returnToOverview = true) => {
    walk?.exit(returnToOverview)
    syncWalk()
  }
  const STAY_IN_WALK = new Set<string>(['selene', 'windmill', ...INSTRUMENTS])
  const startWalk = async () => {
    if (!entered || !walkAllowed) return
    if (walk?.active) { stopWalk(true); return }
    walkLoading ??= import('./world/WalkMode').then(({ WalkMode }) => {
      const wm = new WalkMode({
        exp, audio, labels: { forId: labelFor },
        onExit: () => stopWalk(true),
        onInteract: (id) => {
          if (STAY_IN_WALK.has(id)) {
            activateHotspot(id, false)
            return
          }
          stopWalk(false)
          if (id === 'door') enterCottage()
          else activateHotspot(id, false)
        },
      })
      exp.add(wm)
      walk = wm
      ;(window as any).walk = wm
      return wm
    })
    const wm = await walkLoading
    closePanel()
    if (islandMap.isOpen) islandMap.close()
    if (current.kind === 'fishing') { fishingVisit++; fishing?.leave() }
    if (current.kind === 'section' && current.id === 'chess') closeChess()
    if (current.kind === 'creative' && current.id === 'games') closeArcade()
    showPhotos(false, undefined)
    current = { kind: 'overview' }
    history.replaceState(null, '', '#/')
    document.body.classList.add('at-overview')
    wm.enter()
    syncWalk()
  }
  walkBtn.addEventListener('click', (e) => {
    if (!walkAllowed) { e.preventDefault(); return }
    audio.click()
    void startWalk()
  })
  watchForumAccess((access) => {
    walkAllowed = access === 'admin'
    if (!walkAllowed && walk?.active) stopWalk(true)
    syncWalk()
  })
  syncWalk()

  // ------------------------------------------------------------------ menu (menu-button pattern)
  const menuBtn = $('#menu-btn'), menu = $('#menu'), menuSecrets = $('#menu-secrets')
  const copyEditBtn = $<HTMLButtonElement>('#toggle-copy-edit')
  const enterCottageItem = $<HTMLButtonElement>('#menu-enter-cottage')
  const syncCopyEditBtn = () => {
    const on = Boolean(copyEditor?.isCopyEditMode())
    copyEditBtn.setAttribute('aria-checked', String(on))
  }
  const setCopyEditMode = async (on: boolean) => {
    if (on && !arcadeAdmin) return
    if (!copyEditor && on) {
      copyEditor = await import('./shared/copyEditor')
      copyEditor.configureCopyEditor({
        onOpenWordsTab: () => {
          overlayTrigger = copyEditBtn
          go('#/words')
        },
        onModeChange: () => syncCopyEditBtn(),
      })
    }
    copyEditor?.setCopyEditMode(on)
    syncCopyEditBtn()
  }
  copyEditBtn.addEventListener('click', () => {
    audio.click()
    closeMenu(false)
    void setCopyEditMode(!copyEditor?.isCopyEditMode())
  })
  const refreshActivePanel = () => {
    const targetRoute = isOverlayRoute(current) ? lastNonOverlay : current
    if (panel.classList.contains('open') && (targetRoute.kind === 'section' || targetRoute.kind === 'creative')) {
      const scroller = panel.querySelector<HTMLElement>('.panel-scroll')
      const scrollTop = scroller?.scrollTop ?? 0
      const activeTab = body.querySelector<HTMLElement>('[data-tab][aria-selected="true"]')?.dataset.tab
      const html = targetRoute.kind === 'section'
        ? section(targetRoute.id)
        : creativePanel(targetRoute.id, { playlist: playlist.tracks })
      body.innerHTML = html
      if (arcadeAdmin) syncArcadeSticker(body, arcadeAdmin)
      syncAdminOnly(body, arcadeAdmin)
      mountStrips(body)
      markSong()
      if (activeTab) {
        body.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === activeTab)))
        body.querySelectorAll<HTMLElement>('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== activeTab))
      }
      if (scroller) scroller.scrollTop = scrollTop
    }
  }
  subscribeCopy(() => {
    syncStaticCopy()
    refreshActivePanel()
    islandMap.refreshCopy()
    if (!$('#simple').classList.contains('hidden')) refreshSimpleCopy()
    lastHover = null
    copyEditor?.syncCopyEditOverlays()
  })
  const syncSecrets = () => {
    const { count, total, items } = readDiscoveries()
    const summary = items.filter((i) => i.found).map((i) => i.label).join(', ')
    const title = summary ? `Found: ${summary}` : 'Explore the island & cottage to find secrets'
    if (menuSecrets.title === title) return
    menuSecrets.title = title
    menuSecrets.innerHTML = `<span aria-hidden="true">✦</span><span>secrets found</span><strong>${count} / ${total}</strong>`
  }
  syncSecrets()
  addEventListener('island-save-changed', syncSecrets)
  const menuItems = () => [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')].filter((el) => !el.hidden)
  function openMenu(focus: 'first' | 'last' = 'first') {
    timePicker.close('outside', false)
    currencyCounter.close(false)
    syncSecrets()
    menu.hidden = false
    menuBtn.setAttribute('aria-expanded', 'true')
    const items = menuItems()
    items[focus === 'first' ? 0 : items.length - 1].focus()
  }
  function closeMenu(refocus = true) {
    if (menu.hidden) return
    menu.hidden = true
    menuBtn.setAttribute('aria-expanded', 'false')
    if (refocus) menuBtn.focus()
  }
  menuBtn.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()))
  menuBtn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openMenu(e.key === 'ArrowDown' ? 'first' : 'last') }
  })
  menu.addEventListener('keydown', (e) => {
    const items = menuItems(), i = items.indexOf(document.activeElement as HTMLElement)
    const to = (k: number) => { e.preventDefault(); items[(k + items.length) % items.length].focus() }
    if (e.key === 'ArrowDown') to(i + 1)
    else if (e.key === 'ArrowUp') to(i - 1)
    else if (e.key === 'Home') to(0)
    else if (e.key === 'End') to(items.length - 1)
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu() }
    else if (e.key === 'Tab') closeMenu(false)
    else if (e.key === ' ' && document.activeElement?.tagName === 'A') { e.preventDefault(); (document.activeElement as HTMLElement).click() }
  })
  // a link closes the menu (focus moves to the panel that opens); the sound switch stays open to show its new state
  menu.addEventListener('click', (e) => {
    // a held item (the forum, for now) stays open to show its note
    if (e.defaultPrevented) return
    const item = (e.target as HTMLElement).closest<HTMLElement>('[role^="menuitem"]')
    if (item && (item.getAttribute('href') === '#/settings' || item.getAttribute('href') === '#/account')) {
      overlayTrigger = menuBtn
    }
    if (item && item !== soundBtn && item !== copyEditBtn && item.getAttribute('aria-disabled') !== 'true') closeMenu(false)
  })
  // enter the cottage from anywhere: the same door entry as clicking the door (task 52)
  const enterSpan = enterCottageItem.querySelector('span')!
  enterSpan.textContent = stripCopyMarkdown(menuWords.enterCottage)
  markCopyEl(enterSpan, 'menuWords.enterCottage')
  enterCottageItem.addEventListener('pointerenter', () => prefetchCottage(), { once: true })
  enterCottageItem.addEventListener('focus', () => prefetchCottage(), { once: true })
  enterCottageItem.addEventListener('click', () => { audio.click(); enterCottage(true) })
  document.addEventListener('pointerenter', (e) => {
    if ((e.target as HTMLElement | null)?.closest?.('#panel [data-enter-cottage]')) prefetchCottage()
  }, true)
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target as Node) && !menuBtn.contains(e.target as Node)) closeMenu(false)
  })

  // ------------------------------------------------------------------ settings & account overlay helpers
  const bootQuality = settings.quality
  const applyMotion = () => {
    exp.reducedMotion = prefersReducedMotion()
    document.body.classList.toggle('reduce-motion', exp.reducedMotion)
    screens.setCalm(exp.reducedMotion || exp.q.tier === 'low')
    photoWall?.syncQuality()
  }
  const applyTime = () => {
    exp.dayNight.applySetting(settings.time)
    syncTime()
  }

  // ------------------------------------------------------------------ cottage doorway transition
  const DOOR_OPEN_RAD = (100 * Math.PI) / 180
  const DOOR_CAMERA_DISTANCE = 3.4
  const easeInOutQuad = (x: number) => (x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2)
  type DoorState = 'idle' | 'closing' | 'waiting-flight' | 'shutting-first' | 'swinging' | 'holding-open' | 'fading' | 'navigating'
  const doorMovement = { angle: 0, spill: 0 }
  const updateDoor = () => exp.island.setDoor(doorMovement.angle, doorMovement.spill)
  let doorBusy = false
  let doorRequested = false
  let doorState: DoorState = 'idle'
  let doorProgress = 0
  let doorSwingDuration = 0.9
  let doorSwingFirstFrame = false
  let doorDolly: { fromPos: Vector3; toPos: Vector3; fromLook: Vector3; toLook: Vector3; fromLensX: number; fromLensY: number } | null = null
  let doorFlight: gsap.core.Timeline | undefined
  let cancelDoorGlide: (() => void) | undefined
  let doorTimer = 0, doorRecover = 0, doorFadeTimer = 0
  let cottagePrefetched = false
  const hud = $('#hud')
  const coverDoor = () => { doorFade.classList.add('open'); hud.inert = true }
  const uncoverDoor = () => {
    doorFade.classList.remove('open')
    document.documentElement.classList.remove('from-cottage')
    hud.inert = false
  }
  const clearDoorTimers = () => {
    clearTimeout(doorTimer)
    clearTimeout(doorRecover)
    clearTimeout(doorFadeTimer)
  }
  const stopDoorFlight = () => {
    doorFlight?.kill()
    doorFlight = undefined
    cancelDoorGlide?.()
    cancelDoorGlide = undefined
  }
  const onDoorFadeEnd = (e: TransitionEvent) => {
    if (e.target === doorFade && e.propertyName === 'opacity' && doorState === 'fading') {
      finishFadeAndNavigate()
    }
  }
  doorFade.addEventListener('transitionend', onDoorFadeEnd)

  /** Start warming the cottage's HTML, bundles, model, and initial light maps while the door opens. */
  function prefetchCottage() {
    if (cottagePrefetched) return
    cottagePrefetched = true
    const seen = new Set<string>()
    const addHint = (href: string, as?: string) => {
      if (!href || seen.has(href)) return
      seen.add(href)
      const link = document.createElement('link')
      link.rel = 'prefetch'
      link.href = href
      if (as) link.as = as
      document.head.append(link)
    }
    addHint('/cottage/?from=door', 'document')
    const low = exp.q.tier === 'low'
    addHint(cottageRoomUrl, 'fetch')
    addHint(low ? cottageNight1kUrl : cottageNight2kUrl, 'fetch')
    addHint(low ? cottageFire1kUrl : cottageFireUrl, 'fetch')
    void fetch('/cottage/', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.text() : ''))
      .then((html) => {
        if (!html) return
        const doc = new DOMParser().parseFromString(html, 'text/html')
        for (const el of doc.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')) {
          addHint(el.getAttribute('src') ?? '', 'script')
        }
        for (const el of doc.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"][href]')) {
          addHint(el.getAttribute('href') ?? '', 'script')
        }
        for (const el of doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')) {
          addHint(el.getAttribute('href') ?? '', 'style')
        }
      })
      .catch(() => {})
  }

  let goInsideFn: () => void = () => {}
  const finishFadeAndNavigate = () => {
    if (doorState !== 'fading' || doorRequested) return
    clearTimeout(doorFadeTimer)
    doorState = 'navigating'
    requestAnimationFrame(() => requestAnimationFrame(() => goInsideFn()))
  }
  const startDoorFade = () => {
    if (doorState !== 'holding-open' || doorRequested) return
    doorState = 'fading'
    coverDoor()
    clearTimeout(doorFadeTimer)
    // Wait for the dark veil CSS transition (400 ms normal, 220 ms reduced motion) plus presentation.
    doorFadeTimer = window.setTimeout(finishFadeAndNavigate, exp.reducedMotion ? 320 : 520)
  }

  // Advance the door swing inside the island's render loop with clamped dt so a slow frame can never skip the hinge.
  exp.add({
    update: (_t, dt) => {
      if (!doorBusy) return
      if (doorState === 'shutting-first') {
        const step = Math.min(dt, 0.05) * 4.5
        doorMovement.angle = Math.max(0, doorMovement.angle - step)
        doorMovement.spill = Math.min(1, doorMovement.angle / DOOR_OPEN_RAD)
        updateDoor()
        if (doorMovement.angle <= 0.001) {
          doorMovement.angle = 0
          doorMovement.spill = 0
          updateDoor()
          doorState = 'waiting-flight'
          beginDoorSwing()
        }
        return
      }
      if (doorState !== 'swinging') return
      if (doorSwingFirstFrame) {
        // Render frame 0 closed/just cracking so cold frames never start already open.
        doorSwingFirstFrame = false
      } else {
        doorProgress = Math.min(1, doorProgress + Math.min(dt, 0.05) / doorSwingDuration)
      }
      const eased = easeInOutQuad(doorProgress)
      doorMovement.angle = DOOR_OPEN_RAD * eased
      doorMovement.spill = eased
      updateDoor()
      if (doorDolly) {
        const dp = easeInOutQuad(Math.max(0, Math.min(1, (doorProgress - 0.12) / 0.88)))
        exp.camera.position.lerpVectors(doorDolly.fromPos, doorDolly.toPos, dp)
        exp.controls.target.lerpVectors(doorDolly.fromLook, doorDolly.toLook, dp)
        exp.camera.lookAt(exp.controls.target)
        exp.setLens(doorDolly.fromLensX * (1 - dp), doorDolly.fromLensY * (1 - dp))
      }
      if (doorProgress >= 1) {
        doorMovement.angle = DOOR_OPEN_RAD
        doorMovement.spill = 1
        updateDoor()
        doorDolly = null
        doorState = 'holding-open'
        // Wait for this exact open-door render to be presented before fading the veil over it.
        exp.afterNextPresentedFrame(() => {
          if (doorState === 'holding-open') startDoorFade()
        })
      }
    },
  })

  let beginDoorSwing: () => void = () => {}
  const restoreDoor = () => {
    if (!doorBusy && doorState === 'idle') return
    clearDoorTimers()
    stopDoorFlight()
    doorBusy = false
    doorRequested = false
    doorState = 'idle'
    doorProgress = 0
    doorSwingFirstFrame = false
    doorDolly = null
    uncoverDoor()
    doorMovement.angle = doorMovement.spill = 0
    updateDoor()
    exp.tweening = false
    exp.controls.enabled = true
    apply(parse(location.hash), true)
  }
  addEventListener('pagehide', clearDoorTimers)
  addEventListener('pageshow', (event) => { if (event.persisted) restoreDoor() })

  /**
   * Open the cottage door and go inside. `approach` (the menu's "enter the cottage"): from anywhere but the doorstep,
   * first glide calmly to the About view, so a far-off start doesn't whip the camera across the island.
   */
  function enterCottage(approach = false) {
    if (doorBusy || !entered) return
    doorBusy = true
    const wasClosing = doorState === 'closing'
    const fromWalk = !!walk?.active
    stopDoorFlight()
    doorState = 'waiting-flight'
    prefetchCottage()
    const goInside = () => {
      if (!doorBusy || doorRequested) return
      mark('door')
      doorRequested = true
      doorState = 'navigating'
      clearDoorTimers()
      stopDoorFlight()
      coverDoor()
      doorRecover = window.setTimeout(restoreDoor, 8000)
      try { location.assign('/cottage/?from=door') } catch { restoreDoor() }
    }
    goInsideFn = goInside
    try {
      hud.inert = true
      timePicker.close('programmatic', false)
      if (accountOverlay?.isOpen) {
        closingOverlayByRoute = true
        accountOverlay.close(false)
        closingOverlayByRoute = false
      }
      if (walk?.active) stopWalk(false)
      closeMenu(false)
      closePanel(true)
      if (islandMap.isOpen) islandMap.close()
      if (current.kind === 'section' && current.id === 'chess') closeChess()
      if (current.kind === 'creative' && current.id === 'games') closeArcade()
      showPhotos(false, undefined)
      const dw = exp.island.doorway()
      if (!dw || exp.paused) {
        doorState = 'fading'
        coverDoor()
        doorTimer = window.setTimeout(goInside, 240)
        audio.door(true)
        return
      }
      const calm = exp.reducedMotion
      const dest = dw.center.clone().addScaledVector(dw.outward, DOOR_CAMERA_DISTANCE).add(new Vector3(0, 0.33, 0))
      const aim = dw.center.clone()
      const swing = calm ? 0.65 : 0.9
      const openDoor = () => {
        if (!doorBusy || doorRequested || doorState === 'swinging' || doorState === 'holding-open' || doorState === 'fading' || doorState === 'shutting-first') return
        clearTimeout(doorTimer)
        cancelDoorGlide?.()
        cancelDoorGlide = undefined
        if (wasClosing && doorMovement.angle > 0.08) {
          // If the visitor clicked while the door was still closing after returning from the cottage, finish shutting it first.
          doorState = 'shutting-first'
          exp.tweening = true
          exp.controls.enabled = false
          return
        }
        doorMovement.angle = 0
        doorMovement.spill = 0
        updateDoor()
        audio.door(true)
        exp.setView('about')
        exp.island.settle(true, true)
        if (calm && approach) exp.setPose(dest, aim, 0, 0, true)
        exp.tweening = true
        exp.controls.enabled = false
        exp.openLimits()
        doorProgress = 0
        doorSwingDuration = swing
        doorSwingFirstFrame = true
        const lensNow = exp.getLens()
        doorDolly = calm
          ? null
          : {
              fromPos: exp.camera.position.clone(),
              toPos: dest,
              fromLook: exp.controls.target.clone(),
              toLook: aim,
              fromLensX: lensNow.x,
              fromLensY: lensNow.y,
            }
        doorState = 'swinging'
      }
      beginDoorSwing = openDoor
      const proceedAfterFlight = (waitedForNonAbout = false) => {
        if (!doorBusy || doorRequested) return
        const needApproach = (approach || waitedForNonAbout) && !calm && !fromWalk
        const step = needApproach ? exp.viewPose('about') : null
        const far = step ? exp.camera.position.distanceTo(step.pos) : 0
        if (!step || far < 1.5) {
          openDoor()
          return
        }
        const glide = Math.min(1.8, Math.max(1.1, far / 22))
        exp.setView('about')
        exp.island.settle(true, true)
        // If the approach is interrupted, start the swing from the About pose.
        doorTimer = window.setTimeout(() => {
          cancelDoorGlide?.()
          exp.setPose(step.pos, step.look, step.lensX, step.lensY, true)
          openDoor()
        }, glide * 1000 + 200)
        cancelDoorGlide = exp.glideTo(step.pos, step.look, step.lensX, step.lensY, glide, true, openDoor)
      }
      if (exp.tweening && !wasClosing) {
        const headingToAbout = current.kind === 'section' && current.id === 'about'
        // Let any in-progress camera flight finish cleanly before swinging the door open.
        exp.whenFlightDone(() => proceedAfterFlight(!headingToAbout))
        return
      }
      proceedAfterFlight(false)
    } catch (error) {
      console.warn('Cottage door animation could not start', error)
      goInside()
    }
  }

  function leaveCottageDoor() {
    loader.classList.add('gone')
    hud.classList.remove('hidden')
    coverDoor()
    entered = true
    dockFrom = performance.now() + (exp.reducedMotion ? 0 : 900)
    current = { kind: 'section', id: 'about' }
    document.querySelectorAll('.hud-nav a, #menu a').forEach((a) => {
      a.toggleAttribute('aria-current', a.getAttribute('href') === '#/about')
    })
    hint.classList.add('hidden')
    back.classList.remove('hidden')
    const pose = exp.viewPose('about', freeFrame())
    fittedFor = layoutKey()
    exp.setView('about')
    exp.island.settle(true, true)
    const finishExit = () => {
      scheduleIslandExtras()
      openPanel(section('about'), exp.reducedMotion ? 0 : 180)
    }
    // Leave the matching dark veil over the first composited frame after replacing the camera pose.
    const reveal = (show: () => void) => requestAnimationFrame(() => requestAnimationFrame(() => {
      document.documentElement.classList.remove('from-cottage')
      requestAnimationFrame(() => { uncoverDoor(); show() })
    }))
    const dw = exp.island.doorway()
    if (exp.reducedMotion || !dw || !pose) {
      if (pose) exp.setPose(pose.pos, pose.look, pose.lensX, pose.lensY, true)
      reveal(finishExit)
      return
    }
    doorMovement.angle = DOOR_OPEN_RAD
    doorMovement.spill = 1
    updateDoor()
    doorState = 'closing'
    const startPos = dw.center.clone().addScaledVector(dw.outward, DOOR_CAMERA_DISTANCE).add(new Vector3(0, 0.33, 0))
    const startAim = dw.center.clone()
    exp.setPose(startPos, startAim, 0, 0, true)
    exp.controls.enabled = false
    reveal(() => {
      cancelDoorGlide = exp.glideTo(pose.pos, pose.look, pose.lensX, pose.lensY, 1.35, true, finishExit)
      doorFlight = gsap.timeline({
        onComplete: () => {
          if (doorState === 'closing') doorState = 'idle'
          doorFlight = undefined
        },
      })
      doorFlight.to(doorMovement, {
        angle: 0, spill: 0, duration: 1.05, ease: 'power2.inOut', onUpdate: updateDoor,
      }, 0.24)
    })
  }

  // ------------------------------------------------------------------ enter
  const enter = $<HTMLButtonElement>('#enter')
  let starting = false
  function scheduleIslandExtras() {
    if ('requestIdleCallback' in window) requestIdleCallback(() => void islandMap.warm(), { timeout: 1800 })
    else setTimeout(() => void islandMap.warm(), 350)
    window.setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(loadSelene, { timeout: 4000 }) : loadSelene()), 1200)
    window.setTimeout(() => {
      void import('./shared/islandProfile').then(({ mountIslandProfile }) => mountIslandProfile($('#island-account'), {
        variant: 'island',
        onOpenAccount: (trigger, accountOpts) => {
          overlayTrigger = trigger
          overlayFocus = accountOpts?.focusAvatar ? 'avatar' : undefined
          go(`#/${accountOpts?.section ?? 'account'}`)
        },
        onOpenTackleShack: () => {
          go('#/fishing?shack=1')
        },
      })).catch(() => {})
      void import('./shared/signInNudge').then(({ mountSignInNudge }) => {
        signInNudge = mountSignInNudge({
          calm: exp.reducedMotion || exp.q.tier === 'low',
          canShow: (note) => (current.kind === 'overview' || (note !== 'welcome' && current.kind === 'fishing' && !!fishing?.readyForPrompt))
            && !exp.tweening && !doorBusy && !exp.walkActive && menu.hidden && !timePicker.isOpen && !currencyCounter.isOpen && !accountOverlay?.isOpen && !wipNoteOpen()
            && !document.querySelector('.island-profile-panel:not([hidden]), .currency-panel:not([hidden]), dialog[open]'),
        })
        exp.add(signInNudge)
      }).catch(() => {})
      void import('./shared/auth').then(({ subscribeAuth, signInWithGoogle }) => {
        currencyCounter.connectAuth(subscribeAuth, signInWithGoogle)
        starlightRewards.connectAuth(subscribeAuth)
        subscribeAuth((state) => {
          const admin = state.isAdmin && !state.loading
          copyEditBtn.hidden = !admin
          if (!admin && copyEditor?.isCopyEditMode()) void setCopyEditMode(false)
          if (admin === arcadeAdmin) return
          arcadeAdmin = admin
          syncArcadeSticker(body, admin)
          syncAdminOnly(body, admin)
          islandMap.setArcadeAdmin(admin)
          if (lastHover === 'games') lHint.textContent = labelFor('games').hint
        })
      }).catch(() => {})
      warmForumAccess()
    }, 900)
  }
  function startIsland(manual: boolean) {
    if (starting || entered) return
    starting = true
    enter.disabled = true
    if (manual) { audio.start(); playlist.start() }
    loader.classList.add('gone')
    window.setTimeout(finishVines, exp.reducedMotion ? 240 : 675)
    hud.classList.remove('hidden')
    const skip = () => exp.skipIntro()
    addEventListener('pointerdown', skip)
    addEventListener('keydown', skip)
    exp.intro(() => {
      removeEventListener('pointerdown', skip)
      removeEventListener('keydown', skip)
      entered = true
      dockFrom = performance.now() + (manual && !exp.reducedMotion ? 1500 : 0)
      scheduleIslandExtras()
      const r = parse(location.hash)
      if (r.kind === 'overview') hint.classList.remove('hidden')
      apply(r, true)
    }, (manual || params.has('skip') && !returning) && settings.intro && !exp.reducedMotion)
  }
  // Browser autoplay still requires an actual click or key when entering from another page.
  const startSound = (event: Event) => {
    if (!event.isTrusted || (event.target as HTMLElement | null)?.closest?.('.music-dock')) return
    audio.start()
    playlist.start()
    removeEventListener('pointerdown', startSound)
    removeEventListener('keydown', startSound)
  }
  if (returning || params.has('skip')) {
    addEventListener('pointerdown', startSound)
    addEventListener('keydown', startSound)
  }
  playlist.preload()
  enter.disabled = false
  enter.addEventListener('click', () => startIsland(true))
  const r0 = parse(location.hash)
  if (from) {
    const url = new URL(location.href)
    url.searchParams.delete('from')
    url.hash = hashFor(r0)
    history.replaceState(null, '', url)
  }
  if (r0.kind === 'simple') {
    document.documentElement.classList.remove('from-cottage')
    apply(r0)
  } else if (fromCottage && r0.kind === 'section' && r0.id === 'about') {
    leaveCottageDoor()
  } else if (returning || params.has('skip')) startIsland(false)
}

function notice(html: string) {
  const n = $('#notice')
  n.querySelector('.notice-text')!.innerHTML = html
  n.classList.remove('hidden')
  n.onclick = (e) => {
    const el = e.target as HTMLElement
    if (el.closest('[data-reload]')) { e.preventDefault(); location.reload() }
    if (el.closest('a, .notice-close')) n.classList.add('hidden')
  }
}

/**
 * On small screens the panel covers much of the island; this is the part left uncovered, for framing close-ups.
 * Large screens return nothing and keep the desktop framing.
 */
function freeFrame(): Rect | undefined {
  const W = innerWidth, H = innerHeight
  if (W >= 760 && H >= 500) return undefined
  const panel = $('#panel')
  const top = $('.brand').getBoundingClientRect().bottom + 10
  // offsetTop/offsetLeft ignore the panel's slide-in transform, so this works before it has opened
  if (W < 760) return { x: 0, y: top, w: W, h: Math.max(80, panel.offsetTop - 10 - top) }
  // a phone on its side: the panel is on the right, the back button bottom-left
  return { x: 0, y: top, w: Math.max(120, panel.offsetLeft - 10), h: Math.max(80, H - top - 64) }
}

/** Changes only when close-ups need re-framing: the phone's width (it rotated), or a switch to the desktop layout. */
const layoutKey = () => (freeFrame() ? `phone ${innerWidth}` : 'desktop')

/** The chess game (task 41), loaded the first time it opens: from the chess table, or the simple page's button. */
let chessLoading: Promise<import('./chess/game').ChessGame> | null = null
const loadChess = () => chessLoading ??= import('./chess/game')
  .then(({ ChessGame }) => new ChessGame())
  .catch((err) => { chessLoading = null; throw err })

/** The Arcade's deck of minigames (task 78), loaded the first time it opens: from the cabinet, or the simple page. */
let arcadeLoading: Promise<import('./arcade/deck').ArcadeDeck> | null = null
const loadArcade = () => arcadeLoading ??= import('./arcade/deck').then(({ ArcadeDeck }) => new ArcadeDeck())

let simpleArcadeAdmin = false
function refreshSimpleCopy() {
  const s = $('#simple')
  if (!s.innerHTML) return
  const scrollTop = s.scrollTop
  const oldLifting = s.querySelector<HTMLDetailsElement>('#simple-lifting')
  const oldFish = s.querySelector<HTMLElement>('#simple-fish')
  const oldFishBtn = s.querySelector<HTMLButtonElement>('[data-fish-journal]')
  const oldLbBtn = s.querySelector<HTMLButtonElement>('[data-open-leaderboards]')
  const doc = new DOMParser().parseFromString(simplePage(), 'text/html')
  const fresh = doc.querySelector('.simple-inner')
  if (!fresh) return
  const freshArcade = fresh.querySelector('[data-simple-arcade]')
  if (freshArcade) freshArcade.innerHTML = simpleArcade(simpleArcadeAdmin)
  if (oldLifting) fresh.querySelector('#simple-lifting')?.replaceWith(oldLifting)
  if (oldFish) fresh.querySelector('#simple-fish')?.replaceWith(oldFish)
  if (oldFishBtn) fresh.querySelector('[data-fish-journal]')?.replaceWith(oldFishBtn)
  if (oldLbBtn) fresh.querySelector('[data-open-leaderboards]')?.replaceWith(oldLbBtn)
  s.replaceChildren(fresh)
  syncAdminOnly(s, simpleArcadeAdmin)
  mountStrips(s)
  const simpleSec = s.querySelector('.simple-secrets')
  if (simpleSec) simpleSec.textContent = discoveryLabel()
  s.scrollTop = scrollTop
}

function showSimple(on: boolean) {
  const s = $('#simple')
  if (on && !s.innerHTML) {
    s.innerHTML = simplePage()
    void Promise.all([import('./shared/save'), import('./shared/auth')])
      .then(([{ initSaveSync }, { subscribeAuth }]) => {
        initSaveSync(subscribeAuth)
        subscribeAuth((state) => {
          const admin = state.isAdmin && !state.loading
          if (admin === simpleArcadeAdmin) return
          simpleArcadeAdmin = admin
          syncAdminOnly(s, admin)
          const arcade = s.querySelector<HTMLElement>('[data-simple-arcade]')
          if (arcade) arcade.innerHTML = simpleArcade(admin)
        })
      }).catch(() => {})
    mountStrips(s)
    const lifting = s.querySelector<HTMLDetailsElement>('#simple-lifting')!
    const log = lifting.querySelector<HTMLElement>('[data-lifting-log]')!
    let closeLifting: (() => void) | undefined
    lifting.addEventListener('toggle', async () => {
      if (!lifting.open) {
        closeLifting?.()
        closeLifting = undefined
        log.replaceChildren()
        return
      }
      try {
        const { mountLiftingCard } = await import('./cottage/liftingCard')
        if (lifting.open && !closeLifting) closeLifting = mountLiftingCard(log)
      } catch {
        if (lifting.open) log.textContent = 'The lifting log could not load. Use the Hevy link above.'
      }
    })
    const fishBox = s.querySelector('#simple-fish')!
    const leaderboardButton = s.querySelector<HTMLButtonElement>('[data-open-leaderboards]')!
    leaderboardButton.addEventListener('click', () => {
      void import('./shared/leaderboards').then(({ openLeaderboards }) => {
        if (!s.classList.contains('hidden')) openLeaderboards(leaderboardButton)
      }).catch(() => {
        leaderboardButton.textContent = leaderboardsWords.error
      })
    })
    const fishButton = s.querySelector<HTMLButtonElement>('[data-fish-journal]')!
    const fishOpen = () => fishButton.getAttribute('aria-expanded') === 'true'
    const refreshJournal = () => import('./fishing/fish').then(({ mountFishJournal }) => {
      if (fishOpen()) mountFishJournal(fishBox)
    }).catch((err) => console.error('[simple] the fish journal could not load', err))
    const toggleJournal = (open: boolean) => {
      fishButton.setAttribute('aria-expanded', String(open))
      fishButton.textContent = open ? 'hide my fish journal' : 'show my fish journal'
      if (open) void refreshJournal()
      else fishBox.replaceChildren()
    }
    fishButton.setAttribute('aria-controls', fishBox.id)
    s.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !fishOpen() || (!fishBox.contains(e.target as Node) && e.target !== fishButton)) return
      e.preventDefault()
      toggleJournal(false)
      fishButton.focus()
    })
    addEventListener('island-save-changed', () => {
      if (fishOpen()) void refreshJournal()
      const counts = s.querySelector('.simple-secrets')
      if (counts) counts.textContent = discoveryLabel()
    })
    s.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-chess-play]')) loadChess().then((c) => c.open()).catch((err) => console.error('[simple] the chess game could not load', err))
      const arcadeBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-arcade-play]')
      if (arcadeBtn) {
        void isSiteAdmin().then(async (admin) => {
          if (!admin) return
          const deck = await loadArcade()
          if (arcadeBtn.isConnected && !s.classList.contains('hidden')) deck.open({ adminOnly: true })
        }).catch((err) => console.error('[simple] the arcade could not load', err))
      }
      if ((e.target as HTMLElement).closest('[data-fish-journal]')) toggleJournal(!fishOpen())
    })
  }
  const lifting = s.querySelector<HTMLDetailsElement>('#simple-lifting')
  if (!on && lifting) lifting.open = false
  const simpleSec = s.querySelector('.simple-secrets')
  if (on && simpleSec) simpleSec.textContent = discoveryLabel()
  s.classList.toggle('hidden', !on)
  $('#scene').classList.toggle('hidden', on)
  $('#hud').classList.toggle('hidden', on)
  if (on) { $('#loader').classList.add('gone'); $('#notice').classList.add('hidden'); window.scrollTo(0, 0) }
}

boot()

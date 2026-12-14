import {
  LoadingManager, MathUtils, PerspectiveCamera, Raycaster, Scene, Texture, Timer, Vector2, Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RenderPass } from 'postprocessing'
import gsap from 'gsap'
import { G } from '../core/globals'
import { detectQuality } from '../core/quality'
import { prefersReducedMotion } from '../core/settings'
import { createComposer, createRenderer, finishingPass, freeOnUpload, loadPicture, pixelRatioCap } from '../core/stage'
import { DayNight } from '../world/DayNight'
import roomUrl from '../assets/cottage/room.glb?url'
import dayUrl from '../assets/cottage/light_day.webp?url'
import nightUrl from '../assets/cottage/light_night.webp?url'
import fireUrl from '../assets/cottage/light_fire.webp?url'
import day2kUrl from '../assets/cottage/light_day_2k.webp?url'
import night2kUrl from '../assets/cottage/light_night_2k.webp?url'
import day1kUrl from '../assets/cottage/light_day_1k.webp?url'
import night1kUrl from '../assets/cottage/light_night_1k.webp?url'
import fire1kUrl from '../assets/cottage/light_fire_1k.webp?url'
import treeLightUrl from '../assets/cottage/light_tree.webp?url'
import treeLight1kUrl from '../assets/cottage/light_tree_1k.webp?url'
import { DISABLED_THINGS, ROOM_IDS, room as words, rooms as roomWords, things, whole as wholeWords, type RoomId, type ThingId } from './content'
import { Bottles } from './Bottles'
import { fragrances, mountFragranceCatalog } from './fragrances'
import { LofiRadio, type RadioState } from './LofiRadio'
import { MusicDock } from '../ui/musicDock'
import { Fire } from './Fire'
import { CottageCat } from './Cat'
import { Tree } from './Tree'
import { mountLiftingCard } from './liftingCard'
import { mountBookshelf, type Bookshelf } from './bookshelf'
import { liftingJournal } from '../content'
import { fireLevel, Room, roomAt, type View } from './Room'
import { backdrop, dust, skyGlass, weather } from './Scenery'
import { cottageSnow } from './Snow'
import { mountFireside } from './fireside'
import { Puffs } from './Smoke'
import { Sound, type Weather } from './Sound'
import { cottageMenuOpen, mountCottageSiteMenu } from './siteMenu'
import { wipNoteOpen } from '../shared/forumAccess'
import { markDiscovered, readDiscoveries } from '../shared/discoveries'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const ORDER: ThingId[] = ['fire', 'chair', 'books', 'window', 'desk', 'kitchen', 'cat', 'lifting', 'records', 'fragrances', 'door']
/** switched off for now (task 55): part of the room, but not something to pick */
const enabled = (id: ThingId) => !DISABLED_THINGS.includes(id)

const q = detectQuality()
const calm = prefersReducedMotion()
const fromDoor = new URLSearchParams(location.search).get('from') === 'door'
if (fromDoor) {
  history.replaceState(null, '', '/cottage/')
}
const canvas = $<HTMLCanvasElement>('#room')
const renderer = createRenderer(canvas)
let dpr = pixelRatioCap(q)
renderer.setPixelRatio(dpr)
renderer.setSize(innerWidth, innerHeight)
const scene = new Scene()
const camera = new PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 200)
const composer = createComposer(renderer, q, dpr)
composer.addPass(new RenderPass(scene, camera))
composer.addPass(finishingPass(camera, q, { threshold: 0.82, intensity: 0.9 }))
const controls = new OrbitControls(camera, canvas)
Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.07, rotateSpeed: 0.4, zoomSpeed: 0.6 })
controls.enabled = false
// the page behind the canvas and the phone's toolbar: the cottage's own sky, a deep indigo by night (task 57)
const dayNight = new DayNight('night', { day: '#c7d9df', night: '#181636' })
const sound = new Sound()
const timer = new Timer()

let room: Room
let cabinet: Bottles
let cabinetCatalog: ReturnType<typeof mountFragranceCatalog> | undefined
let rememberedBottle: number | undefined
let cat: CottageCat | undefined
let tree: Tree | undefined
let fire: Fire
/** the chimney's smoke, and the kettle's steam (shown for a few seconds after it's put on) */
let smoke: Puffs | undefined
let steam: Puffs | undefined
let snowfall: ReturnType<typeof cottageSnow> | undefined
let steamUntil = 0
/** where the camera rests when nothing is focused: the whole house, or one room (phones in portrait start in one) */
type Place = 'whole' | RoomId
let place: Place = innerWidth / innerHeight < 0.8 ? 'living' : 'whole'
/** each place's view, framed for this screen */
const views = new Map<Place, View>()
const viewOf = (p: Place) => views.get(p) ?? views.get('whole')!
let focused: ThingId | null = null
let hovered: ThingId | null = null
let hoveredBottle: string | undefined
/** the room under the pointer that a click would step into, and the doorway trim it's over (if any) */
let hoveredRoom: RoomId | null = null
let flying = false
let paused = false
let closetOpen = 0
let mapsDone = false
let wasFragranceFocus = false

// ------------------------------------------------------------------------------------------------ what's remembered
// the weather outside and the record player (task 38), between visits: one versioned key, like the island's settings
const SAVE_KEY = 'cottage-v1'
const WEATHERS: Weather[] = ['clear', 'rain', 'snow']
const defaultRadio: RadioState = { on: true, track: 0, volume: 0.8 }
const saved = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') ?? {}
    // Snow until the visitor picks other weather. (`weather` was saved as 'clear' even by visitors who never
    // chose it, so the remembered choice lives in a new field and the old one is ignored.)
    return {
      chatSound: v.chatSound === true,
      sky: (WEATHERS.includes(v.sky) ? v.sky : 'snow') as Weather,
      ambience: v.ambience === true,
      // the radio is on for a first visit; off stays off (the old record player's choice doesn't carry over: it
      // defaulted to off for everyone)
      radio: {
        on: typeof v.radio?.on === 'boolean' ? v.radio.on : defaultRadio.on,
        track: Number.isInteger(v.radio?.track) && v.radio.track >= 0 ? v.radio.track : 0,
        volume: typeof v.radio?.volume === 'number' ? MathUtils.clamp(v.radio.volume, 0, 1) : defaultRadio.volume,
      } as RadioState,
    }
  } catch { return { chatSound: false, ambience: false, sky: 'snow' as Weather, radio: { ...defaultRadio } } }
})()
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(saved)) } catch { /* storage off: this visit only */ } }
const radio = new LofiRadio(sound, saved.radio, save)
const radioDock = new MusicDock(radio, words.radio.dock)
radioDock.element.classList.add('cottage-radio-dock')
radioDock.setVisible(false)
sound.setAmbience(saved.ambience)
radio.setVolumes()
weather.uCalm.value = calm ? 1 : 0
weather.uRain.value = saved.sky === 'rain' ? 1 : 0
weather.uSnow.value = saved.sky === 'snow' ? 1 : 0
sound.setWeather(saved.sky)

// ------------------------------------------------------------------------------------------------ loading

const low = q.tier === 'low'
const FIRST = { day: low ? day1kUrl : day2kUrl, night: low ? night1kUrl : night2kUrl, fire: low ? fire1kUrl : fireUrl }
const FINAL = q.tier === 'high' ? { day: dayUrl, night: nightUrl } : { day: FIRST.day, night: FIRST.night }
const startedAt: 'day' | 'night' = dayNight.isNight ? 'night' : 'day'

function lightMap(url: string, mgr?: LoadingManager) {
  return loadPicture(url, mgr).then((img) => { const t = new Texture(img); t.needsUpdate = true; freeOnUpload(t); return t })
}

/** After the room is showing: the other time of day's light map, then (fast machines) the 4K maps, one at a time. */
async function fillInMaps() {
  const other = startedAt === 'day' ? 'night' : 'day'
  const queue: ['day' | 'night', string][] = [[other, FIRST[other]]]
  if (FINAL[startedAt] !== FIRST[startedAt]) queue.push([startedAt, FINAL[startedAt]], [other, FINAL[other]])
  for (const [kind, url] of queue) {
    try {
      const t = await lightMap(url)
      room.setMap(kind, t)       // first: it marks the picture sRGB, which has to be known before the upload
      renderer.initTexture(t)    // then upload it now, not in the middle of the next frame
    } catch (error) {
      console.warn('[cottage] a light map could not load', error)
    }
  }
}

async function load() {
  const fill = $('#veil-fill')
  const mgr = new LoadingManager()
  mgr.onProgress = (_u, done, total) => { fill.style.transform = `scaleX(${(0.1 + 0.85 * done / total).toFixed(3)})` }
  const gltfLoader = new GLTFLoader(mgr).setMeshoptDecoder(MeshoptDecoder)
  // Only the light map for the time it is now comes before the veil lifts (2K, 1K on phones), with the fire's; it
  // stands in for the other one until `fillInMaps` brings that (and, on fast machines, both at 4K) afterwards.
  const [gltf, lit, fireMap] = await Promise.all([
    gltfLoader.loadAsync(roomUrl), lightMap(FIRST[startedAt], mgr), lightMap(FIRST.fire, mgr),
  ])
  room = new Room(gltf, { day: lit, night: lit, fire: fireMap }, renderer.capabilities.getMaxAnisotropy())
  cabinet = new Bottles(room)
  cabinet.group.visible = false
  scene.add(room.group)
  try {
    cat = await CottageCat.load(room.purr, q.tier === 'low', calm, room.catSpot)
    scene.add(cat.group)
  } catch (error) {
    console.warn('[cottage] cat could not load', error)
  }
  const glass = skyGlass(q.tier === 'low')
  for (const w of room.windows) w.material = glass
  const center = room.view.look.clone().setY(1.6)
  // the house's L (three's x/z), to the walls' outer faces 0.15 m outside the plan: the studio's arm along +x, the
  // apothecary's along -z and the living room's square in the corner (the plan `roomAt` reads)
  const L = 11.75, S = 7.05, D = 4.75
  const footprint: [number, number, number, number][] = [
    [L / 2 - 0.15, -(D / 2 - 0.15), L / 2, D / 2], [D / 2 - 0.15, -(L / 2 - 0.15), D / 2, L / 2],
    [S / 2 - 0.15, -(S / 2 - 0.15), S / 2, S / 2],
  ]
  const { sphere, shadow } = backdrop(center, -0.7, footprint, low)
  snowfall = cottageSnow(q.tier === 'high' ? 2400 : low ? 900 : 1200, footprint, innerHeight * dpr)
  scene.add(sphere, shadow, snowfall.points)
  // dust in the air of all three rooms
  const motes = q.tier === 'low' ? 90 : 300
  scene.add(dust(new Vector3(0.2, 0.15, -6.8), new Vector3(6.8, 2.6, -0.2), Math.round(motes * 0.46)))
  scene.add(dust(new Vector3(6.9, 0.15, -4.4), new Vector3(11.4, 2.6, -0.2), Math.round(motes * 0.27)))
  scene.add(dust(new Vector3(0.2, 0.15, -11.4), new Vector3(4.4, 2.6, -6.9), Math.round(motes * 0.27)))
  // smoke from the chimney, leaning off to the side on a light wind; steam from the kettle when it's put on
  if (room.chimney) {
    smoke = new Puffs(room.chimney, {
      count: q.tier === 'low' ? 10 : 16, life: 7, rise: 3.2, drift: [1.6, 1.1], size: [0.45, 1.6], spread: 0.08,
      day: '#f2efec', night: '#a3a8c4', alpha: 0.4,
    })
    scene.add(smoke.points)
  }
  if (room.steam) {
    steam = new Puffs(room.steam, {
      count: 14, life: 2.2, rise: 0.55, drift: [0.12, -0.04], size: [0.04, 0.2], spread: 0.01,
      day: '#ffffff', night: '#ffe6cc', alpha: 0.5,
    }, 0)
    scene.add(steam.points)
  }
  for (const p of [smoke, steam]) p?.resize(innerHeight * dpr)
  const out = (room.focus.get('fire')?.pos ?? new Vector3(1, 0, 1)).clone().sub(room.fire)
  fire = new Fire(room.fire, out, calm, room.embers)
  scene.add(fire.group)
  if (!room.rooms.size) place = 'whole'
  frameViews()
  const start = viewOf(place)
  camera.position.copy(start.pos)
  controls.target.copy(start.look)
  limitsFor(start, true)
  showPlace()
  // compile every program before the first frame shows (Metal builds pipelines on first draw otherwise)
  for (const t of [lit, fireMap]) renderer.initTexture(t)
  renderer.setRenderTarget(composer.inputBuffer)
  const compiled = renderer.compileAsync(scene, camera)
  renderer.setRenderTarget(null)
  await compiled
  composer.render(0)
  fill.style.transform = 'scaleX(1)'
}

/**
 * The Christmas tree (task 56), once the room is showing: it adds nothing to the first paint. It's in the scene but
 * draws nothing while its programs compile, then fades in and its lights come up.
 */
async function loadTree() {
  try {
    const t = await Tree.load({ lod: q.tier === 'high' ? 0 : 1, low, calm, fire: room.fire })
    t.resize(innerHeight * dpr)
    scene.add(t.group)
    renderer.setRenderTarget(composer.inputBuffer)
    const compiled = renderer.compileAsync(t.group, camera, scene)
    renderer.setRenderTarget(null)
    await compiled
    room.surfaces.push(t.pick)
    tree = t
    t.show()
    void lightMap(low ? treeLight1kUrl : treeLightUrl).then(map => {
      room.setTreeMap(map)
      renderer.initTexture(map)
    }).catch(error => console.warn('[cottage] the tree light map could not load', error))
  } catch (error) {
    console.warn('[cottage] the tree could not load', error)
  }
}

/**
 * A view from the build, stepped back along its own line until `halfWidth` metres either side of its centre fit
 * across the screen: on a wide screen the build's framing stands, on a phone in portrait the camera backs off.
 */
function framed(base: View, halfWidth: number): View {
  const vfov = MathUtils.degToRad(camera.fov)
  const occupied = focused === 'fragrances' && innerWidth > 850 ? 560 : fireside?.desktopWidth() ?? 0
  const aspect = Math.max(280, innerWidth - occupied) / innerHeight
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect)
  const d = Math.max(base.pos.distanceTo(base.look), halfWidth / Math.tan(hfov / 2))
  const dir = base.pos.clone().sub(base.look).normalize()
  return { look: base.look.clone(), pos: base.look.clone().addScaledVector(dir, d) }
}
/**
 * the whole house is an L 11.6 m along each arm, seen across its corner (about 16.5 m tip to tip on screen); the
 * living room is about 6 m across from its corner, a wing about 5 m
 */
function frameViews() {
  views.set('whole', framed(room.view, 8.6))
  for (const [id, v] of room.rooms) views.set(id, framed(id === 'living' ? withTree(v) : v, id === 'living' ? 3.0 : 2.6))
}
/** the middle of the Christmas tree (task 56): Blender (5.95, 3.85), 0.7 m up */
const TREE_MIDDLE = new Vector3(5.95, 0.7, -3.85)
/**
 * The living room's view turns half way to the Christmas tree and steps back a tenth, so the whole tree, its skirt
 * and presents are in the picture above the room buttons, with the fire still in view.
 */
function withTree(v: View): View {
  const look = v.look.clone().lerp(TREE_MIDDLE, 0.5)
  return { look, pos: look.clone().addScaledVector(v.pos.clone().sub(v.look), 1.1) }
}

/** Look-around limits around a view: a gentle orbit, as in the island's close-ups. */
function limitsFor(v: View, wide: boolean) {
  const off = v.pos.clone().sub(v.look)
  const az = Math.atan2(off.x, off.z)
  const polar = Math.acos(MathUtils.clamp(off.y / off.length(), -1, 1))
  const d = off.length()
  const swing = wide ? 0.55 : 0.4
  Object.assign(controls, {
    minAzimuthAngle: az - swing, maxAzimuthAngle: az + swing,
    minPolarAngle: Math.max(0.2, polar - (wide ? 0.32 : 0.3)), maxPolarAngle: Math.min(Math.PI / 2 + 0.05, polar + 0.22),
    minDistance: wide ? Math.min(4.5, d * 0.6) : d * 0.55, maxDistance: wide ? d * 1.15 : d * 1.5,
  })
}

// ------------------------------------------------------------------------------------------------ camera

let viewFlight: gsap.core.Timeline | undefined
function fly(v: View, wide: boolean, done?: () => void) {
  viewFlight?.kill()
  flying = true
  controls.enabled = false
  // drop the old limits first, or the controls clamp the flight
  Object.assign(controls, { minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity, minPolarAngle: 0, maxPolarAngle: Math.PI, minDistance: 0, maxDistance: Infinity })
  const end = () => {
    viewFlight = undefined
    flying = false
    limitsFor(v, wide)
    controls.enabled = true
    done?.()
  }
  if (calm) { camera.position.copy(v.pos); controls.target.copy(v.look); controls.update(); end(); return }
  const tl = viewFlight = gsap.timeline({ onComplete: end })
  tl.to(camera.position, { x: v.pos.x, y: v.pos.y, z: v.pos.z, duration: 1.4, ease: 'power2.inOut' }, 0)
  tl.to(controls.target, { x: v.look.x, y: v.look.y, z: v.look.z, duration: 1.4, ease: 'power2.inOut' }, 0)
}

// ------------------------------------------------------------------------------------------------ things

const card = $('#card'), cardTitle = $('#card-title'), cardBody = $('#card-body')

// While a card is open the picture slides over to make room for it (left of a side card, above a bottom sheet),
// so the thing you clicked stays in view: a shift of the camera's view window, in CSS pixels.
const shift = { x: 0, y: 0 }
function slide(on: boolean) {
  const r = card.getBoundingClientRect()
  // an open book's page sits beside the card (over it on a narrow screen, where it takes no more room)
  const page = card.querySelector<HTMLElement>('.book-page:not([hidden])')
  const wide = r.width + (page && page.offsetLeft < 0 ? -page.offsetLeft : 0)
  const side = innerWidth > 640
  const left = cabinetCatalog ? 0 : fireside?.desktopWidth() ?? 0
  const x = side ? ((on ? wide + 24 : 0) - (left ? left + 24 : 0)) / 2 : 0
  const y = cabinetCatalog && innerWidth <= 850 ? innerHeight * 0.19 : on && !side ? (r.height + 16) / 2 : 0
  if (calm) Object.assign(shift, { x, y })
  else gsap.to(shift, { x, y, duration: 0.8, ease: 'power2.inOut', overwrite: true })
}
function applyShift() {
  if (Math.abs(shift.x) + Math.abs(shift.y) < 0.5) { if (camera.view?.enabled) camera.clearViewOffset(); return }
  camera.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight)
}

let cardCleanup: (() => void) | null = null
let bookshelf: Bookshelf | null = null
let cardOpener: HTMLButtonElement | undefined
let fireside: ReturnType<typeof mountFireside> | undefined

new ResizeObserver(() => {
  if (!card.hidden && (card.dataset.thing === 'lifting' || card.dataset.thing === 'fragrances')) slide(true)
}).observe(card)

function openCard(id: ThingId, html: string) {
  fireside?.closeMobile()
  cardCleanup?.()
  cardCleanup = null
  cardTitle.textContent = things[id].title
  // the lifting journal leads with its own heading (task 54): no card title, but the card keeps a name
  const journal = id === 'lifting'
  cardTitle.hidden = journal
  if (journal) { card.removeAttribute('aria-labelledby'); card.setAttribute('aria-label', liftingJournal.label) }
  else { card.removeAttribute('aria-label'); card.setAttribute('aria-labelledby', 'card-title') }
  cardBody.innerHTML = html
  card.hidden = false
  card.dataset.thing = id
  card.classList.toggle('lifting-open', id === 'lifting')
  requestAnimationFrame(() => { card.classList.add('open'); updateRadioDock(); slide(true) })
}

function closeCard(restoreFocus = true) {
  cardCleanup?.()
  cardCleanup = null
  card.classList.remove('open')
  card.hidden = true
  cabinetCatalog?.destroy()
  cabinetCatalog = undefined
  $('.fragrance-mount')?.remove()
  document.body.classList.remove('fragrance-focus')
  cabinet?.select(null)
  updateRadioDock()
  slide(false)
  if (restoreFocus) cardOpener?.focus({ preventScroll: true })
  cardOpener = undefined
}

/** Back from a close-up to where you were: the whole house, or the room the thing is in. */
function unfocus() {
  if (!focused) return
  if (place !== 'whole') place = room.things.get(focused)?.room ?? place
  focused = null
  showPlace()
  fly(viewOf(place), true)
}
function release() {
  if (wasFragranceFocus) { wasFragranceFocus = false; sound.closet(false) }
  closeCard()
  unfocus()
}

/** Into a room (or back out to the whole house). */
function goTo(p: Place) {
  if (!room || (p !== 'whole' && !views.has(p))) return
  if (wasFragranceFocus) { wasFragranceFocus = false; sound.closet(false) }
  if (!card.hidden || cabinetCatalog) closeCard(false)
  focused = null
  place = p
  clearHover()
  showPlace()
  fly(viewOf(p), true)
}

function renderDiscoveriesCard() {
  const { count, total, items } = readDiscoveries()
  cardTitle.hidden = false
  card.removeAttribute('aria-label')
  card.setAttribute('aria-labelledby', 'card-title')
  card.classList.remove('lifting-open')
  cardTitle.textContent = `Secrets (${count} / ${total})`
  cardBody.innerHTML = `<p>Little things tucked away around the cottage and island:</p>
    <ul class="disc-list">${items.map((i) => `<li class="${i.found ? 'found' : ''}"><span aria-hidden="true">${i.found ? '✓' : '○'}</span><strong>${esc(i.label)}</strong><span>${esc(i.found ? (i.detail ?? i.where) : i.where)}</span></li>`).join('')}</ul>`
}

function openDiscoveriesCard() {
  if (cabinetCatalog) closeCard(false)
  cardCleanup?.()
  cardCleanup = null
  if (wasFragranceFocus) { wasFragranceFocus = false; sound.closet(false) }
  unfocus()
  renderDiscoveriesCard()
  card.hidden = false
  card.dataset.thing = 'discoveries'
  requestAnimationFrame(() => { card.classList.add('open'); updateRadioDock(); slide(true) })
  // opened from the ☰ menu: focus follows into the card, and returns to ☰ when it closes
  cardOpener = $('#cottage-menu-btn')
  closeButton.focus({ preventScroll: true })
}
addEventListener('island-records-changed', () => {
  if (!card.hidden && card.dataset.thing === 'discoveries') renderDiscoveriesCard()
})

/** How much of each thing (metres either side of its centre) a close-up keeps on screen when the screen is narrow. */
const FOCUS_HALF_WIDTH: Partial<Record<ThingId, number>> = {
  fragrances: 1.0, lifting: 1.25, fire: 0.75, chair: 0.8, books: 1.5, window: 0.7, door: 0.7, records: 0.5, desk: 0.95, cat: 0.4,
  kitchen: 1.0,
}
function focusOn(id: ThingId, then?: () => void) {
  const v = room.focus.get(id)
  if (!v || focused === id) { then?.(); return }
  focused = id
  showPlace()
  fly(framed(v, FOCUS_HALF_WIDTH[id] ?? 0.6), false, then)
}

function cardFor(id: ThingId): string {
  switch (id) {
    case 'fire': return `<p>${esc(words.fire)}</p><button class="act" data-act="poke">Poke it again</button>`
    case 'kitchen': return `<p>${esc(words.kitchen.note)}</p><button class="act" data-act="kettle">${esc(words.kitchen.kettle)}</button>`
    case 'chair': return `<p>${esc(words.chair)}</p>`
    // the shelf mounts itself (task 77): the saved books, and the admin's editor
    case 'books': return ''
    case 'window': {
      const n = dayNight.isNight, w = saved.sky
      const text = w === 'clear' ? (n ? words.window.night : words.window.day) : words.window[w]
      return `<p>${esc(text)}</p>
        <div class="choices" role="group" aria-label="The weather">${WEATHERS.map((k) => `<button type="button" class="choice" data-weather="${k}" aria-pressed="${k === w}">${esc(words.weather[k])}</button>`).join('')}</div>
        <button class="act" data-act="time">${n ? 'Let the morning in' : 'Wait for nightfall'}</button>`
    }
    case 'records': {
      return `<p>${esc(words.records)}</p>
        <p class="now">${radio.playing ? '♪ playing' : 'on the platter'}: <strong>${esc(radio.current.title)}</strong></p>
        <div class="acts"><button class="act" data-act="record">${radio.playing ? 'Lift the needle' : 'Drop the needle'}</button>
        <button class="act soft" data-act="next-record">Next station</button></div>
        <label class="radio-ambience"><input type="checkbox" data-ambience ${saved.ambience ? 'checked' : ''}> Fire &amp; weather sounds</label>
        <label class="radio-ambience"><input type="checkbox" data-chat-sound ${saved.chatSound ? 'checked' : ''}> Chat notification sound</label>`
    }
    case 'lifting':
      return ''
    case 'desk': {
      const { note, linksLead, links } = words.desk
      return `<p>${esc(note)}</p><p class="muted">${esc(linksLead)}</p>
        <div class="acts">${links.map((l) => `<a class="act soft" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}</div>`
    }
    default: return ''
  }
}

/** Unlock audio on the first trusted gesture and respect the saved station and pause. */
function startSound() {
  sound.start()
  radio.onGesture()
}

function updateRadioDock() {
  radioDock.setVisible(document.body.classList.contains('ready') && !cabinetCatalog
    && (card.hidden === true || innerWidth > 640))
}

function activate(id: ThingId, opener?: HTMLButtonElement) {
  if (!enabled(id)) return
  startSound()
  sound.click()
  if (id === 'door') { leave(); return }
  if (id === 'cat') {
    if (wasFragranceFocus) { wasFragranceFocus = false; sound.closet(false) }
    if (focused === 'cat') purr()
    else { if (focused) closeCard(false); focusOn('cat', purr) }
    return
  }
  if (id === 'fire') { fire.stir(); sound.poke() }
  if (id === 'kitchen') boil()
  if (id === 'records' && focused === 'records') { toggleRecord(); return }
  if (id === 'fragrances' || id === 'lifting') markDiscovered(id)
  if (wasFragranceFocus && id !== 'fragrances') { wasFragranceFocus = false; sound.closet(false) }
  if (id === 'fragrances' && !wasFragranceFocus) {
    wasFragranceFocus = true
    clearHover()
    sound.closet(true)
  }
  if (focused && focused !== id) closeCard(false)
  focusOn(id, () => {
    if (focused !== id) return
    if (id === 'fragrances') {
      fireside?.closeMobile()
      const root = document.createElement('div')
      root.className = 'fragrance-mount'
      document.body.append(root)
      document.body.classList.add('fragrance-focus')
      cabinetCatalog = mountFragranceCatalog(root, { selectedId: rememberedBottle, onSelect: selectBottle, onHover: id => cabinet.hover(id), onClose: release })
      cardOpener = opener
      selectBottle(cabinetCatalog.selectedId)
      updateRadioDock()
      slide(false)
      return
    }
    openCard(id, cardFor(id))
    if (opener && id === 'lifting') {
      cardOpener = opener
      $('#card-close').focus({ preventScroll: true })
    }
    // the guestbook chat left the laptop in task 55; it gets its own column on the left in task 60
    if (id === 'lifting') cardCleanup = mountLiftingCard(cardBody)
    if (id === 'books') {
      bookshelf = mountBookshelf(card, cardBody, words.books, words.shelfEmpty, () => slide(true))
      cardCleanup = () => { bookshelf?.destroy(); bookshelf = null }
    }
  })
}

/** The kettle goes on: it hisses and sings for about four seconds, steam pouring from its spout. */
function boil() {
  if (G.uTime.value < steamUntil - 1) return
  steamUntil = G.uTime.value + 4.6
  sound.kettle()
}

function toggleRecord() { if (radio.playing) radio.pause(); else radio.play() }
function nextRecord() { radio.next() }
radio.addEventListener('change', () => {
  showSound()
  if (card.dataset.thing === 'records' && !card.hidden) refreshCard('records')
})

/** The weather outside: the sound now, the picture over ~2 s (in `frame`), remembered. */
function setWeather(w: Weather) {
  saved.sky = w
  save()
  sound.setWeather(w)
  showWeather()
  if (card.dataset.thing === 'window' && !card.hidden) refreshCard('window')
}
/** Re-render an open card in place (keeping focus on the button that was pressed). */
function refreshCard(id: ThingId) {
  const f = document.activeElement as HTMLElement | null
  const key = f?.dataset.act ?? f?.dataset.weather
  cardBody.innerHTML = cardFor(id)
  if (key) cardBody.querySelector<HTMLElement>(`[data-act="${key}"], [data-weather="${key}"]`)?.focus()
}

function purr() {
  cat?.pet()
  sound.purr()
  const p = (cat?.headAt(new Vector3()) ?? room.purr.clone()).project(camera)
  const x = (p.x * 0.5 + 0.5) * innerWidth, y = (-p.y * 0.5 + 0.5) * innerHeight
  for (let i = 0; i < 4; i++) {
    const h = document.createElement('span')
    h.className = 'heart'
    h.textContent = '♥'
    h.style.left = `${x + (Math.random() - 0.5) * 40}px`
    h.style.top = `${y}px`
    h.style.animationDelay = `${i * 0.18}s`
    document.body.append(h)
    setTimeout(() => h.remove(), 2400)
  }
}

let leaving = false
let restoreTimer = 0
function restoreCottage() {
  clearTimeout(restoreTimer)
  if (!leaving) return
  leaving = false
  document.body.classList.remove('leaving')
  radio.restore()
}
function leave() {
  if (leaving) return
  leaving = true
  document.body.classList.add('leaving')
  radio.stop()
  window.setTimeout(() => { location.href = '/?from=cottage#/about' }, calm ? 0 : 500)
  // If the navigation is stopped or fails, make the room usable again.
  restoreTimer = window.setTimeout(restoreCottage, 8000)
}
// A page restored from the back-forward cache must not stay hidden behind the exit veil.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) restoreCottage()
})

function selectBottle(id: number) {
  const fragrance = fragrances.find(item => item.id === id)
  if (!fragrance) return
  cabinet.select(id)
  rememberedBottle = id
  announce(`Selected ${fragrance.name} by ${fragrance.house}`)
}

card.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest('[data-act]')?.getAttribute('data-act')
  if (act === 'poke') { fire.stir(); sound.poke() }
  else if (act === 'kettle') boil()
  else if (act === 'record') toggleRecord()
  else if (act === 'next-record') nextRecord()
  const w = (e.target as HTMLElement).closest<HTMLElement>('[data-weather]')?.dataset.weather as Weather | undefined
  if (w) setWeather(w)
  else if (act === 'time') { dayNight.toggle(); showTime(); openCard('window', cardFor('window')) }
})
const closeButton = $('#card-close')
closeButton.addEventListener('click', release)
// Escape steps back one level at a time (task 53): the bottle viewer; a close-up or card back to its room; a room back
// to the whole cottage. The ☰ menu, the account panel and the forum's note close themselves first, and a text field
// only lets go of the focus, so a second Escape steps back.
const announcer = $('#cottage-announce')
function announce(text: string) {
  announcer.textContent = ''
  requestAnimationFrame(() => { announcer.textContent = text })
}
const placeName = (p: Place) => (p === 'whole' ? wholeWords.name : roomWords[p].name)
const overlayOpen = () => cottageMenuOpen() || wipNoteOpen() ||
  !!document.querySelector('#cottage-account-root .island-profile-panel:not([hidden]), .viewer:not([hidden])')
addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return
  const directions = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const
  const direction = directions[e.key as keyof typeof directions]
  if (direction && cabinetCatalog && !(e.target as HTMLElement | null)?.closest('.fragrance-mount')) {
    const next = cabinet.neighbour(cabinetCatalog.selectedId, direction)
    if (next) { e.preventDefault(); cabinetCatalog.select(Number(next)) }
    return
  }
  if (e.key !== 'Escape') return
  if (overlayOpen()) return
  // the admin's editors (task 77) take their own Escape: it cancels the edit, not the card
  if ((e.target as HTMLElement | null)?.closest?.('[data-book-form], [data-bottle-form]')) return
  const field = (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]')
  if (field instanceof HTMLElement) { e.preventDefault(); field.blur(); return }
  if (fireside?.closeMobile()) { e.preventDefault(); return }
  // an open book goes back on the shelf before the shelf closes
  if (bookshelf?.closeBook()) { e.preventDefault(); return }
  // one flight at a time: a press mid-flight waits for the landing
  if (flying) return
  if (!card.hidden || focused) {
    e.preventDefault()
    release()
    announce(placeName(place))
  } else if (place !== 'whole') {
    e.preventDefault()
    goTo('whole')
    announce(placeName('whole'))
  }
}, { capture: true })

// ------------------------------------------------------------------------------------------------ pointer

const ray = new Raycaster()
const ndc = new Vector2()
let pointerIn = false, moved = false, touch = false
let downAt: { x: number; y: number } | null = null
const label = $('#label')

function clearHover() {
  room?.hover(null)
  cabinet?.hover(null)
  hovered = null
  hoveredBottle = undefined
  hoveredRoom = null
  canvas.style.cursor = ''
  label.hidden = true
}

function pick() {
  ray.setFromCamera(ndc, camera)
  return ray.intersectObjects(room.surfaces, false)[0]
}

/**
 * The room a click on this surface would step into: through the timber frame between two rooms (to whichever you're
 * not in), or (with nothing focused) any part of another room, so from the whole house a click on a room goes in and
 * from a room a click on the next one, seen past the posts, goes on.
 */
function roomVia(hit: ReturnType<typeof pick> | undefined): RoomId | null {
  if (!hit || focused) return null
  const via = hit.object.userData.passage as string | undefined
  const ends = via ? room.passages.get(via)?.rooms : undefined
  const to = ends && place === ends[0] ? ends[1] : ends && place === ends[1] ? ends[0] : roomAt(hit.point)
  return to && to !== place && views.has(to) ? to : null
}

canvas.addEventListener('pointermove', (e) => {
  touch = e.pointerType === 'touch'
  if (touch) return
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
  pointerIn = moved = true
  label.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`
})
canvas.addEventListener('pointerleave', () => { pointerIn = false; moved = true })
canvas.addEventListener('pointerdown', (e) => {
  downAt = { x: e.clientX, y: e.clientY }
  touch = e.pointerType === 'touch'
  startSound()
  hideHint()
})
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || !room || flying) return
  const far = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6
  downAt = null
  if (far) return
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
  const hit = pick()
  const data = hit?.object.userData
  const id = data?.hotspot as ThingId | undefined
  const via = roomVia(hit)
  if (focused === 'fragrances' && data?.bottleSlot) cabinetCatalog?.select(Number(data.bottleSlot))
  else if (id) {
    if (id !== 'fragrances' || focused !== id) activate(id)
  }
  else if (focused) release()
  else if (via) { sound.click(); goTo(via) }
})
controls.addEventListener('start', () => { document.body.classList.add('grabbing'); hideHint() })
controls.addEventListener('end', () => document.body.classList.remove('grabbing'))

function updateHover() {
  if (!moved || touch) return
  moved = false
  const hit = pointerIn && !flying ? pick() : undefined
  const data = hit?.object.userData
  const bottle = focused === 'fragrances' && data?.bottleSlot ? room.bottles.get(data.bottleSlot) : undefined
  const id = data?.hotspot === 'fragrances' && focused === 'fragrances' && !bottle
    ? null : (data?.hotspot as ThingId | undefined) ?? null
  // the frames between rooms don't light up or label themselves (task 55): only a room's floor and walls do
  const to = id || data?.passage ? null : roomVia(hit)
  if (id === hovered && bottle?.slot === hoveredBottle && to === hoveredRoom) return
  hovered = id
  hoveredBottle = bottle?.slot
  hoveredRoom = to
  // a bottle carries the cabinet's hotspot, so inside the cabinet it lights alone (task 73): the cabinet stays dark
  room.hover(bottle ? null : id)
  cabinet.hover(bottle?.slot ?? null)
  canvas.style.cursor = id || to ? 'pointer' : ''
  if (id || to) {
    label.textContent = bottle ? bottle.label
      : id ? things[id].label : roomWords[to!].enter
    label.hidden = false
    sound.hover()
  } else label.hidden = true
}

// the room buttons: the whole house and each room (the same as clicking into one, and easy on a touch screen)
const roomNav = $('#rooms')
roomNav.innerHTML = [['whole', '<span class="rn-wide">whole </span>cottage'] as const, ...ROOM_IDS.map((id) => [id, esc(roomWords[id].name)] as const)]
  .map(([id, html]) => `<button type="button" data-room="${id}" aria-pressed="false">${html}</button>`).join('')
roomNav.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-room]')
  if (!button || !room) return
  startSound()
  sound.click()
  goTo(button.dataset.room as Place)
})
function showPlace() {
  for (const b of roomNav.querySelectorAll<HTMLButtonElement>('button[data-room]')) {
    b.setAttribute('aria-pressed', String(!focused && b.dataset.room === place))
  }
}

// keyboard and screen readers: every thing is a button too
const list = $('#things')
list.innerHTML = ORDER.filter(enabled).map((id) => `<button type="button" data-thing="${id}">${esc(things[id].label)}</button>`).join('')
list.addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-thing]')
  if (button && room) activate(button.dataset.thing as ThingId, button)
})

// ------------------------------------------------------------------------------------------------ HUD

const timeBtn = $('#time'), soundBtn = $('#sound'), weatherBtn = $('#weather')
const showWeather = () => {
  const w = saved.sky
  weatherBtn.dataset.weather = w
  weatherBtn.setAttribute('aria-label', `Weather: ${words.weather[w].toLowerCase()}. Change it`)
}
weatherBtn.addEventListener('click', () => { startSound(); setWeather(WEATHERS[(WEATHERS.indexOf(saved.sky) + 1) % WEATHERS.length]) })
showWeather()
const showTime = () => { const n = dayNight.isNight; timeBtn.textContent = n ? '☀' : '☾'; timeBtn.setAttribute('aria-label', n ? 'Let the morning in' : 'Wait for nightfall') }
const showSound = () => { soundBtn.classList.toggle('off', sound.muted); soundBtn.setAttribute('aria-pressed', String(!sound.muted)) }
timeBtn.addEventListener('click', () => {
  dayNight.toggle(); showTime()
  if (card.dataset.thing === 'window' && !card.hidden) openCard('window', cardFor('window'))
})
soundBtn.addEventListener('click', () => { sound.toggle(); showSound(); radio.setVolumes(); radio.onGesture(); radioDock.refresh() })
card.addEventListener('change', event => {
  const input = event.target as HTMLInputElement
  if (input.matches('[data-ambience]')) { saved.ambience = input.checked; sound.setAmbience(input.checked); save() }
  if (input.matches('[data-chat-sound]')) { saved.chatSound = input.checked; save(); fireside?.syncSound() }
})
showTime(); showSound()
$('#back').addEventListener('click', (e) => { e.preventDefault(); leave() })
let hinted = false
function hideHint() { if (!hinted) { hinted = true; $('#hint').classList.add('gone') } }
if (matchMedia('(pointer: coarse)').matches) $('#hint').textContent = 'drag to look around · tap a room or anything in it'

// ------------------------------------------------------------------------------------------------ loop

function resize() {
  camera.aspect = innerWidth / innerHeight
  camera.fov = camera.aspect < 0.8 ? 44 : 32
  camera.updateProjectionMatrix()
  dpr = pixelRatioCap(q)
  renderer.setPixelRatio(dpr)
  renderer.setSize(innerWidth, innerHeight)
  composer.setSize(innerWidth, innerHeight)
  fire?.resize()
  tree?.resize(innerHeight * dpr)
  snowfall?.resize(innerHeight * dpr)
  for (const p of [smoke, steam]) p?.resize(innerHeight * dpr)
  if (room) {
    frameViews()
    const v = viewOf(place)
    if (!focused && !flying) { camera.position.copy(v.pos); controls.target.copy(v.look); limitsFor(v, true) }
  }
}
addEventListener('resize', resize)
document.addEventListener('visibilitychange', () => { paused = document.hidden; if (!paused) timer.reset() })
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); paused = true
  $('#notice').hidden = false
})

function frame(now: number) {
  requestAnimationFrame(frame)
  if (paused) return
  timer.update(now)
  const dt = Math.min(timer.getDelta(), 0.1)
  G.uTime.value += dt
  dayNight.update()
  sound.update(fireLevel.value)
  fire.update(dt, camera)
  cat?.update(dt)
  tree?.update(dt)
  if (steam) {
    // the steam builds as the kettle heats, pours while it sings, and thins away after
    const boiling = G.uTime.value < steamUntil ? 1 : 0
    steam.amount.value += (boiling - steam.amount.value) * Math.min(1, dt * (boiling ? 1.4 : 0.9))
  }
  if (room.record && radio.playing) room.record.rotation.y -= dt * 3.49
  const doorTarget = focused === 'fragrances' ? 1 : 0
  closetOpen += (doorTarget - closetOpen) * (calm ? 1 : Math.min(1, dt * 6.5))
  cabinet.group.visible = closetOpen > 0.025
  if (cabinet.group.visible) cabinet.update(dt, G.uTime.value, calm)
  // the left door hangs on the cabinet's -z edge, the right on its +z edge: both swing out into the room
  if (room.closetDoors.left) room.closetDoors.left.rotation.y = closetOpen * 1.98
  if (room.closetDoors.right) room.closetDoors.right.rotation.y = -closetOpen * 1.98
  // the weather eases in and out over about two seconds
  const k = calm ? 1 : Math.min(1, dt * 1.6)
  weather.uRain.value += ((saved.sky === 'rain' ? 1 : 0) - weather.uRain.value) * k
  weather.uSnow.value += ((saved.sky === 'snow' ? 1 : 0) - weather.uSnow.value) * k
  updateHover()
  applyShift()
  controls.update(dt)
  composer.render(dt)
}

resize()
load().then(() => {
  // the intro: ease in from a little further back (or just be there)
  const v = viewOf(place)
  const from = v.pos.clone().sub(v.look).multiplyScalar(1.18).add(v.look).add(new Vector3(0, 0.5, 0))
  if (!calm) { camera.position.copy(from); fly(v, true) } else controls.enabled = true
  $('#veil').classList.add('gone')
  document.body.classList.add('ready')
  updateRadioDock()
  // the radio starts as the room shows (if the browser allows sound; if not, the first click or key starts it)
  radio.enter()
  const unlock = (event: Event) => {
    if (!event.isTrusted || (event.target as HTMLElement | null)?.closest?.('.music-dock')) return
    startSound()
    document.removeEventListener('pointerdown', unlock)
    document.removeEventListener('keydown', unlock)
  }
  document.addEventListener('pointerdown', unlock)
  document.addEventListener('keydown', unlock)
  mountCottageSiteMenu({
    onLeave: () => { startSound(); sound.click(); leave() },
    onSecrets: () => { startSound(); sound.click(); openDiscoveriesCard() },
  })
  timer.reset()
  requestAnimationFrame(frame)
  void loadTree()
  // a link can open a card straight away (the account page's admin links, task 77): /cottage/?open=books
  const opening = new URLSearchParams(location.search).get('open') as ThingId | null
  if (opening && opening !== 'door' && Object.hasOwn(things, opening) && enabled(opening)) window.setTimeout(() => activate(opening), calm ? 0 : 900)
  // the rest of the light maps once the intro has flown (no upload in the middle of it)
  window.setTimeout(() => { void fillInMaps().then(() => { mapsDone = true }) }, calm ? 200 : 1600)
  window.setTimeout(() => {
    const chat = document.createElement('div')
    document.body.append(chat)
    const reframe = () => {
      slide(!card.hidden)
      if (room && !focused && !flying) {
        frameViews()
        fly(viewOf(place), true)
      }
    }
    fireside = mountFireside(chat, reframe, () => {
      if (saved.chatSound) sound.chatTick()
    }, {
      get: () => saved.chatSound,
      set: (on) => { saved.chatSound = on; save(); if (on) { startSound(); sound.chatTick() } },
    })
    reframe()
  }, calm ? 0 : 1800)
}).catch((e) => {
  console.error('[cottage]', e)
  $('#veil-text').textContent = "The cottage couldn't load here."
  $('#notice').hidden = false
})

// for the QA script and the console
;(window as any).cottage = {
  get room() { return room }, get cabinet() { return cabinet }, radio, get cat() { return cat }, get tree() { return tree }, get place() { return place }, get flying() { return flying },
  get mapsDone() { return mapsDone }, camera, controls, renderer, activate, release, goTo, dayNight, sound,
  /** what the pointer would light and say at (x, y) in CSS pixels, worked out now rather than on the next frame */
  hoverAt(x: number, y: number) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1)
    pointerIn = moved = true
    touch = false
    updateHover()
    return { thing: hovered, room: hoveredRoom, label: label.hidden ? null : label.textContent, cursor: canvas.style.cursor }
  },
}

/**
 * Admin-editable copy overrides (`sites/{ns}/config/copy` + `copyHistory`).
 *
 * Reads go through one masked Firestore REST list GET (returns 200 even when the doc does not exist yet)
 * and cache in `localStorage` with a version so revisits show edited words immediately with zero Firebase SDK.
 * Saves dynamically import `firebase/firestore` and re-read both docs before committing via `writeBatch`.
 */
import {
  about, chess, contact, creative, elsewhere, extraLabels, labels, liftingJournal, mapLabels, menuWords, panelWords, professional, projects, site,
} from '../content'

export const COPY_CACHE_KEY = 'ms-copy-v1'
export const COPY_HISTORY_LIMIT = 20
export const COPY_MAX_KEYS = 500
const GLOBAL_MAX_LEN = 2000
const KEY_RE = /^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_-]+){1,6}$/
const BANNED_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype'])

const SKIP_KEYS = new Set([
  'href', 'src', 'thumb', 'large', 'headshot', 'image', 'screenshots', 'source', 'id', 'song', 'spotify',
  'channel', 'url', 'fragranticaUrl', 'profileUrl', 'date', 'placeholder', 'photos', 'books', 'collection',
  'stations', 'recordNames', 'address', 'details', 'exif', 'showHevyFlaggedPrs', 'short', 'contactPhone', 'projectMedia',
])
const PROSE_KEY_RE = /(?:^|\.)(?:intro|paragraphs\.\d+|blurb|note|line|musicNote|diaryNote|fire|chair|shelfEmpty|records|guide|pendingNotice|fireside\.empty|fishingLead|pitch|summary|noWebglBody|description|prodevDescription|portfolioDescription|window\.[a-z]+)$/

export interface CopyEntry {
  key: string
  group: string
  original: string
  maxLen: number
  multiline: boolean
  target: Record<string, unknown>
  prop: string
}

export interface CopyHistoryItem {
  value: string | null
  at: number
}

export type CopyHistoryMap = Record<string, CopyHistoryItem[]>
export interface CopySnapshot {
  version: number
  copy: Record<string, string>
}

interface CachePayload {
  schema: 1
  version: number
  copy: Record<string, string>
  savedAt: number
}

// ------------------------------------------------------------------ escaping & inline formatting
export const escCopy = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function isSafeCopyUrl(raw: string): boolean {
  const url = raw.trim()
  if (!url || /[\u0000-\u001f\u007f\s]/.test(url)) return false
  if (url.startsWith('/') && !url.startsWith('//')) return true
  if (url.startsWith('#')) return true
  if (/^mailto:[^\s<>"]+@[^\s<>"]+\.[^\s<>"]+$/i.test(url)) return true
  try {
    const parsed = new URL(url)
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password
  } catch {
    return false
  }
}

const INLINE_RE = /\[([^\]\n]{1,160})\]\(([^()\n]{1,500})\)|\*\*([^*\n]{1,400})\*\*|\*([^*\n]{1,400})\*/g

function escWithBreaks(s: string, multiline: boolean): string {
  const escaped = escCopy(s)
  return multiline ? escaped.replace(/\n/g, '<br />') : escaped
}

/**
 * Renders plain text with sanitized inline formatting: `[label](safeUrl)`, `**bold**`, `*italic*`.
 * Every literal segment is HTML-escaped so raw HTML and script tags render as harmless text.
 */
export function formatCopyInline(raw: string, multiline = false): string {
  INLINE_RE.lastIndex = 0
  let out = ''
  let last = 0
  let m: RegExpExecArray | null
  while ((m = INLINE_RE.exec(raw)) !== null) {
    if (m.index > last) out += escWithBreaks(raw.slice(last, m.index), multiline)
    if (m[1] !== undefined && m[2] !== undefined) {
      const href = m[2].trim()
      if (isSafeCopyUrl(href)) {
        const ext = /^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ''
        out += `<a href="${escCopy(href)}"${ext}>${escCopy(m[1])}</a>`
      } else {
        out += escCopy(m[0])
      }
    } else if (m[3] !== undefined) {
      out += `<strong>${escCopy(m[3])}</strong>`
    } else if (m[4] !== undefined) {
      out += `<em>${escCopy(m[4])}</em>`
    }
    last = INLINE_RE.lastIndex
  }
  if (last < raw.length) out += escWithBreaks(raw.slice(last), multiline)
  return out
}

/** Strips inline formatting markers for plain-text contexts (labels, aria-label, SVG text, tooltips). */
export function stripCopyMarkdown(raw: string): string {
  INLINE_RE.lastIndex = 0
  return raw.replace(INLINE_RE, (full, label?: string, href?: string, bold?: string, italic?: string) => {
    if (label !== undefined && href !== undefined) return isSafeCopyUrl(href) ? label : full
    return bold ?? italic ?? full
  })
}

export const isValidCopyKey = (key: string): boolean =>
  KEY_RE.test(key) && !key.split('.').some((seg) => BANNED_SEGMENTS.has(seg))

export function cleanCopyValue(raw: string, multiline: boolean, maxLen: number): string {
  const normalized = raw.replace(/\r\n?/g, '\n')
  const trimmed = multiline
    ? normalized.replace(/\n{3,}/g, '\n\n').trim()
    : normalized.replace(/\n+/g, ' ').trim()
  return trimmed.slice(0, maxLen)
}

function cleanCopyMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return out
  let count = 0
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= COPY_MAX_KEYS || !isValidCopyKey(key) || typeof val !== 'string') continue
    const entry = registry.get(key)
    const maxLen = entry?.maxLen ?? GLOBAL_MAX_LEN
    const cleaned = val.replace(/\r\n?/g, '\n').slice(0, maxLen)
    out[key] = cleaned
    count++
  }
  return out
}

function cleanHistoryMap(raw: unknown): CopyHistoryMap {
  const out: CopyHistoryMap = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [key, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidCopyKey(key) || !Array.isArray(list)) continue
    const items: CopyHistoryItem[] = []
    for (const row of list) {
      if (!row || typeof row !== 'object') continue
      const r = row as { value?: unknown; at?: unknown }
      const val = r.value === null ? null : typeof r.value === 'string' ? r.value.slice(0, GLOBAL_MAX_LEN) : undefined
      if (val === undefined) continue
      const at = typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : 0
      items.push({ value: val, at })
      if (items.length >= COPY_HISTORY_LIMIT) break
    }
    if (items.length) out[key] = items
  }
  return out
}

// ------------------------------------------------------------------ registry state
const registry = new Map<string, CopyEntry>()
const registeredRoots = new Set<string>()
let islandRegistered = false
let overrides: Record<string, string> = {}
let copyVersion = 0
let cacheApplied = false
const listeners = new Set<() => void>()

function maxLenFor(key: string, original: string, multiline: boolean): number {
  if (multiline) return Math.max(800, Math.min(GLOBAL_MAX_LEN, original.length * 4))
  return Math.max(120, Math.min(300, key.endsWith('.year') ? 40 : original.length * 3))
}

function walkCopy(
  prefix: string,
  node: unknown,
  group: string,
  skipKeys: Set<string> | undefined,
  onlyKeys: Set<string> | undefined,
) {
  if (!node || typeof node !== 'object') return
  const entries = Array.isArray(node)
    ? node.map((v, i) => [String(i), v] as const)
    : Object.entries(node as Record<string, unknown>)
  for (const [k, v] of entries) {
    if (onlyKeys && !onlyKeys.has(k)) continue
    if (SKIP_KEYS.has(k) || skipKeys?.has(k) || BANNED_SEGMENTS.has(k)) continue
    const path = `${prefix}.${k}`
    if (typeof v === 'string') {
      if (!isValidCopyKey(path) || registry.has(path)) continue
      const multiline = PROSE_KEY_RE.test(path) || v.length > 140
      registry.set(path, {
        key: path,
        group,
        original: v,
        maxLen: maxLenFor(path, v, multiline),
        multiline,
        target: node as Record<string, unknown>,
        prop: k,
      })
    } else if (v && typeof v === 'object') {
      walkCopy(path, v, group, skipKeys, undefined)
    }
  }
}

export function registerCopyRoot(
  prefix: string,
  root: unknown,
  opts: { group: string; skipKeys?: readonly string[]; onlyKeys?: readonly string[] },
) {
  if (registeredRoots.has(prefix)) return
  registeredRoots.add(prefix)
  walkCopy(
    prefix,
    root,
    opts.group,
    opts.skipKeys ? new Set(opts.skipKeys) : undefined,
    opts.onlyKeys ? new Set(opts.onlyKeys) : undefined,
  )
  applyToTargets()
}

export function registerIslandCopy() {
  if (islandRegistered) return
  islandRegistered = true
  registerCopyRoot('site', site, { group: 'Site' })
  registerCopyRoot('about', about, { group: 'About' })
  registerCopyRoot('projects', projects, { group: 'Projects' })
  registerCopyRoot('chess', chess, { group: 'Chess' })
  registerCopyRoot('contact', contact, { group: 'Contact' })
  registerCopyRoot('creative', creative, { group: 'Creative Grove' })
  registerCopyRoot('elsewhere', elsewhere, { group: 'Elsewhere' })
  registerCopyRoot('liftingJournal', liftingJournal, { group: 'Lifting log' })
  registerCopyRoot('menuWords', menuWords, { group: 'Menu & hints' })
  registerCopyRoot('labels', labels, { group: 'Labels & hints' })
  registerCopyRoot('extraLabels', extraLabels, { group: 'Labels & hints' })
  registerCopyRoot('mapLabels', mapLabels, { group: 'Map' })
  registerCopyRoot('panelWords', panelWords, { group: 'Panels & simple page' })
  registerCopyRoot('professional', professional, { group: 'Professional site' })
  if (!cacheApplied) {
    cacheApplied = true
    readCache()
    applyToTargets()
  }
}

function applyToTargets() {
  for (const entry of registry.values()) {
    const has = Object.hasOwn(overrides, entry.key)
    const next = has ? overrides[entry.key]! : entry.original
    if (entry.target[entry.prop] !== next) entry.target[entry.prop] = next
  }
}

function emit() {
  for (const fn of listeners) {
    try { fn() } catch { /* listener errors must not break updates */ }
  }
}

export function subscribeCopy(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export const getCopyEntry = (key: string): CopyEntry | undefined => registry.get(key)
export const getCopyEntries = (): CopyEntry[] => [...registry.values()]
export const getCopyVersion = (): number => copyVersion
export const getCopyOverrideMap = (): Readonly<Record<string, string>> => overrides
export const isCopyOverridden = (key: string): boolean => Object.hasOwn(overrides, key)

export function getCopyValue(key: string): string {
  if (Object.hasOwn(overrides, key)) return overrides[key]!
  return registry.get(key)?.original ?? ''
}

export function getCopyPlain(key: string): string {
  return stripCopyMarkdown(getCopyValue(key))
}

export function getCopyHtml(key: string, fallback = ''): string {
  const entry = registry.get(key)
  const val = Object.hasOwn(overrides, key) ? overrides[key]! : (entry?.original ?? fallback)
  return formatCopyInline(val, Boolean(entry?.multiline))
}

/** DOM attributes marking an element as editable in admin edit mode (styled only under `body.copy-edit-mode`). */
export function copyAttr(key: string): string {
  return `data-copy-key="${escCopy(key)}"${isCopyOverridden(key) ? ' data-copy-edited="1"' : ''}`
}

/** Sync `data-copy-edited` and optional content on any static DOM element. */
export function markCopyEl(el: Element | null, key: string) {
  if (!el) return
  el.setAttribute('data-copy-key', key)
  if (isCopyOverridden(key)) el.setAttribute('data-copy-edited', '1')
  else el.removeAttribute('data-copy-edited')
}

// ------------------------------------------------------------------ localStorage cache
function readCache() {
  try {
    const raw = localStorage.getItem(COPY_CACHE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Partial<CachePayload>
    if (parsed.schema !== 1 || typeof parsed.version !== 'number' || !parsed.copy) return
    copyVersion = parsed.version
    overrides = cleanCopyMap(parsed.copy)
  } catch { /* ignore unavailable or corrupt storage */ }
}

function writeCache(version: number, copy: Record<string, string>) {
  try {
    const payload: CachePayload = { schema: 1, version, copy, savedAt: Date.now() }
    localStorage.setItem(COPY_CACHE_KEY, JSON.stringify(payload))
  } catch { /* ignore storage quota/privacy errors */ }
}

function setSnapshot(version: number, copy: Record<string, string>, persist = true) {
  const cleaned = cleanCopyMap(copy)
  const changed = version !== copyVersion || JSON.stringify(cleaned) !== JSON.stringify(overrides)
  copyVersion = version
  overrides = cleaned
  applyToTargets()
  if (persist) writeCache(version, cleaned)
  if (changed) emit()
}

// ------------------------------------------------------------------ REST reads (zero SDK)
type RestValue = {
  stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; nullValue?: null
  timestampValue?: string; mapValue?: { fields?: Record<string, RestValue> }; arrayValue?: { values?: RestValue[] }
}

function decodeRest(v: RestValue | undefined): unknown {
  if (!v) return undefined
  if (v.stringValue !== undefined) return v.stringValue
  if (v.integerValue !== undefined) return Number(v.integerValue)
  if (v.doubleValue !== undefined) return v.doubleValue
  if (v.booleanValue !== undefined) return v.booleanValue
  if (v.timestampValue !== undefined) return v.timestampValue
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, f]) => [k, decodeRest(f)]))
  if (v.arrayValue) return (v.arrayValue.values ?? []).map(decodeRest)
  return null
}

function namespace(): string {
  const ns = import.meta.env.VITE_FIRESTORE_NAMESPACE?.trim()
  return ns === '' ? '' : ns ?? 'main'
}

function emulatorHost(): string | null {
  const override = (globalThis as { __FIREBASE_EMULATOR_HOST__?: string }).__FIREBASE_EMULATOR_HOST__
  if (override) return override
  const flag = import.meta.env.VITE_USE_FIREBASE_EMULATOR
  return flag === '1' || flag === 'true' ? '127.0.0.1' : null
}

async function listCopyDocs(includeHistory: boolean): Promise<{ copy: CopySnapshot; history: CopyHistoryMap } | null> {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim()
  if (!projectId) return null
  const ns = namespace()
  const path = ns ? `sites/${encodeURIComponent(ns)}/config` : 'config'
  const host = emulatorHost()
  const base = host ? `http://${host}:8080/v1` : 'https://firestore.googleapis.com/v1'
  const mask = includeHistory
    ? 'mask.fieldPaths=copy&mask.fieldPaths=version&mask.fieldPaths=history'
    : 'mask.fieldPaths=copy&mask.fieldPaths=version'
  try {
    const res = await fetch(`${base}/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}?pageSize=50&${mask}`, { cache: 'no-store' })
    if (!res.ok) return null
    const body = await res.json() as { documents?: { name: string; fields?: Record<string, RestValue> }[] }
    let copyDoc: Record<string, unknown> = {}
    let historyDoc: Record<string, unknown> = {}
    for (const doc of body.documents ?? []) {
      const id = doc.name.split('/').pop()
      if (id === 'copy') copyDoc = decodeRest({ mapValue: { fields: doc.fields ?? {} } }) as Record<string, unknown>
      else if (includeHistory && id === 'copyHistory') historyDoc = decodeRest({ mapValue: { fields: doc.fields ?? {} } }) as Record<string, unknown>
    }
    const version = typeof copyDoc.version === 'number' && Number.isFinite(copyDoc.version) ? Math.floor(copyDoc.version) : 0
    return {
      copy: { version, copy: cleanCopyMap(copyDoc.copy) },
      history: cleanHistoryMap(historyDoc.history),
    }
  } catch {
    return null
  }
}

let inFlightPublic: Promise<CopySnapshot | null> | null = null

/** Non-blocking REST read of `config/copy`. Returns `null` when unconfigured or unreachable. */
export function fetchCopyOverrides(force = false): Promise<CopySnapshot | null> {
  if (inFlightPublic && !force) return inFlightPublic
  const job = listCopyDocs(false).then((res) => {
    if (!res) return null
    setSnapshot(res.copy.version, res.copy.copy, true)
    return res.copy
  })
  inFlightPublic = job
  void job.finally(() => { if (inFlightPublic === job) inFlightPublic = null })
  return job
}

/** Reads both `config/copy` and `config/copyHistory` (used by the admin Words tab and editor). */
export async function fetchCopyWithHistory(): Promise<{ copy: CopySnapshot; history: CopyHistoryMap } | null> {
  const res = await listCopyDocs(true)
  if (!res) return null
  setSnapshot(res.copy.version, res.copy.copy, true)
  return res
}

// ------------------------------------------------------------------ saving (admin only, lazy Firebase)
const friendlyError = (err: unknown) => {
  const code = (err as { code?: string })?.code ?? ''
  if (code.includes('permission-denied')) return new Error('Only the admin account can save words.')
  if (code.includes('unavailable')) return new Error("Couldn't reach the database. Try again in a moment.")
  return err instanceof Error ? err : new Error('Could not save.')
}

/**
 * Saves one key's text (`null` reverts to original). Always re-reads `config/copy` and `config/copyHistory`
 * first so edits from another tab aren't overwritten, appends the previous value to history (last 20), and
 * commits both documents atomically.
 */
export async function saveCopyChange(key: string, nextRaw: string | null): Promise<{ copy: CopySnapshot; history: CopyHistoryMap }> {
  if (!isValidCopyKey(key)) throw new Error('Invalid text key.')
  const entry = registry.get(key)
  if (!entry) throw new Error('Unknown text key.')

  let nextVal: string | null = null
  if (nextRaw !== null) {
    const cleaned = cleanCopyValue(nextRaw, entry.multiline, entry.maxLen + 1)
    if (cleaned.length > entry.maxLen) throw new Error(`Keep this under ${entry.maxLen} characters.`)
    if (!cleaned && entry.original !== '') throw new Error('Text cannot be empty. Use "back to original" to reset.')
    nextVal = cleaned === entry.original ? null : cleaned
  }

  const latest = await listCopyDocs(true)
  if (!latest) throw new Error("Couldn't read the latest words, so nothing was saved. Try again in a moment.")

  const prevVal = Object.hasOwn(latest.copy.copy, key) ? latest.copy.copy[key]! : null
  if (prevVal === nextVal) return latest

  const nextCopy = { ...latest.copy.copy }
  if (nextVal === null) delete nextCopy[key]
  else nextCopy[key] = nextVal
  if (Object.keys(nextCopy).length > COPY_MAX_KEYS) throw new Error('Too many text overrides saved.')

  const nextHistory: CopyHistoryMap = { ...latest.history }
  const prevHistory = nextHistory[key] ? [...nextHistory[key]!] : []
  prevHistory.unshift({ value: prevVal, at: Date.now() })
  nextHistory[key] = prevHistory.slice(0, COPY_HISTORY_LIMIT)

  const nextVersion = latest.copy.version + 1
  try {
    const [{ doc, serverTimestamp, writeBatch }, { getFirebaseDb }, { getCollections }] = await Promise.all([
      import('firebase/firestore'),
      import('./firebase'),
      import('./collections'),
    ])
    const db = getFirebaseDb()
    const col = getCollections(db).config
    const batch = writeBatch(db)
    batch.set(doc(col, 'copy'), { version: nextVersion, copy: nextCopy, updatedAt: serverTimestamp() })
    batch.set(doc(col, 'copyHistory'), { history: nextHistory, updatedAt: serverTimestamp() })
    await batch.commit()
  } catch (err) {
    throw friendlyError(err)
  }

  setSnapshot(nextVersion, nextCopy, true)
  return { copy: { version: nextVersion, copy: nextCopy }, history: nextHistory }
}

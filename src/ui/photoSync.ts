import { creative, type Photo } from '../content'

interface FirestoreField {
  stringValue?: string
  integerValue?: string
  doubleValue?: number
  timestampValue?: string
  mapValue?: { fields?: Record<string, FirestoreField> }
}

interface FirestoreDoc {
  name: string
  fields?: Record<string, FirestoreField>
}

/**
 * Whether a picture is one of the site's own files. Only those are asked for with CORS (so three.js and the page share
 * one download): Firebase Storage sends no CORS headers, so a crossorigin request for an uploaded photo is refused and
 * the picture never shows. Nothing reads an uploaded photo's pixels, so it loads as a plain image.
 */
export function sameOrigin(url: string): boolean {
  try { return new URL(url, location.href).origin === location.origin } catch { return false }
}

const str = (f?: FirestoreField) => f?.stringValue ?? ''
const num = (f?: FirestoreField) => (f?.doubleValue !== undefined ? f.doubleValue : f?.integerValue !== undefined ? Number(f.integerValue) : undefined)

// Keep the initial local seed so remote catalog merges always retain exact local sizes and variants
// even after `loadPublishedPhotos` splices `creative.photography.photos`.
const localSeed: Photo[] = creative.photography.photos.map((p) => ({ ...p }))

function firestoreBasePath() {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim()
  if (!projectId) return null
  const ns = import.meta.env.VITE_FIRESTORE_NAMESPACE?.trim() || 'main'
  const path = ns ? `sites/${encodeURIComponent(ns)}/photography` : 'photography'
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`
}

function sortDocs(docs: FirestoreDoc[]): FirestoreDoc[] {
  return docs
    .map((doc, index) => ({ doc, index, order: num(doc.fields?.order) }))
    .sort((a, b) => (a.order ?? a.index) - (b.order ?? b.index) || a.index - b.index)
    .map(({ doc }) => doc)
}

function parseDocs(docs: FirestoreDoc[], seedList: readonly Photo[]): Photo[] {
  const seedBySource = new Map<string, Photo>()
  for (const p of seedList) if (p.source) seedBySource.set(p.source, p)
  return sortDocs(docs).map((d, i) => {
    const id = d.name.split('/').pop() ?? ''
    const f = d.fields ?? {}
    const seed = seedBySource.get(id)
    const remoteUrl = str(f.imageURL)
    const sameImage = Boolean(seed && (!remoteUrl || remoteUrl.includes(id) || remoteUrl === seed.src || remoteUrl.includes('firebasestorage.googleapis.com')))
    const declaredRatio = num(f.aspectRatio)
    const ratio = declaredRatio && Number.isFinite(declaredRatio) && declaredRatio > 0
      ? declaredRatio
      : (seed ? seed.w / seed.h : 1.5)
    const w = sameImage && seed ? seed.w : (ratio >= 1 ? 1600 : Math.max(1, Math.round(1600 * ratio)))
    const h = sameImage && seed ? seed.h : (ratio >= 1 ? Math.max(1, Math.round(1600 / ratio)) : 1600)
    const ef = f.exif?.mapValue?.fields
    const remoteDate = f.createdAt?.timestampValue?.slice(0, 10)
    const details = ef
      ? {
          camera: str(ef.camera) || seed?.details?.camera || 'Fujifilm X100VI',
          aperture: str(ef.aperture) || seed?.details?.aperture,
          shutter: str(ef.shutterSpeed) || seed?.details?.shutter,
          iso: str(ef.iso) || seed?.details?.iso,
          ev: str(ef.exposureComp) || seed?.details?.ev,
          date: remoteDate || seed?.details?.date,
        }
      : seed?.details
    const rawThumb = str(f.thumbURL)
    return {
      src: (sameImage && seed ? seed.src : remoteUrl) || seed?.src || '',
      thumb: (sameImage && seed ? seed.thumb : (rawThumb || remoteUrl)) || seed?.thumb,
      thumbW: sameImage && seed ? seed.thumbW : undefined,
      large: (sameImage && seed ? seed.large : remoteUrl) || seed?.large,
      largeW: sameImage && seed ? seed.largeW : undefined,
      w,
      h,
      caption: str(f.title) || seed?.caption || `Photo ${i + 1}`,
      note: str(f.description) || seed?.note,
      alt: str(f.alt) || seed?.alt || str(f.title) || `Photo ${i + 1}`,
      details,
      source: id,
    }
  }).filter((p) => p.src)
}

/**
 * Select one catalog before the island creates its photo meshes. The public request shares island boot time
 * and is abandoned quickly when Firestore is unavailable, keeping the local five-photo seed as the fallback.
 */
export async function loadPublishedPhotos() {
  const seed = [...creative.photography.photos]
  const base = firestoreBasePath()
  if (!base) return

  const url = `${base}?orderBy=order&pageSize=10`
  const controller = new AbortController()
  let catalog = seed
  let timeout = 0
  const request = (async () => {
    try {
      const res = await fetch(url, { signal: controller.signal })
      if (!res.ok) return
      const body = await res.json() as { documents?: FirestoreDoc[] }
      const docs = body.documents ?? []
      if (!docs.length) return

      const next = parseDocs(docs, seed).slice(0, 5)
      if (!next.length || controller.signal.aborted) return
      catalog = next

      // Warm the thumbnails before either view needs them. The boot deadline also bounds this wait.
      await Promise.allSettled(next.map(async (photo) => {
        const image = new Image()
        const url = photo.thumb ?? photo.src
        if (sameOrigin(url)) image.crossOrigin = 'anonymous'
        image.src = url
        await image.decode()
      }))
    } catch {
      // The seed remains available when Firestore cannot provide the catalog.
    }
  })()
  const deadline = new Promise<void>((resolve) => {
    timeout = window.setTimeout(() => {
      controller.abort()
      resolve()
    }, 900)
  })

  await Promise.race([request, deadline])
  window.clearTimeout(timeout)
  creative.photography.photos.splice(0, creative.photography.photos.length, ...catalog)
}

/**
 * Fetch the full published photography catalog for the full-screen polaroid wall.
 * Called lazily when the wall opens so the island's first load stays unchanged.
 */
export async function loadAllPublishedPhotos(signal?: AbortSignal): Promise<Photo[]> {
  const fallback = [...creative.photography.photos]
  const base = firestoreBasePath()
  if (!base) return fallback

  const controller = new AbortController()
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  const timeout = window.setTimeout(() => controller.abort(), 8000)

  try {
    const docs: FirestoreDoc[] = []
    let pageToken = ''
    for (let page = 0; page < 10; page++) {
      const q = new URLSearchParams({ pageSize: '100' })
      if (pageToken) q.set('pageToken', pageToken)
      const res = await fetch(`${base}?${q}`, { signal: controller.signal })
      if (!res.ok) return fallback
      const body = await res.json() as { documents?: FirestoreDoc[]; nextPageToken?: string }
      if (body.documents?.length) docs.push(...body.documents)
      if (!body.nextPageToken) break
      pageToken = body.nextPageToken
    }
    if (!docs.length) return fallback
    const all = parseDocs(docs, localSeed)
    return all.length ? all : fallback
  } catch {
    return fallback
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}

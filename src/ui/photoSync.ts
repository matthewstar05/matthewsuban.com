import { creative, type Photo } from '../content'

interface FirestoreField {
  stringValue?: string
  integerValue?: string
  doubleValue?: number
  timestampValue?: string
  mapValue?: { fields?: Record<string, FirestoreField> }
}

const str = (f?: FirestoreField) => f?.stringValue ?? ''
const num = (f?: FirestoreField) => (f?.doubleValue !== undefined ? f.doubleValue : f?.integerValue !== undefined ? Number(f.integerValue) : undefined)

let synced = false
let syncPromise: Promise<boolean> | null = null

/**
 * Pulls published curation overrides from Firestore (`sites/main/photography`) over public REST
 * so the island keeps 0 KB of Firebase SDK in its bundle and falls back cleanly to the 5-photo seed.
 */
export function syncPublishedPhotos(): Promise<boolean> {
  if (synced) return Promise.resolve(false)
  return (syncPromise ??= (async () => {
    synced = true
    const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim()
    const ns = import.meta.env.VITE_FIRESTORE_NAMESPACE?.trim() || 'main'
    if (!projectId) return false
    const path = ns ? `sites/${encodeURIComponent(ns)}/photography` : 'photography'
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}?orderBy=order&pageSize=10`
    try {
      const res = await fetch(url)
      if (!res.ok) return false
      const body = await res.json() as { documents?: { name: string; fields?: Record<string, FirestoreField> }[] }
      const docs = body.documents ?? []
      if (!docs.length) return false

      const seedBySource = new Map<string, Photo>()
      for (const p of creative.photography.photos) if (p.source) seedBySource.set(p.source, p)

      const next: Photo[] = docs.slice(0, 5).map((d, i) => {
        const id = d.name.split('/').pop() ?? ''
        const f = d.fields ?? {}
        const seed = seedBySource.get(id)
        const remoteUrl = str(f.imageURL)
        const sameImage = Boolean(seed && (!remoteUrl || remoteUrl.includes(id) || remoteUrl === seed.src || remoteUrl.includes('firebasestorage.googleapis.com')))
        const ratio = num(f.aspectRatio) ?? (seed ? seed.w / seed.h : 1.5)
        const w = sameImage && seed ? seed.w : (ratio >= 1 ? 1600 : Math.round(1600 * ratio))
        const h = sameImage && seed ? seed.h : (ratio >= 1 ? Math.round(1600 / ratio) : 1600)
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
        return {
          src: (sameImage && seed ? seed.src : remoteUrl) || seed?.src || '',
          thumb: (sameImage && seed ? seed.thumb : (str(f.thumbURL) || remoteUrl)) || seed?.thumb,
          large: (sameImage && seed ? seed.large : remoteUrl) || seed?.large,
          w,
          h,
          caption: str(f.title) || seed?.caption || `Photo ${i + 1}`,
          note: str(f.description) || seed?.note,
          alt: str(f.alt) || seed?.alt || str(f.title) || `Photo ${i + 1}`,
          details,
          source: id,
        }
      }).filter((p) => p.src)

      if (!next.length) return false
      creative.photography.photos.splice(0, creative.photography.photos.length, ...next)
      return true
    } catch {
      return false
    }
  })())
}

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

/**
 * Select one catalog before the island creates its photo meshes. The public request shares island boot time
 * and is abandoned quickly when Firestore is unavailable, keeping the local five-photo seed as the fallback.
 */
export async function loadPublishedPhotos() {
  const seed = [...creative.photography.photos]
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim()
  const ns = import.meta.env.VITE_FIRESTORE_NAMESPACE?.trim() || 'main'
  if (!projectId) return

  const path = ns ? `sites/${encodeURIComponent(ns)}/photography` : 'photography'
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}?orderBy=order&pageSize=10`
  const controller = new AbortController()
  let catalog = seed
  let timeout = 0
  const request = (async () => {
    try {
      const res = await fetch(url, { signal: controller.signal })
      if (!res.ok) return
      const body = await res.json() as { documents?: { name: string; fields?: Record<string, FirestoreField> }[] }
      const docs = body.documents ?? []
      if (!docs.length) return

      // Apply the curator's order before assigning photos to tree slots and gallery positions.
      const orderedDocs = docs
        .map((doc, index) => ({ doc, index, order: num(doc.fields?.order) }))
        .sort((a, b) => (a.order ?? a.index) - (b.order ?? b.index) || a.index - b.index)
        .map(({ doc }) => doc)

      const seedBySource = new Map<string, Photo>()
      for (const p of seed) if (p.source) seedBySource.set(p.source, p)

      const next: Photo[] = orderedDocs.slice(0, 5).map((d, i) => {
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
      if (!next.length || controller.signal.aborted) return
      catalog = next

      // Warm the thumbnails before either view needs them. The boot deadline also bounds this wait.
      await Promise.allSettled(next.map(async (photo) => {
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.src = photo.thumb ?? photo.src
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

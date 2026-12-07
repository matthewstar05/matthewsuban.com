import './account.css'
import {
  addDoc, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { creative } from '../content'
import { type AuthState } from '../shared/auth'
import { mountAuthWidget } from '../shared/authWidget'
import { getCollections } from '../shared/collections'
import { getFirebaseDb, getFirebaseStorage, isFirebaseConfigured } from '../shared/firebase'

interface PhotoDoc {
  id: string
  order: number
  title: string
  description: string
  alt: string
  imageURL: string
  thumbURL?: string
  aspectRatio?: number
  exif?: { camera?: string; aperture?: string; shutterSpeed?: string; iso?: string; exposureComp?: string }
  localOnly?: boolean
}

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const listEl = $('#photos-list')
const statusEl = $('#photos-status')
const subEl = $('#photos-sub')
const addBtn = $<HTMLButtonElement>('#add-photo-btn')
const dialog = $<HTMLDialogElement>('#photo-dialog')
const form = $<HTMLFormElement>('#photo-form')
const dialogTitle = $('#dialog-title')
const saveBtn = $<HTMLButtonElement>('#dialog-save')

let authState: AuthState | null = null
let photos: PhotoDoc[] = []
let editingId: string | null = null

const seedPhotos = (): PhotoDoc[] => creative.photography.photos.map((p, i) => ({
  id: p.source ?? `seed-${i}`,
  order: i,
  title: p.caption ?? `Photo ${i + 1}`,
  description: p.note ?? '',
  alt: p.alt,
  imageURL: p.src,
  thumbURL: p.thumb ?? p.src,
  aspectRatio: p.w / p.h,
  exif: {
    camera: p.details?.camera,
    aperture: p.details?.aperture,
    shutterSpeed: p.details?.shutter,
    iso: p.details?.iso,
    exposureComp: p.details?.ev,
  },
  localOnly: true,
}))

async function loadPhotos() {
  if (!isFirebaseConfigured()) {
    photos = seedPhotos()
    statusEl.textContent = 'Showing the local 5-photo seed (Firebase web config missing).'
    render()
    return
  }
  statusEl.textContent = 'Loading published photos from Firestore…'
  try {
    const db = getFirebaseDb()
    const snap = await getDocs(query(getCollections(db).photography, orderBy('order', 'asc')))
    if (snap.empty) {
      photos = seedPhotos()
      statusEl.textContent = 'Firestore gallery is empty — showing the local seed.'
    } else {
      photos = snap.docs.map((d, i) => {
        const data = d.data()
        return {
          id: d.id,
          order: typeof data.order === 'number' ? data.order : i,
          title: (data.title as string) || 'Untitled',
          description: (data.description as string) || '',
          alt: (data.alt as string) || (data.title as string) || 'Island photograph',
          imageURL: (data.imageURL as string) || '',
          thumbURL: (data.thumbURL as string | undefined) ?? undefined,
          aspectRatio: typeof data.aspectRatio === 'number' ? data.aspectRatio : undefined,
          exif: data.exif as PhotoDoc['exif'],
        }
      })
      statusEl.textContent = `Loaded ${photos.length} published photos from sites/main/photography.`
    }
  } catch (err) {
    photos = seedPhotos()
    statusEl.textContent = `Could not reach Firestore; showing local seed (${err instanceof Error ? err.message : 'offline'}).`
  }
  render()
}

function render() {
  const isAdmin = Boolean(authState?.isAdmin)
  addBtn.hidden = !isAdmin
  subEl.textContent = isAdmin
    ? 'Signed in as admin. The first five photos appear on the wishing tree polaroids.'
    : 'Public read-only view. Sign in with Matthew’s admin account to replace, reorder or edit captions.'

  listEl.innerHTML = photos.map((p, i) => {
    const featured = i < 5 ? `<span class="ms-auth-badge">#${i + 1} tree</span>` : ''
    const seed = creative.photography.photos.find((s) => s.source === p.id)
    const src = p.thumbURL || (p.imageURL?.includes('firebasestorage.googleapis.com') && seed?.thumb ? seed.thumb : p.imageURL)
    return `<article class="acc-row" data-id="${esc(p.id)}">
      <img class="acc-thumb" src="${esc(src)}" alt="${esc(p.alt)}" />
      <div class="acc-meta">
        <div class="acc-title-row"><strong>${esc(p.title)}</strong>${featured}</div>
        <span class="acc-note">${esc(p.description || 'No note')}</span>
      </div>
      ${isAdmin ? `<div class="acc-row-acts">
        <button type="button" class="acc-mini" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
        <button type="button" class="acc-mini" data-move="1" ${i === photos.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
        <button type="button" class="acc-mini" data-edit>Edit</button>
        <button type="button" class="acc-mini danger" data-del>Delete</button>
      </div>` : ''}
    </article>`
  }).join('')
}

async function movePhoto(index: number, dir: -1 | 1) {
  const other = index + dir
  if (other < 0 || other >= photos.length || !authState?.isAdmin) return
  const next = [...photos]
  ;[next[index], next[other]] = [next[other], next[index]]
  const batch = writeBatch(getFirebaseDb())
  const col = getCollections(getFirebaseDb()).photography
  next.forEach((p, idx) => {
    p.order = idx
    if (!p.localOnly) batch.update(doc(col, p.id), { order: idx })
  })
  statusEl.textContent = 'Saving order…'
  try {
    await batch.commit()
    photos = next
    statusEl.textContent = 'Saved new photo order.'
    render()
  } catch (err) {
    statusEl.textContent = err instanceof Error ? err.message : 'Order update rejected by Firestore rules.'
    await loadPhotos()
  }
}

function openDialog(p: PhotoDoc | null) {
  editingId = p?.id ?? null
  dialogTitle.textContent = p ? 'Edit photo' : 'Add photo'
  ;(form.elements.namedItem('title') as HTMLInputElement).value = p?.title ?? ''
  ;(form.elements.namedItem('description') as HTMLInputElement).value = p?.description ?? ''
  ;(form.elements.namedItem('alt') as HTMLInputElement).value = p?.alt ?? ''
  ;(form.elements.namedItem('imageURL') as HTMLInputElement).value = p?.imageURL ?? ''
  ;(form.elements.namedItem('file') as HTMLInputElement).value = ''
  ;(form.elements.namedItem('camera') as HTMLInputElement).value = p?.exif?.camera ?? ''
  ;(form.elements.namedItem('aperture') as HTMLInputElement).value = p?.exif?.aperture ?? ''
  ;(form.elements.namedItem('shutterSpeed') as HTMLInputElement).value = p?.exif?.shutterSpeed ?? ''
  ;(form.elements.namedItem('iso') as HTMLInputElement).value = p?.exif?.iso ?? ''
  dialog.showModal()
}

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!authState?.isAdmin) {
    statusEl.textContent = 'Admin claim required to save photos.'
    dialog.close()
    return
  }
  saveBtn.disabled = true
  try {
    const fd = new FormData(form)
    const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0]
    let imageURL = String(fd.get('imageURL') ?? '').trim()
    let aspectRatio: number | undefined

    if (file) {
      if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')
      if (file.size > 10 * 1024 * 1024) throw new Error('Image must be 10 MB or smaller.')
      aspectRatio = await new Promise<number>((res) => {
        const img = new Image()
        const url = URL.createObjectURL(file)
        img.onload = () => { URL.revokeObjectURL(url); res(img.naturalWidth / Math.max(1, img.naturalHeight)) }
        img.onerror = () => { URL.revokeObjectURL(url); res(1.5) }
        img.src = url
      })
      const storageRef = ref(getFirebaseStorage(), `images/photography/${Date.now()}-${file.name}`)
      await uploadBytes(storageRef, file)
      imageURL = await getDownloadURL(storageRef)
    }

    if (!imageURL) throw new Error('Provide an image URL or upload an image file.')
    const title = String(fd.get('title') ?? '').trim()
    const description = String(fd.get('description') ?? '').trim()
    const alt = String(fd.get('alt') ?? '').trim() || title
    const camera = String(fd.get('camera') ?? '').trim()
    const aperture = String(fd.get('aperture') ?? '').trim()
    const shutterSpeed = String(fd.get('shutterSpeed') ?? '').trim()
    const iso = String(fd.get('iso') ?? '').trim()
    const existing = editingId ? photos.find((x) => x.id === editingId) : undefined
    const exif = (camera || aperture || shutterSpeed || iso || existing?.exif?.exposureComp)
      ? {
          ...(camera ? { camera } : {}),
          ...(aperture ? { aperture } : {}),
          ...(shutterSpeed ? { shutterSpeed } : {}),
          ...(iso ? { iso } : {}),
          ...(existing?.exif?.exposureComp ? { exposureComp: existing.exif.exposureComp } : {}),
        }
      : undefined

    const col = getCollections(getFirebaseDb()).photography
    const payload: Record<string, unknown> = {
      title,
      description,
      alt,
      imageURL,
      order: existing?.order ?? photos.length,
      ...(aspectRatio ? { aspectRatio } : existing?.aspectRatio ? { aspectRatio: existing.aspectRatio } : {}),
      ...(exif ? { exif } : {}),
    }

    if (existing && !existing.localOnly) {
      await updateDoc(doc(col, existing.id), payload)
    } else {
      await addDoc(col, { ...payload, createdAt: serverTimestamp() })
    }
    dialog.close()
    await loadPhotos()
    statusEl.textContent = 'Photo saved to Firestore.'
  } catch (err) {
    statusEl.textContent = err instanceof Error ? err.message : 'Save failed.'
  } finally {
    saveBtn.disabled = false
  }
})

listEl.addEventListener('click', async (e) => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.acc-row')
  if (!row) return
  const id = row.dataset.id!
  const idx = photos.findIndex((x) => x.id === id)
  if (idx < 0) return
  const move = (e.target as HTMLElement).closest<HTMLElement>('[data-move]')?.dataset.move
  if (move) { await movePhoto(idx, Number(move) as -1 | 1); return }
  if ((e.target as HTMLElement).closest('[data-edit]')) { openDialog(photos[idx]); return }
  if ((e.target as HTMLElement).closest('[data-del]') && authState?.isAdmin) {
    if (!confirm(`Delete "${photos[idx].title}" from Firestore?`)) return
    try {
      await deleteDoc(doc(getCollections(getFirebaseDb()).photography, id))
      await loadPhotos()
      statusEl.textContent = 'Photo deleted.'
    } catch (err) {
      statusEl.textContent = err instanceof Error ? err.message : 'Delete failed.'
    }
  }
})

addBtn.addEventListener('click', () => openDialog(null))
$('#dialog-close').addEventListener('click', () => dialog.close())
$('#dialog-cancel').addEventListener('click', () => dialog.close())

mountAuthWidget($('#auth-mount'), {
  promptText: 'Sign in with Google to post anywhere on the site or curate photos as admin.',
  onChange: (s) => {
    authState = s
    render()
  },
})

void loadPhotos()

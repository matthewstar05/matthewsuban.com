import './account.css'
import {
  addDoc, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { creative, leaderboardsWords, saveBackupWords } from '../content'
import { PROFILE_NAME_MAX, updateMyProfile, type AuthState } from '../shared/auth'
import { mountAuthWidget } from '../shared/authWidget'
import { PROFILE_AVATARS, profileAvatarURL } from '../shared/profileAvatars'
import { gateForumLinks, warmForumAccess } from '../shared/forumAccess'
import { getCollections } from '../shared/collections'
import { getFirebaseDb, isFirebaseConfigured } from '../shared/firebase'
import { getFirebaseStorage } from '../shared/firebaseStorage'
import { type HevyWorkout, type SelfReportedPrs } from '../shared/hevyData'
import { fetchSelfReportedPrs, parseSelfReportedPrForm, renderSelfReportedPrRows, saveSelfReportedPrs } from '../shared/hevyPrs'
import { parseHevyCsv } from './hevyCsv'
import { parseHevyJson } from './hevyJson'
import {
  getSave, getSaveOwner, isSaveHydrated, restoreSaveBackup, setLeaderboardVisibility,
  subscribeSave, subscribeSaveBackup, subscribeSaveStatus,
} from '../shared/save'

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
const photosCard = $<HTMLElement>('#photos-card')
const cottageAdminCard = $<HTMLElement>('#cottage-admin-card')
const hevyPrsCard = $<HTMLElement>('#hevy-prs-card')
const hevyPrsForm = $<HTMLFormElement>('#hevy-prs-form')
const hevyPrsRows = $('#hevy-prs-rows')
const hevyPrsStatus = $('#hevy-prs-status')
const hevyPrsSave = $<HTMLButtonElement>('#hevy-prs-save')
const hevyCard = $<HTMLElement>('#hevy-import-card')
const hevyFile = $<HTMLInputElement>('#hevy-csv-file')
const hevyStatus = $('#hevy-import-status')
const hevyControls = $('#hevy-preview-controls')
const hevyPreviewCount = $('#hevy-preview-count')
const hevySelectAll = $<HTMLButtonElement>('#hevy-select-all')
const hevyPreviewList = $('#hevy-preview-list')
const hevyPublish = $<HTMLButtonElement>('#hevy-publish')
const saveBackupCard = $('#save-backup-card')
const saveBackupDays = $('#save-backup-days')
const saveBackupStatus = $('#save-backup-status')
const saveBackupSwitch = $<HTMLButtonElement>('#save-backup-switch')
const saveBackupDialog = $<HTMLDialogElement>('#save-backup-dialog')
const saveBackupConfirm = $<HTMLButtonElement>('#save-backup-confirm')
let authState: AuthState | null = null
let availableSaveBackup: { id: string; expiresAt: number } | null = null

const visibilityCard = $('#leaderboard-settings')
const visibilityInput = $<HTMLInputElement>('#leaderboard-visibility')
const visibilityStatus = $('#leaderboard-visibility-status')
let visibilityOwner: string | null = null
let visibilitySaving = false
let visibilityMessage = ''
let visibilitySyncStatus = 'guest'

$('#leaderboard-settings-title').textContent = leaderboardsWords.title
$('#leaderboard-visibility-label').textContent = leaderboardsWords.visibilityLabel
$('#leaderboard-visibility-hint').textContent = leaderboardsWords.visibilityHint

function renderLeaderboardVisibility() {
  const uid = authState?.user?.uid ?? null
  if (uid !== visibilityOwner) {
    visibilityOwner = uid
    visibilitySaving = false
    visibilityMessage = ''
  }
  visibilityCard.hidden = !uid || Boolean(authState?.loading)
  if (visibilityCard.hidden) return
  const ready = getSaveOwner() === uid && isSaveHydrated()
  if (!visibilitySaving) visibilityInput.checked = ready && getSave().showOnLeaderboards !== false
  visibilityInput.disabled = !ready || visibilitySaving
  visibilityStatus.textContent = visibilitySaving ? leaderboardsWords.visibilityLoading
    : ready ? visibilityMessage
      : visibilitySyncStatus === 'offline' ? leaderboardsWords.visibilityError : leaderboardsWords.visibilityLoading
}

subscribeSave(renderLeaderboardVisibility)
subscribeSaveStatus((status) => {
  visibilitySyncStatus = status
  renderLeaderboardVisibility()
})
visibilityInput.addEventListener('change', async () => {
  const uid = visibilityOwner
  visibilitySaving = true
  renderLeaderboardVisibility()
  const saved = await setLeaderboardVisibility(visibilityInput.checked)
  if (visibilityOwner !== uid) return
  visibilitySaving = false
  visibilityMessage = saved ? leaderboardsWords.visibilitySaved : leaderboardsWords.visibilityError
  renderLeaderboardVisibility()
  if (document.activeElement === document.body) visibilityInput.focus()
})

function renderSaveBackup() {
  const visible = Boolean(authState?.user && availableSaveBackup)
  saveBackupCard.hidden = !visible
  if (!visible || !availableSaveBackup) return
  const days = Math.max(1, Math.ceil((availableSaveBackup.expiresAt - Date.now()) / 86_400_000))
  saveBackupDays.textContent = saveBackupWords.duration(days)
}

$('#save-backup-title').textContent = saveBackupWords.title
saveBackupSwitch.textContent = saveBackupWords.switch
$('#save-backup-dialog-title').textContent = saveBackupWords.switch
$('#save-backup-explanation').textContent = saveBackupWords.explanation
$('#save-backup-cancel').textContent = saveBackupWords.cancel
saveBackupConfirm.textContent = saveBackupWords.confirm

subscribeSaveBackup((backup) => {
  availableSaveBackup = backup
  renderSaveBackup()
})

saveBackupSwitch.addEventListener('click', () => {
  saveBackupStatus.textContent = ''
  saveBackupConfirm.disabled = false
  saveBackupDialog.showModal()
  $('#save-backup-cancel').focus()
})
saveBackupConfirm.addEventListener('click', (event) => {
  event.preventDefault()
  if (!availableSaveBackup) {
    saveBackupDialog.close()
    renderSaveBackup()
    return
  }
  saveBackupConfirm.disabled = true
  void restoreSaveBackup(availableSaveBackup.id).then((restored) => {
    saveBackupDialog.close()
    saveBackupStatus.textContent = restored ? saveBackupWords.switched : saveBackupWords.error
  }).finally(() => { saveBackupConfirm.disabled = false })
})

let photos: PhotoDoc[] = []
let editingId: string | null = null
let importedWorkouts: HevyWorkout[] = []
let publishingHevy = false
let hevyReadSequence = 0
let photosRequested = false
let selfReportedPrs: SelfReportedPrs = {}
let hevyPrsRequested = false
let savingHevyPrs = false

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
  renderSaveBackup()
  const isAdmin = Boolean(authState?.isAdmin)
  // Tree polaroid curation and the Hevy tools are admin tools; visitors never see them.
  photosCard.hidden = !isAdmin
  cottageAdminCard.hidden = !isAdmin
  addBtn.hidden = !isAdmin
  hevyPrsCard.hidden = !isAdmin
  hevyCard.hidden = !isAdmin
  if (!isAdmin) return
  if (!photosRequested) { photosRequested = true; void loadPhotos() }
  if (!hevyPrsRequested) { hevyPrsRequested = true; void loadHevyPrs() }
  renderHevyPrs()
  subEl.textContent = 'Signed in as admin. The first five photos appear on the wishing tree polaroids.'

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
  renderHevyPreview()
}

function renderHevyPrs() {
  hevyPrsRows.innerHTML = renderSelfReportedPrRows(selfReportedPrs, {
    rowClass: 'hevy-pr-row',
    labelClass: 'hevy-pr-label',
    fieldClass: 'hevy-pr-field',
    timesClass: 'hevy-pr-times',
    clearClass: 'acc-mini',
    disabled: savingHevyPrs,
  })
  hevyPrsSave.disabled = !authState?.isAdmin || savingHevyPrs
}

async function loadHevyPrs() {
  hevyPrsStatus.textContent = 'Loading self-reported PRs…'
  const loaded = await fetchSelfReportedPrs()
  if (loaded) {
    selfReportedPrs = loaded
    hevyPrsStatus.textContent = ''
  } else {
    hevyPrsStatus.textContent = 'Could not load self-reported PRs.'
  }
  renderHevyPrs()
}

hevyPrsRows.addEventListener('click', (e) => {
  const clearBw = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-clear-bw]')
  if (clearBw && !clearBw.disabled) {
    const bw = hevyPrsForm.querySelector<HTMLInputElement>('input[name="bodyweight"]')
    const bwDate = hevyPrsForm.querySelector<HTMLInputElement>('input[name="bodyweightDate"]')
    if (bw) bw.value = ''
    if (bwDate) bwDate.value = ''
    bw?.focus()
    return
  }
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-clear-pr]')
  if (!btn || btn.disabled) return
  const key = btn.dataset.clearPr
  const lbs = hevyPrsForm.querySelector<HTMLInputElement>(`input[name="lbs-${key}"]`)
  const reps = hevyPrsForm.querySelector<HTMLInputElement>(`input[name="reps-${key}"]`)
  if (lbs) lbs.value = ''
  if (reps) reps.value = ''
  lbs?.focus()
})

hevyPrsForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!authState?.isAdmin || savingHevyPrs) return
  const parsed = parseSelfReportedPrForm((key) => ({
    lbs: hevyPrsForm.querySelector<HTMLInputElement>(`input[name="lbs-${key}"]`)?.value ?? '',
    reps: hevyPrsForm.querySelector<HTMLInputElement>(`input[name="reps-${key}"]`)?.value ?? '',
  }), selfReportedPrs, {
    bodyweight: hevyPrsForm.querySelector<HTMLInputElement>('input[name="bodyweight"]')?.value ?? '',
    bodyweightDate: hevyPrsForm.querySelector<HTMLInputElement>('input[name="bodyweightDate"]')?.value ?? '',
  })
  if ('error' in parsed) {
    hevyPrsStatus.textContent = parsed.error
    return
  }
  savingHevyPrs = true
  hevyPrsStatus.textContent = 'Saving SBD PRs…'
  renderHevyPrs()
  try {
    selfReportedPrs = await saveSelfReportedPrs(parsed.prs)
    hevyPrsStatus.textContent = 'Saved self-reported SBD PRs.'
  } catch (err) {
    hevyPrsStatus.textContent = err instanceof Error ? err.message : 'Could not save SBD PRs.'
  } finally {
    savingHevyPrs = false
    renderHevyPrs()
  }
})

function renderHevyPreview() {
  hevyControls.hidden = importedWorkouts.length === 0
  const selected = new Set([...hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]:checked')]
    .map((input) => Number(input.dataset.workoutIndex)))
  hevyPreviewCount.textContent = `${importedWorkouts.length} workout${importedWorkouts.length === 1 ? '' : 's'} found · ${selected.size} selected`
  hevySelectAll.textContent = selected.size === importedWorkouts.length ? 'Clear selection' : 'Select all'
  const disabled = publishingHevy
  hevyFile.disabled = disabled
  hevySelectAll.disabled = disabled
  hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]').forEach((input) => { input.disabled = disabled })
  hevyPublish.disabled = !authState?.isAdmin || selected.size === 0 || disabled
  hevyPreviewList.innerHTML = importedWorkouts.map((workout, index) => {
    const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
      .format(new Date(workout.startTime * 1000))
    const details = [when, `${workout.exercises.length} exercise${workout.exercises.length === 1 ? '' : 's'}`,
      workout.durationMin ? `${workout.durationMin} min` : 'duration unavailable', `${workout.prs.length} records`, `${workout.photos.length} photos`, `${workout.exercises.filter(e => e.muscle).length} muscle labels`].join(' · ')
    return `<label class="hevy-preview-row">
      <input type="checkbox" data-workout-index="${index}" aria-label="Select ${esc(workout.name)} from ${esc(when)}" ${selected.has(index) ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
      <span class="hevy-preview-meta"><strong>${esc(workout.name)}</strong><span>${esc(details)}</span>${workout.description ? `<span>${esc(workout.description)}</span>` : ''}${workout.url ? `<span>Post: ${esc(workout.url)}</span>` : ''}${workout.exercises.filter(e => e.muscle).map(e => `<span>${esc(e.title)}: ${esc(e.muscle!)}</span>`).join('')}${workout.prs.map(p => `<span>Record: ${esc(p.exercise)} · ${esc(p.result)} · ${esc(p.kind)}${p.workoutUrl ? ` · ${esc(p.workoutUrl)}` : ''}</span>`).join('')}${workout.photos.map(url => `<span>Photo: ${esc(url)}</span>`).join('')}</span>
    </label>`
  }).join('')
}

hevyFile.addEventListener('change', async () => {
  const readSequence = ++hevyReadSequence
  importedWorkouts = []
  hevyPreviewList.replaceChildren()
  renderHevyPreview()
  const file = hevyFile.files?.[0]
  if (!file) {
    hevyStatus.textContent = ''
    return
  }
  if (file.size > 50 * 1024 * 1024) {
    hevyStatus.textContent = 'Files must be 50 MB or smaller.'
    return
  }
  hevyStatus.textContent = 'Reading file locally for preview…'
  try {
    const contents = await file.text()
    if (readSequence !== hevyReadSequence || hevyFile.files?.[0] !== file) return
    importedWorkouts = /\.json$/i.test(file.name) || file.type === 'application/json' ? parseHevyJson(contents) : parseHevyCsv(contents)
    hevyStatus.textContent = 'Preview ready. No workouts have been uploaded.'
  } catch (err) {
    if (readSequence !== hevyReadSequence || hevyFile.files?.[0] !== file) return
    hevyStatus.textContent = err instanceof Error ? err.message : 'Could not read this file.'
  }
  renderHevyPreview()
})

hevyPreviewList.addEventListener('change', () => updateHevySelectionControls())

hevySelectAll.addEventListener('click', () => {
  const inputs = [...hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]')]
  const shouldSelect = inputs.some((input) => !input.checked)
  inputs.forEach((input) => { input.checked = shouldSelect })
  updateHevySelectionControls()
})

function updateHevySelectionControls() {
  const selected = hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]:checked').length
  hevyPreviewCount.textContent = `${importedWorkouts.length} workout${importedWorkouts.length === 1 ? '' : 's'} found · ${selected} selected`
  hevySelectAll.textContent = selected === importedWorkouts.length ? 'Clear selection' : 'Select all'
  hevyPublish.disabled = !authState?.isAdmin || selected === 0 || publishingHevy
}

hevyPublish.addEventListener('click', async () => {
  if (publishingHevy) return
  const user = authState?.isAdmin ? authState.user : null
  if (!user) {
    hevyStatus.textContent = 'Sign in with the Firebase admin account before publishing.'
    return
  }
  const selected = [...hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]:checked')]
    .map((input) => importedWorkouts[Number(input.dataset.workoutIndex)])
    .filter((workout): workout is HevyWorkout => Boolean(workout))
  if (!selected.length) return
  if (!window.confirm(`Publish ${selected.length} selected workout${selected.length === 1 ? '' : 's'} and their supplied details to the public lifting journal?`)) return

  publishingHevy = true
  renderHevyPreview()
  let processed = 0
  let newlySaved = 0
  try {
    for (let offset = 0; offset < selected.length;) {
      const batch: HevyWorkout[] = []
      while (offset + batch.length < selected.length && batch.length < 50) {
        const candidate = [...batch, selected[offset + batch.length]]
        if (new TextEncoder().encode(JSON.stringify({ workouts: candidate })).length > 1_400_000) {
          if (!batch.length) throw new Error(`Workout ${offset + 1} exceeds the upload size limit.`)
          break
        }
        batch.push(candidate[candidate.length - 1])
      }
      hevyStatus.textContent = `Publishing ${processed} of ${selected.length} selected workouts…`
      const token = await user.getIdToken()
      const response = await fetch('/api/hevy-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ workouts: batch }),
      })
      let result: { saved?: unknown; error?: unknown } = {}
      try { result = await response.json() as typeof result } catch { /* handled as an incomplete response below */ }
      const hasSavedCount = typeof result.saved === 'number' && Number.isFinite(result.saved)
      const saved = hasSavedCount ? Math.max(0, Math.min(batch.length, Math.floor(result.saved as number))) : 0
      if (!response.ok || !hasSavedCount || (result.saved as number) < 0 || (result.saved as number) > batch.length) {
        const detail = typeof result.error === 'string' ? ` ${result.error}` : ''
        throw new Error(`Stopped after ${processed} workouts were processed and ${newlySaved} records were added or enriched. This batch did not complete.${detail} You can retry safely; existing records are deduplicated.`)
      }
      newlySaved += saved
      processed += batch.length
      offset += batch.length
    }
    hevyStatus.textContent = `Processed ${processed} selected workout${processed === 1 ? '' : 's'}: ${newlySaved} added or enriched, ${processed - newlySaved} unchanged.`
    hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]').forEach((input) => { input.checked = false })
    renderHevyPreview()
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Publishing stopped.'
    hevyStatus.textContent = `${reason} ${processed} workouts were confirmed processed: ${newlySaved} added or enriched and ${processed - newlySaved} unchanged. You can retry safely; existing records are deduplicated.`
  } finally {
    publishingHevy = false
    renderHevyPreview()
  }
})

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

// ---- Profile: name and picture shown on forum posts and cottage chat ----

const profileCard = $<HTMLElement>('#profile-card')
const profileForm = $<HTMLFormElement>('#profile-form')
const profileName = $<HTMLInputElement>('#profile-name')
const profileNameCount = $('#profile-name-count')
const profileUrl = $<HTMLInputElement>('#profile-url')
const profileAvatars = $('#profile-avatars')
const profilePreview = $('#profile-preview')
const profilePreviewName = $('#profile-preview-name')
const profileStatus = $('#profile-status')
const profileSave = $<HTMLButtonElement>('#profile-save')
const profileGoogle = $<HTMLButtonElement>('#profile-google')

/** null = initial letter; otherwise the chosen picture URL. */
let chosenAvatar: string | null = null
let profileUid: string | null = null
let savingProfile = false

function avatarChoices(): Array<{ value: string | null; label: string; html: string }> {
  const google = authState?.user?.photoURL
  const initial = esc((profileName.value.trim() || 'V').slice(0, 1).toUpperCase())
  return [
    ...(google ? [{ value: google, label: 'Google photo', html: `<img src="${esc(google)}" alt="" referrerpolicy="no-referrer" />` }] : []),
    { value: null, label: 'First letter', html: `<span class="acc-initial">${initial}</span>` },
    ...PROFILE_AVATARS.map((p) => { const url = profileAvatarURL(p); return { value: url, label: p.label, html: `<img src="${esc(url)}" alt="" />` } }),
  ]
}

function drawProfile() {
  const n = profileName.value.trim()
  profileNameCount.textContent = `${profileName.value.length}/${PROFILE_NAME_MAX}`
  profilePreviewName.textContent = n || 'Visitor'
  profilePreview.innerHTML = chosenAvatar
    ? `<img src="${esc(chosenAvatar)}" alt="" referrerpolicy="no-referrer" />`
    : `<span class="acc-initial">${esc((n || 'V').slice(0, 1).toUpperCase())}</span>`
  const typed = profileUrl.value.trim()
  const choices = avatarChoices()
  const selected = typed ? -1 : choices.findIndex((c) => c.value === chosenAvatar)
  profileAvatars.innerHTML = choices.map((c, i) => {
    const on = i === selected
    return `<button type="button" class="acc-avatar-opt" role="radio" aria-checked="${on}" aria-label="${esc(c.label)}" title="${esc(c.label)}" data-avatar-index="${i}" tabindex="${on || (selected < 0 && i === 0) ? 0 : -1}">${c.html}</button>`
  }).join('')
  profileSave.disabled = savingProfile || !n
  profileGoogle.disabled = savingProfile
}

function fillProfile() {
  const p = authState?.profile
  if (!p) return
  profileName.value = p.displayName
  const known = p.avatarURL === null || avatarChoices().some((c) => c.value === p.avatarURL)
  chosenAvatar = p.avatarURL
  profileUrl.value = known ? '' : (p.avatarURL ?? '')
  drawProfile()
}

function renderProfile() {
  const signedIn = Boolean(authState?.user && authState.profile)
  profileCard.hidden = !signedIn
  const uid = signedIn ? authState!.user!.uid : null
  if (uid !== profileUid) {
    profileUid = uid
    profileStatus.textContent = ''
    if (uid) fillProfile()
  }
}

profileName.addEventListener('input', drawProfile)
profileUrl.addEventListener('input', () => {
  const typed = profileUrl.value.trim()
  if (typed) chosenAvatar = typed
  drawProfile()
})
profileAvatars.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-avatar-index]')
  if (!btn) return
  chosenAvatar = avatarChoices()[Number(btn.dataset.avatarIndex)]?.value ?? null
  profileUrl.value = ''
  drawProfile()
  profileAvatars.querySelector<HTMLElement>(`[data-avatar-index="${btn.dataset.avatarIndex}"]`)?.focus()
})
profileAvatars.addEventListener('keydown', (e) => {
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
  const step = keys[e.key]
  const cur = (e.target as HTMLElement).closest<HTMLElement>('[data-avatar-index]')
  if (!step || !cur) return
  e.preventDefault()
  const choices = avatarChoices()
  const next = (Number(cur.dataset.avatarIndex) + step + choices.length) % choices.length
  chosenAvatar = choices[next].value
  profileUrl.value = ''
  drawProfile()
  profileAvatars.querySelector<HTMLElement>(`[data-avatar-index="${next}"]`)?.focus()
})

async function saveProfile(edit: Parameters<typeof updateMyProfile>[0], done: string) {
  savingProfile = true
  profileStatus.textContent = 'Saving…'
  drawProfile()
  try {
    await updateMyProfile(edit)
    profileStatus.textContent = done
    fillProfile()
  } catch (err) {
    profileStatus.textContent = err instanceof Error ? err.message : 'Could not save your profile.'
  } finally {
    savingProfile = false
    drawProfile()
  }
}

profileForm.addEventListener('submit', (e) => {
  e.preventDefault()
  const typed = profileUrl.value.trim()
  if (typed && !/^https:\/\//i.test(typed)) {
    profileStatus.textContent = 'Image links must start with https://.'
    profileUrl.focus()
    return
  }
  void saveProfile({ displayName: profileName.value, avatarURL: typed || chosenAvatar },
    'Saved. New posts and chat messages will use this name and picture.')
})
profileGoogle.addEventListener('click', () => {
  void saveProfile({ useGoogle: true }, 'Back to your Google name and photo.')
})

gateForumLinks()
warmForumAccess()
mountAuthWidget($('#auth-mount'), {
  promptText: 'Sign in with Google to post on the forum, chat in the cottage and set your profile.',
  onChange: (s) => {
    authState = s
    render()
    renderProfile()
    renderLeaderboardVisibility()
  },
})

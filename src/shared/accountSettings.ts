import './accountSettings.css'
import type { Tier } from '../core/globals'
import { DEFAULTS, saveSettings, settings, type QualityChoice, type Settings } from '../core/settings'
import { accountOverlayWords as words, creative, leaderboardsWords, saveBackupWords } from '../content'
import { settingsPanel } from '../ui/settings'
import { decodeAvatarFile } from './avatarCrop'
import { createAvatarEditor } from './avatarEditor'
import { isSafeAvatarUrl } from './avatarUrl'
import { readDiscoveries } from './discoveries'
import { PROFILE_AVATARS, profileAvatarURL } from './profileAvatars'
import type { AuthState } from './auth'
import type { HevyWorkout, SelfReportedPrs } from './hevyData'
import type { SaveBackup, SaveSyncStatus } from './save'

export type AccountSettingsSection = 'settings' | 'account' | 'admin' | 'words'
export type AccountSettingsSurface = 'island' | 'cottage' | 'page'

export interface SettingsAdapter {
  getMuted: () => boolean
  setMuted: (muted: boolean) => void
  /** Called immediately on live setting updates. `effectsPreview` fires on `change` (release) to play a click sample. */
  onChange: (key: keyof Settings | 'sound' | 'effectsPreview' | 'reset') => void
  bootQuality: QualityChoice
  autoTier: Tier
  systemReduce: boolean
  urlQuality: string | null
}

export interface OpenOverlayOptions {
  surface: 'island' | 'cottage'
  section: AccountSettingsSection
  focus?: 'avatar'
  trigger?: HTMLElement | null
  settings: SettingsAdapter
  onClose?: () => void
  onSectionChange?: (section: AccountSettingsSection) => void
  /** Inside the cottage, jump directly to the bookshelf or fragrance cabinet without reloading. */
  onOpenCottageThing?: (thing: 'books' | 'fragrances') => void
  /** Close the overlay and turn on inline word-editing mode. */
  onOpenCopyEdit?: () => void
  calm?: boolean
  low?: boolean
}

export interface OverlayController {
  readonly isOpen: boolean
  readonly section: AccountSettingsSection
  setSection: (section: AccountSettingsSection, focus?: 'avatar') => void
  syncSettings: () => void
  close: (restoreFocus?: boolean) => void
}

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

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const SECTIONS: readonly AccountSettingsSection[] = ['settings', 'account', 'admin', 'words']

function accountCardsMarkup(inCottage: boolean): { account: string; admin: string; dialogs: string } {
  const shelfButtons = inCottage
    ? `<button type="button" class="acc-btn" data-open-cottage-thing="books">Edit the bookshelf</button>
       <button type="button" class="acc-btn soft" data-open-cottage-thing="fragrances">Edit fragrances in the cottage</button>
       <a class="acc-btn soft" href="/cottage/collection/">Edit on the plain collection page</a>`
    : `<a class="acc-btn" href="/cottage/?open=books">Edit the bookshelf</a>
       <a class="acc-btn soft" href="/cottage/?open=fragrances">Edit fragrances in the cottage</a>
       <a class="acc-btn soft" href="/cottage/collection/">Edit on the plain collection page</a>`
  return {
    account: `
      <section class="acc-card" aria-labelledby="account-heading">
        <h2 id="account-heading">${esc(words.titles.account)}</h2>
        <p class="acc-lede">${esc(words.accountLede)}</p>
        <div id="auth-mount"></div>
      </section>

      <section id="profile-card" class="acc-card" hidden aria-labelledby="profile-title">
        <h2 id="profile-title">Your profile</h2>
        <p class="acc-muted">This is the name and picture people see on your forum posts and in the cottage chat.</p>
        <form id="profile-form" class="acc-profile" novalidate>
          <div class="acc-profile-preview">
            <span id="profile-preview" class="acc-avatar-lg" aria-hidden="true"></span>
            <span id="profile-preview-name" class="acc-profile-name"></span>
          </div>
          <label class="acc-field">Display name
            <input id="profile-name" name="displayName" maxlength="40" autocomplete="nickname" required />
            <span class="acc-hint" id="profile-name-count"></span>
          </label>
          <fieldset class="acc-field acc-avatars">
            <legend>${esc(words.avatar.legend)}</legend>
            <div id="profile-dropzone" class="acc-avatar-drop">
              <input id="profile-file" class="acc-file-hidden" type="file" accept="image/*" />
              <div class="acc-avatar-upload-actions">
                <button type="button" class="acc-btn" id="profile-upload-btn">${esc(words.avatar.upload)}</button>
                <button type="button" class="acc-btn soft" id="profile-use-google-photo" hidden>${esc(words.avatar.useGooglePhoto)}</button>
                <button type="button" class="acc-btn soft" id="profile-remove-photo">${esc(words.avatar.removePicture)}</button>
              </div>
              <p class="acc-avatar-drop-hint">${esc(words.avatar.dropHint)}</p>
            </div>
            <div id="profile-avatars" class="acc-avatar-grid" role="radiogroup" aria-label="Profile picture"></div>
          </fieldset>
          <div id="profile-status" class="acc-status" role="status" aria-live="polite"></div>
          <div class="acc-form-actions acc-profile-actions">
            <button type="button" class="acc-btn soft" id="profile-google">Use my Google name &amp; photo</button>
            <button type="submit" class="acc-btn" id="profile-save">Save profile</button>
          </div>
        </form>
      </section>

      <section id="save-info-card" class="acc-card" aria-labelledby="save-info-title">
        <div class="as-save-head">
          <h2 id="save-info-title">${esc(words.saveInfo.title)}</h2>
          <span id="save-info-sync" class="as-sync-pill" data-status="guest">${esc(words.saveInfo.status.guest)}</span>
        </div>
        <p id="save-info-lead" class="acc-muted">${esc(words.saveInfo.guestLead)}</p>
        <dl class="as-save-grid">
          <div><dt>${esc(words.saveInfo.pearls)}</dt><dd id="save-info-pearls">0</dd></div>
          <div><dt>${esc(words.saveInfo.starlights)}</dt><dd id="save-info-starlights">0</dd></div>
          <div><dt>${esc(words.saveInfo.secrets)}</dt><dd id="save-info-secrets">0 / 0</dd></div>
          <div><dt>${esc(words.saveInfo.chess)}</dt><dd id="save-info-chess">—</dd></div>
          <div><dt>${esc(words.saveInfo.fish)}</dt><dd id="save-info-fish">—</dd></div>
          <div><dt>${esc(words.saveInfo.updated)}</dt><dd id="save-info-updated">${esc(words.saveInfo.notYet)}</dd></div>
        </dl>
        <p id="save-info-notice" class="as-save-notice" role="status" aria-live="polite"></p>
      </section>

      <section id="leaderboard-settings" class="acc-card" hidden aria-labelledby="leaderboard-settings-title">
        <h2 id="leaderboard-settings-title"></h2>
        <p id="leaderboard-visibility-hint" class="acc-muted"></p>
        <label class="acc-checkbox">
          <input id="leaderboard-visibility" type="checkbox" aria-describedby="leaderboard-visibility-hint" disabled />
          <span id="leaderboard-visibility-label"></span>
        </label>
        <p id="leaderboard-visibility-status" class="acc-visibility-status" role="status"></p>
      </section>

      <section id="save-backup-card" class="acc-card" hidden aria-labelledby="save-backup-title">
        <h2 id="save-backup-title"></h2>
        <p class="acc-muted" id="save-backup-days"></p>
        <div id="save-backup-status" class="acc-status" role="status" aria-live="polite"></div>
        <button id="save-backup-switch" class="acc-btn soft" type="button"></button>
      </section>
    `,
    admin: `
      <section id="cottage-admin-card" class="acc-card" hidden aria-labelledby="cottage-admin-title">
        <h2 id="cottage-admin-title">Cottage shelves</h2>
        <p class="acc-muted" id="cottage-admin-sub">Edit your books and fragrances where visitors see them. Signed in as admin, each one has its own editor.</p>
        <div class="acc-form-actions acc-quick-links">
          ${shelfButtons}
        </div>
      </section>

      <section id="photos-card" class="acc-card" hidden aria-labelledby="photos-title">
        <div class="acc-head">
          <div>
            <h2 id="photos-title">Tree Polaroids (Top 5)</h2>
            <p class="acc-muted" id="photos-sub">Public photos shown on the wishing tree and viewer.</p>
          </div>
          <button id="add-photo-btn" class="acc-btn" type="button" hidden>+ Add photo</button>
        </div>
        <div id="photos-status" class="acc-status" role="status" aria-live="polite"></div>
        <div id="photos-list" class="acc-list"></div>
      </section>

      <section id="hevy-prs-card" class="acc-card" hidden aria-labelledby="hevy-prs-title">
        <h2 id="hevy-prs-title">Self-reported SBD PRs</h2>
        <p class="acc-muted">Optional Bench, Squat, and Deadlift PRs shown on your lifting card whenever they beat or aren't logged in Hevy, plus your bodyweight for lift-to-bodyweight multiples. Clear a row to remove it.</p>
        <form id="hevy-prs-form" class="hevy-prs-form" novalidate>
          <div id="hevy-prs-rows" class="hevy-prs-rows"></div>
          <div id="hevy-prs-status" class="acc-status" role="status" aria-live="polite"></div>
          <div class="acc-form-actions">
            <button id="hevy-prs-save" class="acc-btn" type="submit">Save SBD PRs</button>
          </div>
        </form>
      </section>

      <section id="hevy-import-card" class="acc-card" hidden aria-labelledby="hevy-import-title">
        <h2 id="hevy-import-title">Import Hevy workout history</h2>
        <p class="acc-muted">Choose a Hevy CSV export or prepared JSON to preview it locally. JSON can include records, muscle labels, links and photo URLs. Nothing is uploaded until you select workouts and publish them.</p>
        <label class="hevy-file-label" for="hevy-csv-file">Hevy CSV or JSON file</label>
        <input id="hevy-csv-file" class="hevy-file" type="file" accept=".csv,text/csv,.json,application/json" />
        <div id="hevy-import-status" class="acc-status" role="status" aria-live="polite"></div>
        <div id="hevy-preview-controls" class="hevy-preview-controls" hidden>
          <p id="hevy-preview-count" class="acc-muted"></p>
          <button id="hevy-select-all" class="acc-btn soft" type="button">Select all</button>
        </div>
        <div id="hevy-preview-list" class="hevy-preview-list" aria-label="Workout import preview"></div>
        <button id="hevy-publish" class="acc-btn" type="button" disabled>Publish selected workouts</button>
      </section>
    `,
    dialogs: `
      <dialog id="save-backup-dialog" class="acc-dialog" aria-labelledby="save-backup-dialog-title" aria-describedby="save-backup-explanation">
        <form method="dialog" class="acc-form">
          <h3 id="save-backup-dialog-title"></h3>
          <p id="save-backup-explanation"></p>
          <div class="acc-form-actions">
            <button id="save-backup-cancel" class="acc-btn soft" value="cancel"></button>
            <button id="save-backup-confirm" class="acc-btn" value="confirm"></button>
          </div>
        </form>
      </dialog>

      <dialog id="photo-dialog" class="acc-dialog" aria-labelledby="dialog-title">
        <form id="photo-form" method="dialog" class="acc-form">
          <div class="acc-dialog-head">
            <h3 id="dialog-title">Edit photo</h3>
            <button type="button" class="acc-close" id="dialog-close" aria-label="Close">×</button>
          </div>
          <label>Caption (title)<input name="title" maxlength="140" required /></label>
          <label>Note / credit (description)<input name="description" maxlength="200" /></label>
          <label>Alt text<input name="alt" maxlength="300" /></label>
          <label>Image URL<input name="imageURL" type="url" placeholder="https://..." /></label>
          <label>Or upload a new image (≤ 10 MB, uploads to Firebase Storage)<input name="file" type="file" accept="image/*" /></label>
          <div class="acc-grid2">
            <label>Camera<input name="camera" placeholder="Fujifilm X100VI" /></label>
            <label>Aperture<input name="aperture" placeholder="f/2.0" /></label>
            <label>Shutter<input name="shutterSpeed" placeholder="1/500" /></label>
            <label>ISO<input name="iso" placeholder="500" /></label>
          </div>
          <div class="acc-form-actions">
            <button type="button" class="acc-btn soft" id="dialog-cancel">Cancel</button>
            <button type="submit" class="acc-btn" id="dialog-save">Save changes</button>
          </div>
        </form>
      </dialog>
    `,
  }
}

interface MountedCore {
  syncSettings: () => void
  onAdminVisibilityChange?: (isAdmin: boolean) => void
  isAdmin: () => boolean
  focusAvatar: () => boolean
  destroy: () => void
}

function wireCore(
  root: HTMLElement,
  opts: {
    surface: AccountSettingsSurface
    settings: SettingsAdapter
    settingsMount: HTMLElement
    onAdminChange?: (isAdmin: boolean) => void
    onOpenCottageThing?: (thing: 'books' | 'fragrances') => void
    onProfileVisible?: () => void
    initialPrivacy?: boolean
  },
): MountedCore {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T
  const settingsHost = opts.settingsMount

  const renderSettingsForm = () => {
    settingsHost.innerHTML = settingsPanel(settings, opts.settings.getMuted(), {
      autoTier: opts.settings.autoTier,
      systemReduce: opts.settings.systemReduce,
      urlQuality: opts.settings.urlQuality,
    }, {
      bare: true,
      lead: opts.surface === 'page' ? words.pageSettingsNote : undefined,
    })
    showReload()
  }

  const showReload = () => {
    const b = settingsHost.querySelector<HTMLElement>('[data-reload]')
    if (b) b.hidden = settings.quality === opts.settings.bootQuality
  }

  const syncSettings = () => {
    const formEl = settingsHost.querySelector<HTMLFormElement>('#settings-form')
    if (!formEl) return
    const quality = formEl.querySelector<HTMLSelectElement>('select[name="quality"]')
    if (quality) quality.value = settings.quality
    const motion = formEl.querySelector<HTMLSelectElement>('select[name="motion"]')
    if (motion) motion.value = settings.motion
    const intro = formEl.querySelector<HTMLInputElement>('input[name="intro"]')
    if (intro) intro.checked = settings.intro
    const sound = formEl.querySelector<HTMLInputElement>('input[name="sound"]')
    if (sound) sound.checked = !opts.settings.getMuted()
    for (const key of ['volume', 'music', 'ambience', 'effects'] as const) {
      const range = formEl.querySelector<HTMLInputElement>(`input[name="${key}"]`)
      if (range) range.value = String(Math.round(settings[key] * 100))
    }
    const time = formEl.querySelector<HTMLInputElement>(`input[name="time"][value="${settings.time}"]`)
    if (time) time.checked = true
    const hints = formEl.querySelector<HTMLInputElement>('input[name="hints"]')
    if (hints) hints.checked = settings.hints
    const easyReel = formEl.querySelector<HTMLInputElement>('input[name="easyReel"]')
    if (easyReel) easyReel.checked = settings.easyReel
    showReload()
  }

  renderSettingsForm()

  const onSettingsInput = (e: Event) => {
    const el = e.target as HTMLInputElement
    if (!el.closest('#settings-form')) return
    if (el.type === 'range') {
      const key = el.name as 'volume' | 'music' | 'ambience' | 'effects'
      saveSettings({ [key]: Number(el.value) / 100 })
      opts.settings.onChange(key)
    }
  }
  const onSettingsChange = (e: Event) => {
    const el = e.target as HTMLInputElement
    if (!el.closest('#settings-form')) return
    switch (el.name) {
      case 'quality':
        saveSettings({ quality: el.value as typeof settings.quality })
        showReload()
        opts.settings.onChange('quality')
        break
      case 'motion':
        saveSettings({ motion: el.value as typeof settings.motion })
        opts.settings.onChange('motion')
        break
      case 'intro':
        saveSettings({ intro: el.checked })
        opts.settings.onChange('intro')
        break
      case 'sound':
        opts.settings.setMuted(!el.checked)
        opts.settings.onChange('sound')
        break
      case 'effects':
        opts.settings.onChange('effectsPreview')
        break
      case 'time':
        saveSettings({ time: el.value as typeof settings.time })
        opts.settings.onChange('time')
        break
      case 'easyReel':
        saveSettings({ easyReel: el.checked })
        opts.settings.onChange('easyReel')
        break
      case 'hints':
        saveSettings({ hints: el.checked })
        opts.settings.onChange('hints')
        break
    }
  }
  const onSettingsSubmit = (e: Event) => {
    if ((e.target as HTMLElement).id === 'settings-form') e.preventDefault()
  }
  const onSettingsClick = (e: Event) => {
    const el = e.target as HTMLElement
    if (!el.closest('#settings-form')) return
    if (el.closest('[data-reload]')) { location.reload(); return }
    if (el.closest('[data-reset]')) {
      saveSettings({ ...DEFAULTS, muted: opts.settings.getMuted() })
      opts.settings.onChange('reset')
      renderSettingsForm()
      settingsHost.querySelector<HTMLElement>('[data-reset]')?.focus()
    }
  }
  settingsHost.addEventListener('input', onSettingsInput)
  settingsHost.addEventListener('change', onSettingsChange)
  settingsHost.addEventListener('submit', onSettingsSubmit)
  settingsHost.addEventListener('click', onSettingsClick)

  // Quick links inside cottage overlay jump directly to the shelf/cabinet without reloading.
  const onCottageShortcut = (e: Event) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-open-cottage-thing]')
    if (!btn || !opts.onOpenCottageThing) return
    const thing = btn.dataset.openCottageThing
    if (thing === 'books' || thing === 'fragrances') opts.onOpenCottageThing(thing)
  }
  root.addEventListener('click', onCottageShortcut)

  // ---- Account & Admin DOM ----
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
  const saveInfoSync = $('#save-info-sync')
  const saveInfoLead = $('#save-info-lead')
  const saveInfoPearls = $('#save-info-pearls')
  const saveInfoStarlights = $('#save-info-starlights')
  const saveInfoSecrets = $('#save-info-secrets')
  const saveInfoChess = $('#save-info-chess')
  const saveInfoFish = $('#save-info-fish')
  const saveInfoUpdated = $('#save-info-updated')
  const saveInfoNotice = $('#save-info-notice')
  const visibilityCard = $('#leaderboard-settings')
  const visibilityInput = $<HTMLInputElement>('#leaderboard-visibility')
  const visibilityStatus = $('#leaderboard-visibility-status')

  const profileCard = $<HTMLElement>('#profile-card')
  const profileForm = $<HTMLFormElement>('#profile-form')
  const profileName = $<HTMLInputElement>('#profile-name')
  const profileNameCount = $('#profile-name-count')
  const profileDropzone = $('#profile-dropzone')
  const profileFile = $<HTMLInputElement>('#profile-file')
  const profileUploadBtn = $<HTMLButtonElement>('#profile-upload-btn')
  const profileUseGooglePhoto = $<HTMLButtonElement>('#profile-use-google-photo')
  const profileRemovePhoto = $<HTMLButtonElement>('#profile-remove-photo')
  const profileAvatars = $('#profile-avatars')
  const profilePreview = $('#profile-preview')
  const profilePreviewName = $('#profile-preview-name')
  const profileStatus = $('#profile-status')
  const profileSave = $<HTMLButtonElement>('#profile-save')
  const profileGoogle = $<HTMLButtonElement>('#profile-google')

  $('#leaderboard-settings-title').textContent = leaderboardsWords.title
  $('#leaderboard-visibility-label').textContent = leaderboardsWords.visibilityLabel
  $('#leaderboard-visibility-hint').textContent = leaderboardsWords.visibilityHint
  $('#save-backup-title').textContent = saveBackupWords.title
  saveBackupSwitch.textContent = saveBackupWords.switch
  $('#save-backup-dialog-title').textContent = saveBackupWords.switch
  $('#save-backup-explanation').textContent = saveBackupWords.explanation
  $('#save-backup-cancel').textContent = saveBackupWords.cancel
  saveBackupConfirm.textContent = saveBackupWords.confirm

  let disposed = false
  let authState: AuthState | null = null
  let authMod: typeof import('./auth') | null = null
  let saveMod: typeof import('./save') | null = null
  let hevyPrsMod: typeof import('./hevyPrs') | null = null
  let availableSaveBackup: SaveBackup | null = null
  let visibilityOwner: string | null = null
  let visibilitySaving = false
  let visibilityMessage = ''
  let visibilitySyncStatus: SaveSyncStatus = 'guest'
  let syncNotice = ''

  let photos: PhotoDoc[] = []
  let editingId: string | null = null
  let importedWorkouts: HevyWorkout[] = []
  let publishingHevy = false
  let hevyReadSequence = 0
  let photosRequested = false
  let selfReportedPrs: SelfReportedPrs = {}
  let hevyPrsRequested = false
  let savingHevyPrs = false
  let lastIsAdmin: boolean | null = null
  let chosenAvatar: string | null = null
  let profileUid: string | null = null
  let savingProfile = false
  let openingAvatar = false
  const cleanups: Array<() => void> = []

  const avatarEditor = createAvatarEditor({
    onUpload: async (blob) => {
      if (!authMod) throw new Error('Account controls are still loading. Try again in a moment.')
      return authMod.uploadMyAvatar(blob)
    },
    onSaved: (avatarURL) => {
      chosenAvatar = avatarURL
      profileStatus.textContent = words.avatar.saved
      drawProfile()
    },
    onPickAnother: () => {
      profileFile.value = ''
      profileFile.click()
    },
    getReturnFocus: () => profileUploadBtn,
  })
  root.append(avatarEditor.element)
  cleanups.push(() => avatarEditor.destroy())

  const fmt = new Intl.NumberFormat('en-US')
  const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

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

  const renderSaveInfo = () => {
    if (!saveMod) return
    const save = saveMod.getSave()
    const signedIn = Boolean(authState?.user)
    const { count, total } = readDiscoveries(save)
    const species = Object.keys(save.fishing.journal).length
    const catches = Object.values(save.fishing.journal).reduce((sum, entry) => sum + entry.n, 0)
    saveInfoSync.dataset.status = visibilitySyncStatus
    saveInfoSync.textContent = words.saveInfo.status[visibilitySyncStatus]
    saveInfoLead.textContent = signedIn ? words.saveInfo.signedInLead : words.saveInfo.guestLead
    saveInfoPearls.textContent = fmt.format(save.wallet.pearls)
    saveInfoStarlights.textContent = fmt.format(save.wallet.starlights)
    saveInfoSecrets.textContent = `${count} / ${total}`
    saveInfoChess.textContent = words.saveInfo.chessSummary(save.chess.won, save.chess.lost, save.chess.drawn)
    saveInfoFish.textContent = words.saveInfo.fishSummary(species, catches)
    saveInfoUpdated.textContent = save.meta.updatedAt > 0
      ? dateFmt.format(new Date(save.meta.updatedAt))
      : words.saveInfo.notYet
    saveInfoNotice.textContent = syncNotice
  }

  const renderLeaderboardVisibility = () => {
    const uid = authState?.user?.uid ?? null
    if (uid !== visibilityOwner) {
      visibilityOwner = uid
      visibilitySaving = false
      visibilityMessage = ''
    }
    visibilityCard.hidden = !uid || Boolean(authState?.loading)
    if (visibilityCard.hidden || !saveMod) return
    const ready = saveMod.getSaveOwner() === uid && saveMod.isSaveHydrated()
    if (!visibilitySaving) visibilityInput.checked = ready && saveMod.getSave().showOnLeaderboards !== false
    visibilityInput.disabled = !ready || visibilitySaving
    visibilityStatus.textContent = visibilitySaving ? leaderboardsWords.visibilityLoading
      : ready ? visibilityMessage
        : visibilitySyncStatus === 'offline' ? leaderboardsWords.visibilityError : leaderboardsWords.visibilityLoading
  }

  const renderSaveBackup = () => {
    const visible = Boolean(authState?.user && availableSaveBackup)
    saveBackupCard.hidden = !visible
    if (!visible || !availableSaveBackup) return
    const days = Math.max(1, Math.ceil((availableSaveBackup.expiresAt - Date.now()) / 86_400_000))
    saveBackupDays.textContent = saveBackupWords.duration(days)
  }

  const loadPhotos = async () => {
    const [{ isFirebaseConfigured, getFirebaseDb }, { getCollections }, { getDocs, orderBy, query }] = await Promise.all([
      import('./firebase'),
      import('./collections'),
      import('firebase/firestore'),
    ])
    if (disposed) return
    if (!isFirebaseConfigured()) {
      photos = seedPhotos()
      statusEl.textContent = 'Showing the local 5-photo seed (Firebase web config missing).'
      renderPhotos()
      return
    }
    statusEl.textContent = 'Loading published photos from Firestore…'
    try {
      const db = getFirebaseDb()
      const snap = await getDocs(query(getCollections(db).photography, orderBy('order', 'asc')))
      if (disposed) return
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
      if (disposed) return
      photos = seedPhotos()
      statusEl.textContent = `Could not reach Firestore; showing local seed (${err instanceof Error ? err.message : 'offline'}).`
    }
    renderPhotos()
  }

  const renderHevyPrs = () => {
    if (!hevyPrsMod) return
    hevyPrsRows.innerHTML = hevyPrsMod.renderSelfReportedPrRows(selfReportedPrs, {
      rowClass: 'hevy-pr-row',
      labelClass: 'hevy-pr-label',
      fieldClass: 'hevy-pr-field',
      timesClass: 'hevy-pr-times',
      clearClass: 'acc-mini',
      disabled: savingHevyPrs,
    })
    hevyPrsSave.disabled = !authState?.isAdmin || savingHevyPrs
  }

  const loadHevyPrs = async () => {
    hevyPrsStatus.textContent = 'Loading self-reported PRs…'
    hevyPrsMod ??= await import('./hevyPrs')
    if (disposed) return
    const loaded = await hevyPrsMod.fetchSelfReportedPrs()
    if (disposed) return
    if (loaded) {
      selfReportedPrs = loaded
      hevyPrsStatus.textContent = ''
    } else {
      hevyPrsStatus.textContent = 'Could not load self-reported PRs.'
    }
    renderHevyPrs()
  }

  const renderHevyPreview = () => {
    hevyControls.hidden = importedWorkouts.length === 0
    const selected = new Set([...hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]:checked')]
      .map((input) => Number(input.dataset.workoutIndex)))
    hevyPreviewCount.textContent = `${importedWorkouts.length} workout${importedWorkouts.length === 1 ? '' : 's'} found · ${selected.size} selected`
    hevySelectAll.textContent = selected.size === importedWorkouts.length ? 'Clear selection' : 'Select all'
    const disabled = publishingHevy
    hevyFile.disabled = disabled
    hevySelectAll.disabled = disabled
    hevyPublish.disabled = !authState?.isAdmin || selected.size === 0 || disabled
    hevyPreviewList.innerHTML = importedWorkouts.map((workout, index) => {
      const when = dateFmt.format(new Date(workout.startTime * 1000))
      const details = [when, `${workout.exercises.length} exercise${workout.exercises.length === 1 ? '' : 's'}`,
        workout.durationMin ? `${workout.durationMin} min` : 'duration unavailable', `${workout.prs.length} records`, `${workout.photos.length} photos`, `${workout.exercises.filter((e) => e.muscle).length} muscle labels`].join(' · ')
      return `<label class="hevy-preview-row">
        <input type="checkbox" data-workout-index="${index}" aria-label="Select ${esc(workout.name)} from ${esc(when)}" ${selected.has(index) ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
        <span class="hevy-preview-meta"><strong>${esc(workout.name)}</strong><span>${esc(details)}</span>${workout.description ? `<span>${esc(workout.description)}</span>` : ''}${workout.url ? `<span>Post: ${esc(workout.url)}</span>` : ''}${workout.exercises.filter((e) => e.muscle).map((e) => `<span>${esc(e.title)}: ${esc(e.muscle!)}</span>`).join('')}${workout.prs.map((p) => `<span>Record: ${esc(p.exercise)} · ${esc(p.result)} · ${esc(p.kind)}${p.workoutUrl ? ` · ${esc(p.workoutUrl)}` : ''}</span>`).join('')}${workout.photos.map((url) => `<span>Photo: ${esc(url)}</span>`).join('')}</span>
      </label>`
    }).join('')
  }

  const updateHevySelectionControls = () => {
    const selected = hevyPreviewList.querySelectorAll<HTMLInputElement>('input[data-workout-index]:checked').length
    hevyPreviewCount.textContent = `${importedWorkouts.length} workout${importedWorkouts.length === 1 ? '' : 's'} found · ${selected} selected`
    hevySelectAll.textContent = selected === importedWorkouts.length ? 'Clear selection' : 'Select all'
    hevyPublish.disabled = !authState?.isAdmin || selected === 0 || publishingHevy
  }

  const renderPhotos = () => {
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
        <div class="acc-row-acts">
          <button type="button" class="acc-mini" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
          <button type="button" class="acc-mini" data-move="1" ${i === photos.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
          <button type="button" class="acc-mini" data-edit>Edit</button>
          <button type="button" class="acc-mini danger" data-del>Delete</button>
        </div>
      </article>`
    }).join('')
  }

  const renderAdmin = () => {
    renderSaveBackup()
    const isAdmin = Boolean(authState?.isAdmin)
    photosCard.hidden = !isAdmin
    cottageAdminCard.hidden = !isAdmin
    addBtn.hidden = !isAdmin
    hevyPrsCard.hidden = !isAdmin
    hevyCard.hidden = !isAdmin
    opts.onAdminChange?.(isAdmin)
    if (!isAdmin) { lastIsAdmin = false; return }
    if (lastIsAdmin === true) return
    lastIsAdmin = true
    if (!photosRequested) { photosRequested = true; void loadPhotos() }
    if (!hevyPrsRequested) { hevyPrsRequested = true; void loadHevyPrs() }
    renderPhotos()
    renderHevyPrs()
    renderHevyPreview()
  }

  // ---- Profile editor ----
  const avatarChoices = (): Array<{ value: string | null; label: string; html: string }> => {
    const google = authState?.user?.photoURL
    const initial = esc((profileName.value.trim() || 'V').slice(0, 1).toUpperCase())
    return [
      ...(google ? [{ value: google, label: 'Google photo', html: `<img src="${esc(google)}" alt="" referrerpolicy="no-referrer" />` }] : []),
      { value: null, label: 'First letter', html: `<span class="acc-initial">${initial}</span>` },
      ...PROFILE_AVATARS.map((p) => { const url = profileAvatarURL(p); return { value: url, label: p.label, html: `<img src="${esc(url)}" alt="" />` } }),
    ]
  }

  const drawProfile = () => {
    const maxLen = authMod?.PROFILE_NAME_MAX ?? 40
    const n = profileName.value.trim()
    profileNameCount.textContent = `${profileName.value.length}/${maxLen}`
    profilePreviewName.textContent = n || 'Visitor'
    profilePreview.innerHTML = isSafeAvatarUrl(chosenAvatar)
      ? `<img src="${esc(chosenAvatar)}" alt="" referrerpolicy="no-referrer" />`
      : `<span class="acc-initial">${esc((n || 'V').slice(0, 1).toUpperCase())}</span>`
    const choices = avatarChoices()
    const selected = choices.findIndex((c) => c.value === chosenAvatar)
    profileAvatars.innerHTML = choices.map((c, i) => {
      const on = i === selected
      return `<button type="button" class="acc-avatar-opt" role="radio" aria-checked="${on}" aria-label="${esc(c.label)}" title="${esc(c.label)}" data-avatar-index="${i}" tabindex="${on || (selected < 0 && i === 0) ? 0 : -1}">${c.html}</button>`
    }).join('')
    const googlePhoto = authState?.user?.photoURL ?? null
    profileUseGooglePhoto.hidden = !googlePhoto
    profileUseGooglePhoto.disabled = savingProfile || openingAvatar || chosenAvatar === googlePhoto
    profileRemovePhoto.disabled = savingProfile || openingAvatar || chosenAvatar === null
    profileUploadBtn.disabled = savingProfile || openingAvatar
    profileSave.disabled = savingProfile || !n
    profileGoogle.disabled = savingProfile
  }

  const fillProfile = () => {
    const p = authState?.profile
    if (!p) return
    profileName.value = p.displayName
    chosenAvatar = p.avatarURL
    drawProfile()
  }

  const openAvatarFile = async (file: File | null | undefined) => {
    if (!file || !authState?.user || openingAvatar) return
    openingAvatar = true
    profileStatus.textContent = words.avatar.opening
    drawProfile()
    try {
      const decoded = await decodeAvatarFile(file)
      if (disposed || !authState?.user) {
        decoded.dispose()
        return
      }
      profileStatus.textContent = ''
      avatarEditor.open(decoded)
    } catch (err) {
      if (!disposed) {
        profileStatus.textContent = err instanceof Error ? err.message : 'Could not open that picture.'
      }
    } finally {
      openingAvatar = false
      profileFile.value = ''
      if (!disposed) drawProfile()
    }
  }

  const renderProfile = () => {
    const signedIn = Boolean(authState?.user && authState.profile)
    profileCard.hidden = !signedIn
    const uid = signedIn ? authState!.user!.uid : null
    if (uid !== profileUid) {
      profileUid = uid
      profileStatus.textContent = ''
      if (uid) fillProfile()
    }
    if (signedIn) opts.onProfileVisible?.()
  }

  const saveProfile = async (edit: { displayName: string; avatarURL: string | null } | { useGoogle: true }, done: string) => {
    if (!authMod) return
    savingProfile = true
    profileStatus.textContent = 'Saving…'
    drawProfile()
    try {
      await authMod.updateMyProfile(edit)
      profileStatus.textContent = done
      fillProfile()
    } catch (err) {
      profileStatus.textContent = err instanceof Error ? err.message : 'Could not save your profile.'
    } finally {
      savingProfile = false
      drawProfile()
    }
  }

  // ---- Wire events ----
  visibilityInput.addEventListener('change', async () => {
    if (!saveMod) return
    const uid = visibilityOwner
    visibilitySaving = true
    renderLeaderboardVisibility()
    const saved = await saveMod.setLeaderboardVisibility(visibilityInput.checked)
    if (disposed || visibilityOwner !== uid) return
    visibilitySaving = false
    visibilityMessage = saved ? leaderboardsWords.visibilitySaved : leaderboardsWords.visibilityError
    renderLeaderboardVisibility()
    if (document.activeElement === document.body) visibilityInput.focus()
  })

  saveBackupSwitch.addEventListener('click', () => {
    saveBackupStatus.textContent = ''
    saveBackupConfirm.disabled = false
    saveBackupDialog.showModal()
    $('#save-backup-cancel').focus()
  })
  saveBackupConfirm.addEventListener('click', (event) => {
    event.preventDefault()
    if (!availableSaveBackup || !saveMod) {
      saveBackupDialog.close()
      renderSaveBackup()
      return
    }
    saveBackupConfirm.disabled = true
    void saveMod.restoreSaveBackup(availableSaveBackup.id).then((restored) => {
      saveBackupDialog.close()
      saveBackupStatus.textContent = restored ? saveBackupWords.switched : saveBackupWords.error
    }).finally(() => { saveBackupConfirm.disabled = false })
  })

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
    hevyPrsMod ??= await import('./hevyPrs')
    const parsed = hevyPrsMod.parseSelfReportedPrForm((key) => ({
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
      selfReportedPrs = await hevyPrsMod.saveSelfReportedPrs(parsed.prs)
      hevyPrsStatus.textContent = 'Saved self-reported SBD PRs.'
    } catch (err) {
      hevyPrsStatus.textContent = err instanceof Error ? err.message : 'Could not save SBD PRs.'
    } finally {
      savingHevyPrs = false
      renderHevyPrs()
    }
  })

  hevyFile.addEventListener('change', async () => {
    const readSequence = ++hevyReadSequence
    importedWorkouts = []
    hevyPreviewList.replaceChildren()
    renderHevyPreview()
    const file = hevyFile.files?.[0]
    if (!file) { hevyStatus.textContent = ''; return }
    if (file.size > 50 * 1024 * 1024) {
      hevyStatus.textContent = 'Files must be 50 MB or smaller.'
      return
    }
    hevyStatus.textContent = 'Reading file locally for preview…'
    try {
      const contents = await file.text()
      const isJson = /\.json$/i.test(file.name) || file.type === 'application/json'
      const workouts = isJson
        ? (await import('../account/hevyJson')).parseHevyJson(contents)
        : (await import('../account/hevyCsv')).parseHevyCsv(contents)
      if (readSequence !== hevyReadSequence || hevyFile.files?.[0] !== file || disposed) return
      importedWorkouts = workouts
      hevyStatus.textContent = 'Preview ready. No workouts have been uploaded.'
    } catch (err) {
      if (readSequence !== hevyReadSequence || hevyFile.files?.[0] !== file || disposed) return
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
        try { result = await response.json() as typeof result } catch { /* handled below */ }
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

  const movePhoto = async (index: number, dir: -1 | 1) => {
    const other = index + dir
    if (other < 0 || other >= photos.length || !authState?.isAdmin) return
    const next = [...photos]
    ;[next[index], next[other]] = [next[other], next[index]]
    const [{ getFirebaseDb }, { getCollections }, { doc, writeBatch }] = await Promise.all([
      import('./firebase'),
      import('./collections'),
      import('firebase/firestore'),
    ])
    const db = getFirebaseDb()
    const batch = writeBatch(db)
    const col = getCollections(db).photography
    next.forEach((p, idx) => {
      p.order = idx
      if (!p.localOnly) batch.update(doc(col, p.id), { order: idx })
    })
    statusEl.textContent = 'Saving order…'
    try {
      await batch.commit()
      photos = next
      statusEl.textContent = 'Saved new photo order.'
      renderPhotos()
    } catch (err) {
      statusEl.textContent = err instanceof Error ? err.message : 'Order update rejected by Firestore rules.'
      await loadPhotos()
    }
  }

  const openPhotoDialog = (p: PhotoDoc | null) => {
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
        const [{ getFirebaseStorage }, { getDownloadURL, ref, uploadBytes }] = await Promise.all([
          import('./firebaseStorage'),
          import('firebase/storage'),
        ])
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

      const [{ getFirebaseDb }, { getCollections }, { addDoc, doc, serverTimestamp, updateDoc }] = await Promise.all([
        import('./firebase'),
        import('./collections'),
        import('firebase/firestore'),
      ])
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
    if ((e.target as HTMLElement).closest('[data-edit]')) { openPhotoDialog(photos[idx]); return }
    if ((e.target as HTMLElement).closest('[data-del]') && authState?.isAdmin) {
      if (!confirm(`Delete "${photos[idx].title}" from Firestore?`)) return
      try {
        const [{ getFirebaseDb }, { getCollections }, { deleteDoc, doc }] = await Promise.all([
          import('./firebase'),
          import('./collections'),
          import('firebase/firestore'),
        ])
        await deleteDoc(doc(getCollections(getFirebaseDb()).photography, id))
        await loadPhotos()
        statusEl.textContent = 'Photo deleted.'
      } catch (err) {
        statusEl.textContent = err instanceof Error ? err.message : 'Delete failed.'
      }
    }
  })

  addBtn.addEventListener('click', () => openPhotoDialog(null))
  $('#dialog-close').addEventListener('click', () => dialog.close())
  $('#dialog-cancel').addEventListener('click', () => dialog.close())

  profileName.addEventListener('input', drawProfile)
  profilePreview.addEventListener('error', (e) => {
    const img = e.target as HTMLImageElement
    if (img.tagName !== 'IMG') return
    const n = profileName.value.trim() || 'V'
    profilePreview.innerHTML = `<span class="acc-initial">${esc(n.slice(0, 1).toUpperCase())}</span>`
  }, true)
  profileUploadBtn.addEventListener('click', () => {
    profileFile.value = ''
    profileFile.click()
  })
  profileFile.addEventListener('change', () => {
    void openAvatarFile(profileFile.files?.[0])
  })
  profileUseGooglePhoto.addEventListener('click', () => {
    const googlePhoto = authState?.user?.photoURL
    if (!googlePhoto) return
    chosenAvatar = googlePhoto
    profileStatus.textContent = words.avatar.googleDraftNote
    drawProfile()
  })
  profileRemovePhoto.addEventListener('click', () => {
    chosenAvatar = null
    profileStatus.textContent = words.avatar.removeDraftNote
    drawProfile()
  })

  // Drag & drop + desktop paste onto the profile upload section.
  let dragDepth = 0
  const hasFileDrag = (e: DragEvent) => Boolean(e.dataTransfer?.types?.includes('Files'))
  const onDropDragEnter = (e: DragEvent) => {
    if (!hasFileDrag(e)) return
    e.preventDefault()
    dragDepth += 1
    profileDropzone.classList.add('is-dragover')
  }
  const onDropDragOver = (e: DragEvent) => {
    if (!hasFileDrag(e)) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    profileDropzone.classList.add('is-dragover')
  }
  const onDropDragLeave = () => {
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) profileDropzone.classList.remove('is-dragover')
  }
  const onDrop = (e: DragEvent) => {
    if (!hasFileDrag(e)) return
    e.preventDefault()
    dragDepth = 0
    profileDropzone.classList.remove('is-dragover')
    const file = e.dataTransfer?.files?.[0]
    void openAvatarFile(file)
  }
  profileDropzone.addEventListener('dragenter', onDropDragEnter)
  profileDropzone.addEventListener('dragover', onDropDragOver)
  profileDropzone.addEventListener('dragleave', onDropDragLeave)
  profileDropzone.addEventListener('drop', onDrop)

  const onPaste = (e: ClipboardEvent) => {
    if (profileCard.hidden || profileCard.closest('[hidden]') || !authState?.user) return
    if (dialog.open || saveBackupDialog.open || avatarEditor.element.open) return
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          void openAvatarFile(file)
          return
        }
      }
    }
  }
  document.addEventListener('paste', onPaste)
  cleanups.push(() => document.removeEventListener('paste', onPaste))

  profileAvatars.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-avatar-index]')
    if (!btn) return
    chosenAvatar = avatarChoices()[Number(btn.dataset.avatarIndex)]?.value ?? null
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
    drawProfile()
    profileAvatars.querySelector<HTMLElement>(`[data-avatar-index="${next}"]`)?.focus()
  })
  profileForm.addEventListener('submit', (e) => {
    e.preventDefault()
    void saveProfile({ displayName: profileName.value, avatarURL: chosenAvatar },
      'Saved. New posts and chat messages will use this name and picture.')
  })
  profileGoogle.addEventListener('click', () => {
    void saveProfile({ useGoogle: true }, 'Back to your Google name and photo.')
  })

  // Load auth, authWidget, and save lazily so opening Settings alone stays snappy and modular.
  void Promise.all([
    import('./auth'),
    import('./authWidget'),
    import('./save'),
  ]).then(([auth, widget, save]) => {
    if (disposed) return
    authMod = auth
    saveMod = save
    cleanups.push(save.subscribeSave(() => {
      renderSaveInfo()
      renderLeaderboardVisibility()
    }))
    cleanups.push(save.subscribeSaveStatus((status, notice) => {
      visibilitySyncStatus = status
      syncNotice = notice
      renderSaveInfo()
      renderLeaderboardVisibility()
    }))
    cleanups.push(save.subscribeSaveBackup((backup) => {
      availableSaveBackup = backup
      renderSaveBackup()
    }))
    cleanups.push(widget.mountAuthWidget($('#auth-mount'), {
      promptText: words.authPrompt,
      initialPrivacy: opts.initialPrivacy,
      onChange: (s) => {
        authState = s
        renderAdmin()
        renderProfile()
        renderSaveInfo()
        renderLeaderboardVisibility()
      },
    }))
    renderSaveInfo()
  }).catch(() => {
    $('#auth-mount').textContent = 'Could not load account controls.'
  })

  return {
    syncSettings,
    isAdmin: () => Boolean(authState?.isAdmin),
    focusAvatar: () => {
      if (profileCard.hidden || !profileUploadBtn.isConnected) return false
      const calmMotion = document.body.classList.contains('reduce-motion')
      profileCard.scrollIntoView({ behavior: calmMotion ? 'auto' : 'smooth', block: 'center' })
      profileUploadBtn.focus({ preventScroll: true })
      return true
    },
    destroy: () => {
      disposed = true
      settingsHost.removeEventListener('input', onSettingsInput)
      settingsHost.removeEventListener('change', onSettingsChange)
      settingsHost.removeEventListener('submit', onSettingsSubmit)
      settingsHost.removeEventListener('click', onSettingsClick)
      root.removeEventListener('click', onCottageShortcut)
      for (const stop of cleanups) stop()
      cleanups.length = 0
    },
  }
}

let activeOverlay: OverlayController | null = null

export function openAccountSettingsOverlay(opts: OpenOverlayOptions): OverlayController {
  if (activeOverlay?.isOpen) {
    activeOverlay.syncSettings()
    activeOverlay.setSection(opts.section, opts.focus)
    return activeOverlay
  }

  let currentSection: AccountSettingsSection = opts.section
  let pendingFocusAvatar = opts.focus === 'avatar' && opts.section === 'account'
  let trigger: HTMLElement | null = opts.trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
  let adminVisible = false
  let closing = false

  const dialog = document.createElement('dialog')
  dialog.className = 'as-root as-dialog'
  dialog.dataset.surface = opts.surface
  dialog.dataset.calm = String(Boolean(opts.calm))
  dialog.dataset.low = String(Boolean(opts.low))
  dialog.dataset.accountSettingsOverlay = ''
  dialog.setAttribute('aria-labelledby', 'as-dialog-title')

  const cards = accountCardsMarkup(opts.surface === 'cottage')
  const kickerText = opts.surface === 'cottage' ? words.kickerCottage : words.kicker
  dialog.innerHTML = `
    <header class="as-head">
      <div class="as-head-row">
        <div>
          <p class="as-kicker">${esc(kickerText)}</p>
          <h2 id="as-dialog-title" class="as-title">${esc(words.titles[currentSection])}</h2>
        </div>
        <button type="button" class="as-close" data-as-close aria-label="${esc(words.close)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
      <div class="as-tabs" role="tablist" aria-label="${esc(words.tabsLabel)}">
        <button type="button" class="as-tab" id="as-tab-settings" role="tab" aria-controls="as-panel-settings" data-as-tab="settings">${esc(words.tabs.settings)}</button>
        <button type="button" class="as-tab" id="as-tab-account" role="tab" aria-controls="as-panel-account" data-as-tab="account">${esc(words.tabs.account)}</button>
        <button type="button" class="as-tab" id="as-tab-admin" role="tab" aria-controls="as-panel-admin" data-as-tab="admin" hidden>${esc(words.tabs.admin)}</button>
        <button type="button" class="as-tab" id="as-tab-words" role="tab" aria-controls="as-panel-words" data-as-tab="words" hidden>${esc(words.tabs.words)}</button>
      </div>
    </header>
    <div class="as-body">
      <div class="as-panel" id="as-panel-settings" role="tabpanel" aria-labelledby="as-tab-settings" tabindex="0">
        <section class="acc-card" id="as-settings-mount"></section>
      </div>
      <div class="as-panel" id="as-panel-account" role="tabpanel" aria-labelledby="as-tab-account" tabindex="0" hidden>
        ${cards.account}
      </div>
      <div class="as-panel" id="as-panel-admin" role="tabpanel" aria-labelledby="as-tab-admin" tabindex="0" hidden>
        ${cards.admin}
      </div>
      <div class="as-panel" id="as-panel-words" role="tabpanel" aria-labelledby="as-tab-words" tabindex="0" hidden>
        <section class="acc-card" id="as-words-mount"></section>
      </div>
    </div>
    ${cards.dialogs}
  `

  const titleEl = dialog.querySelector<HTMLElement>('#as-dialog-title')!
  const bodyEl = dialog.querySelector<HTMLElement>('.as-body')!
  const closeBtn = dialog.querySelector<HTMLButtonElement>('[data-as-close]')!
  const tabButtons = SECTIONS.map((s) => dialog.querySelector<HTMLButtonElement>(`#as-tab-${s}`)!)
  const panelEls = SECTIONS.map((s) => dialog.querySelector<HTMLElement>(`#as-panel-${s}`)!)

  const applySection = (requested: AccountSettingsSection, focusTab = false, notify = false) => {
    const resolved: AccountSettingsSection = (requested === 'admin' || requested === 'words') && !adminVisible ? 'account' : requested
    currentSection = resolved
    titleEl.textContent = words.titles[resolved]
    SECTIONS.forEach((sec, i) => {
      const selected = sec === resolved
      const tab = tabButtons[i]
      const panel = panelEls[i]
      tab.setAttribute('aria-selected', String(selected))
      tab.tabIndex = selected ? 0 : -1
      panel.hidden = !selected
    })
    if (resolved === 'words') ensureWordsMounted()
    bodyEl.scrollTop = 0
    if (focusTab) tabButtons[SECTIONS.indexOf(resolved)]?.focus({ preventScroll: true })
    if (notify) opts.onSectionChange?.(resolved)
  }

  const tryFocusAvatar = () => {
    if (!pendingFocusAvatar || currentSection !== 'account' || closing) return
    if (core.focusAvatar()) pendingFocusAvatar = false
  }
  let requestedSection: AccountSettingsSection = opts.section
  let wordsCleanup: (() => void) | null = null
  let wordsLoading = false
  const ensureWordsMounted = () => {
    if (!adminVisible || wordsCleanup || wordsLoading) return
    wordsLoading = true
    const mount = dialog.querySelector<HTMLElement>('#as-words-mount')
    if (!mount) { wordsLoading = false; return }
    mount.textContent = 'Loading words…'
    void import('./copyWordsTab').then(({ mountWordsTab }) => {
      wordsLoading = false
      if (closing || !adminVisible || wordsCleanup) return
      wordsCleanup = mountWordsTab(mount, { onOpenCopyEdit: opts.onOpenCopyEdit })
    }).catch(() => {
      wordsLoading = false
      if (!closing) mount.textContent = 'Could not load site words.'
    })
  }
  const core = wireCore(dialog, {
    surface: opts.surface,
    settings: opts.settings,
    settingsMount: dialog.querySelector<HTMLElement>('#as-settings-mount')!,
    onOpenCottageThing: opts.onOpenCottageThing,
    onProfileVisible: () => requestAnimationFrame(tryFocusAvatar),
    onAdminChange: (isAdmin) => {
      adminVisible = isAdmin
      const adminTab = dialog.querySelector<HTMLButtonElement>('#as-tab-admin')!
      const wordsTab = dialog.querySelector<HTMLButtonElement>('#as-tab-words')!
      adminTab.hidden = !isAdmin
      wordsTab.hidden = !isAdmin
      if (isAdmin && (requestedSection === 'admin' || requestedSection === 'words') && currentSection !== requestedSection) {
        applySection(requestedSection, false, false)
      } else if (!isAdmin && (currentSection === 'admin' || currentSection === 'words')) {
        const hadFocus = document.activeElement === adminTab || document.activeElement === wordsTab
          || panelEls[2].contains(document.activeElement) || panelEls[3].contains(document.activeElement)
        applySection('account', hadFocus, true)
      }
      if (!isAdmin && wordsCleanup) { wordsCleanup(); wordsCleanup = null }
      if (isAdmin && currentSection === 'words') ensureWordsMounted()
    },
  })

  tabButtons.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      pendingFocusAvatar = false
      requestedSection = SECTIONS[i]
      applySection(SECTIONS[i], false, true)
    })
  })

  const tablist = dialog.querySelector<HTMLElement>('.as-tabs')!
  tablist.addEventListener('keydown', (e) => {
    const visibleTabs = tabButtons.filter((b) => !b.hidden)
    const idx = visibleTabs.indexOf(document.activeElement as HTMLButtonElement)
    if (idx < 0) return
    let target: HTMLButtonElement | undefined
    if (e.key === 'ArrowRight') target = visibleTabs[(idx + 1) % visibleTabs.length]
    else if (e.key === 'ArrowLeft') target = visibleTabs[(idx - 1 + visibleTabs.length) % visibleTabs.length]
    else if (e.key === 'Home') target = visibleTabs[0]
    else if (e.key === 'End') target = visibleTabs[visibleTabs.length - 1]
    if (!target) return
    e.preventDefault()
    pendingFocusAvatar = false
    const sec = target.dataset.asTab as AccountSettingsSection
    requestedSection = sec
    applySection(sec, true, true)
  })

  let restoreFocusOnClose = true
  const finishClose = () => {
    if (closing) return
    closing = true
    wordsCleanup?.()
    wordsCleanup = null
    core.destroy()
    dialog.remove()
    if (activeOverlay === controller) activeOverlay = null
    opts.onClose?.()
    if (restoreFocusOnClose) {
      const fallback = document.querySelector<HTMLElement>(opts.surface === 'cottage' ? '#cottage-menu-btn' : '#menu-btn')
      const dest = trigger && trigger.isConnected ? trigger : fallback
      dest?.focus({ preventScroll: true })
    }
  }

  closeBtn.addEventListener('click', () => dialog.close())
  dialog.addEventListener('keydown', (e) => {
    // Wrap Tab / Shift+Tab cleanly inside the outer dialog when no nested modal owns focus.
    if (e.key !== 'Tab' || dialog.querySelector('dialog[open]')) return
    const focusables = [...dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((el) => el.offsetParent !== null && !el.closest('[hidden]') && !el.closest('dialog:not([open])'))
    if (!focusables.length) return
    const first = focusables[0]!
    const last = focusables[focusables.length - 1]!
    const active = document.activeElement
    if (e.shiftKey && (active === first || !dialog.contains(active))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
      e.preventDefault()
      first.focus()
    }
  })
  dialog.addEventListener('cancel', (e) => {
    // Only close the outer dialog when no nested modal dialog owns the Escape press.
    if (e.target !== dialog) return
    e.stopPropagation()
  })
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close()
  })
  dialog.addEventListener('close', (e) => {
    if (e.target !== dialog) return
    finishClose()
  })

  document.body.append(dialog)
  applySection(opts.section, false, false)
  dialog.showModal()
  if (pendingFocusAvatar) {
    requestAnimationFrame(tryFocusAvatar)
    if (pendingFocusAvatar) tabButtons[SECTIONS.indexOf(currentSection)]?.focus({ preventScroll: true })
  } else {
    // Place initial focus on the active tab so keyboard users immediately know where they are.
    tabButtons[SECTIONS.indexOf(currentSection)]?.focus({ preventScroll: true })
  }

  const controller: OverlayController = {
    get isOpen() { return dialog.open && !closing },
    get section() { return currentSection },
    setSection(sec, focus) {
      requestedSection = sec
      pendingFocusAvatar = focus === 'avatar' && sec === 'account'
      applySection(sec, !pendingFocusAvatar, false)
      if (pendingFocusAvatar) requestAnimationFrame(tryFocusAvatar)
    },
    syncSettings: () => core.syncSettings(),
    close(restore = true) {
      restoreFocusOnClose = restore
      if (dialog.open) dialog.close()
      else finishClose()
    },
  }
  activeOverlay = controller
  return controller
}

/** Mounts the exact same Account, Admin, and Settings module inline on /account/. */
export function mountAccountSettingsPage(
  root: HTMLElement,
  opts: { settings: SettingsAdapter; initialHash?: string },
): () => void {
  const hash = (opts.initialHash ?? '').replace(/^#\/?/, '').toLowerCase()
  const startSettings = hash === 'settings'
  const startWords = hash === 'words'
  const cards = accountCardsMarkup(false)
  root.classList.add('as-root')
  root.dataset.surface = 'page'
  root.innerHTML = `
    <div class="as-page-tabs" role="tablist" aria-label="${esc(words.tabsLabel)}">
      <button type="button" class="as-page-tab" id="as-page-tab-account" role="tab" aria-controls="as-page-account" aria-selected="${!startSettings && !startWords}">${esc(words.tabs.account)}</button>
      <button type="button" class="as-page-tab" id="as-page-tab-settings" role="tab" aria-controls="as-page-settings" aria-selected="${startSettings}">${esc(words.tabs.settings)}</button>
      <button type="button" class="as-page-tab" id="as-page-tab-words" role="tab" aria-controls="as-page-words" aria-selected="${startWords}" hidden>${esc(words.tabs.words)}</button>
    </div>
    <div id="as-page-account" class="as-panel" role="tabpanel" aria-labelledby="as-page-tab-account"${startSettings || startWords ? ' hidden' : ''}>
      ${cards.account}
      ${cards.admin}
    </div>
    <div id="as-page-settings" class="as-panel" role="tabpanel" aria-labelledby="as-page-tab-settings"${startSettings ? '' : ' hidden'}>
      <section class="acc-card" aria-labelledby="as-page-settings-title">
        <h2 id="as-page-settings-title">${esc(words.titles.settings)}</h2>
        <div id="as-page-settings-mount"></div>
      </section>
    </div>
    <div id="as-page-words" class="as-panel" role="tabpanel" aria-labelledby="as-page-tab-words"${startWords ? '' : ' hidden'}>
      <section class="acc-card" id="as-page-words-mount"></section>
    </div>
    ${cards.dialogs}
  `

  const tabAccount = root.querySelector<HTMLButtonElement>('#as-page-tab-account')!
  const tabSettings = root.querySelector<HTMLButtonElement>('#as-page-tab-settings')!
  const tabWords = root.querySelector<HTMLButtonElement>('#as-page-tab-words')!
  const panelAccount = root.querySelector<HTMLElement>('#as-page-account')!
  const panelSettings = root.querySelector<HTMLElement>('#as-page-settings')!
  const panelWords = root.querySelector<HTMLElement>('#as-page-words')!
  let pageAdmin = false
  let pageWordsCleanup: (() => void) | null = null
  let pageWordsLoading = false

  const ensurePageWords = () => {
    if (!pageAdmin || pageWordsCleanup || pageWordsLoading) return
    pageWordsLoading = true
    const mount = root.querySelector<HTMLElement>('#as-page-words-mount')!
    mount.textContent = 'Loading words…'
    void import('./copyWordsTab').then(({ mountWordsTab }) => {
      pageWordsLoading = false
      if (!pageAdmin || pageWordsCleanup) return
      pageWordsCleanup = mountWordsTab(mount)
    }).catch(() => {
      pageWordsLoading = false
      mount.textContent = 'Could not load site words.'
    })
  }

  const setTab = (which: 'account' | 'settings' | 'words') => {
    const resolved = which === 'words' && !pageAdmin ? 'account' : which
    const tabs: Array<['account' | 'settings' | 'words', HTMLButtonElement, HTMLElement]> = [
      ['account', tabAccount, panelAccount],
      ['settings', tabSettings, panelSettings],
      ['words', tabWords, panelWords],
    ]
    for (const [id, tab, panel] of tabs) {
      const sel = id === resolved
      tab.setAttribute('aria-selected', String(sel))
      tab.tabIndex = sel ? 0 : -1
      panel.hidden = !sel
    }
    if (resolved === 'words') ensurePageWords()
  }
  setTab(startSettings ? 'settings' : startWords ? 'words' : 'account')
  tabAccount.addEventListener('click', () => setTab('account'))
  tabSettings.addEventListener('click', () => setTab('settings'))
  tabWords.addEventListener('click', () => setTab('words'))
  root.querySelector<HTMLElement>('.as-page-tabs')!.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const visible = [tabAccount, tabSettings, tabWords].filter((t) => !t.hidden)
    const idx = Math.max(0, visible.findIndex((t) => t.getAttribute('aria-selected') === 'true'))
    const nextTab = visible[(idx + (e.key === 'ArrowRight' ? 1 : visible.length - 1)) % visible.length]!
    const which = nextTab === tabSettings ? 'settings' : nextTab === tabWords ? 'words' : 'account'
    setTab(which)
    nextTab.focus()
  })

  const core = wireCore(root, {
    surface: 'page',
    settings: opts.settings,
    settingsMount: root.querySelector<HTMLElement>('#as-page-settings-mount')!,
    initialPrivacy: hash === 'privacy',
    onAdminChange: (isAdmin) => {
      pageAdmin = isAdmin
      tabWords.hidden = !isAdmin
      if (isAdmin && location.hash.replace(/^#\/?/, '').toLowerCase() === 'words') {
        setTab('words')
      } else if (!isAdmin) {
        if (tabWords.getAttribute('aria-selected') === 'true') setTab('account')
        pageWordsCleanup?.()
        pageWordsCleanup = null
      }
      if (isAdmin && hash === 'admin') {
        root.querySelector<HTMLElement>('#cottage-admin-card')?.scrollIntoView({ behavior: 'smooth' })
      }
    },
  })

  const onHash = () => {
    const next = location.hash.replace(/^#\/?/, '').toLowerCase()
    if (next === 'settings') setTab('settings')
    else if (next === 'words') setTab('words')
    else if (next === 'account' || next === 'privacy' || next === 'admin') setTab('account')
  }
  window.addEventListener('hashchange', onHash)

  return () => {
    window.removeEventListener('hashchange', onHash)
    pageWordsCleanup?.()
    pageWordsCleanup = null
    core.destroy()
  }
}

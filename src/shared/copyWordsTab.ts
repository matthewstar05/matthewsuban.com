/**
 * Admin "Words" tab inside the Settings & Account overlay (task 112).
 * Loads both island and cottage copy registries so every static string can be searched, compared
 * against its original, edited, reverted, or restored from its last 20 changes.
 */
import './copyEditor.css'
import {
  escCopy,
  fetchCopyWithHistory,
  getCopyEntries,
  getCopyOverrideMap,
  isCopyOverridden,
  registerCopyRoot,
  registerIslandCopy,
  saveCopyChange,
  subscribeCopy,
  type CopyHistoryMap,
} from './copyOverrides'
import { openCopyKeyEditor } from './copyEditor'

export interface WordsTabOptions {
  onOpenCopyEdit?: () => void
}

const formatTime = (ms: number) =>
  ms ? new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms)) : ''

export function mountWordsTab(root: HTMLElement, opts: WordsTabOptions = {}): () => void {
  let disposed = false
  let query = ''
  let onlyEdited = false
  let history: CopyHistoryMap = {}
  let statusText = 'Loading words…'
  const openHistory = new Set<string>()
  const busyKeys = new Set<string>()

  root.innerHTML = `
    <div class="cw-top">
      <div>
        <h2 style="margin:0 0 0.2rem">Site words</h2>
        <p class="acc-muted" data-cw-summary style="margin:0">Search every static label, bio, and card description across the island and cottage.</p>
      </div>
      ${opts.onOpenCopyEdit ? '<button type="button" class="acc-btn" data-cw-edit-mode>✎ edit on page</button>' : ''}
    </div>
    <div class="cw-controls">
      <input class="cw-search" type="search" data-cw-search placeholder="Search keys or words…" aria-label="Search site words" />
      <div class="cw-filters" role="group" aria-label="Filter words">
        <button type="button" class="cw-pill" data-cw-filter="all" aria-pressed="true">all</button>
        <button type="button" class="cw-pill" data-cw-filter="edited" aria-pressed="false">edited</button>
      </div>
    </div>
    <p class="acc-status" role="status" aria-live="polite" data-cw-status>${escCopy(statusText)}</p>
    <div class="cw-list" data-cw-list></div>
  `

  const summaryEl = root.querySelector<HTMLElement>('[data-cw-summary]')!
  const searchEl = root.querySelector<HTMLInputElement>('[data-cw-search]')!
  const allBtn = root.querySelector<HTMLButtonElement>('[data-cw-filter="all"]')!
  const editedBtn = root.querySelector<HTMLButtonElement>('[data-cw-filter="edited"]')!
  const statusEl = root.querySelector<HTMLElement>('[data-cw-status]')!
  const listEl = root.querySelector<HTMLElement>('[data-cw-list]')!

  const render = () => {
    if (disposed) return
    const entries = getCopyEntries()
    const map = getCopyOverrideMap()
    const editedCount = entries.filter((e) => Object.hasOwn(map, e.key)).length
    summaryEl.textContent = `${entries.length} keys · ${editedCount} edited`
    allBtn.textContent = `all (${entries.length})`
    editedBtn.textContent = `edited (${editedCount})`
    allBtn.setAttribute('aria-pressed', String(!onlyEdited))
    editedBtn.setAttribute('aria-pressed', String(onlyEdited))
    statusEl.textContent = statusText

    const q = query.trim().toLowerCase()
    const filtered = entries.filter((e) => {
      const edited = Object.hasOwn(map, e.key)
      if (onlyEdited && !edited) return false
      if (!q) return true
      const current = edited ? map[e.key]! : e.original
      return e.key.toLowerCase().includes(q)
        || e.group.toLowerCase().includes(q)
        || e.original.toLowerCase().includes(q)
        || current.toLowerCase().includes(q)
    })

    if (!filtered.length) {
      listEl.innerHTML = `<p class="cw-empty">${onlyEdited ? 'No edited words match.' : 'No matching keys.'}</p>`
      return
    }

    listEl.innerHTML = filtered.map((entry) => {
      const edited = isCopyOverridden(entry.key)
      const current = edited ? map[entry.key]! : entry.original
      const hist = history[entry.key] ?? []
      const histOpen = openHistory.has(entry.key)
      const busy = busyKeys.has(entry.key)
      return `<article class="cw-row${edited ? ' is-edited' : ''}" data-cw-key="${escCopy(entry.key)}">
        <div class="cw-row-head">
          <span class="cw-row-key">${escCopy(entry.key)}</span>
          <span class="cw-group">${escCopy(entry.group)}</span>
          ${edited ? '<span class="ce-badge">edited</span>' : ''}
        </div>
        <div class="cw-compare">
          <div class="cw-col"><span class="cw-col-label">original</span>${escCopy(entry.original || '(empty)')}</div>
          <div class="cw-col"><span class="cw-col-label">current</span>${escCopy(current || '(empty)')}</div>
        </div>
        <div class="cw-row-acts">
          <button type="button" class="acc-mini" data-cw-edit="${escCopy(entry.key)}"${busy ? ' disabled' : ''}>Edit</button>
          ${edited ? `<button type="button" class="acc-mini danger" data-cw-revert="${escCopy(entry.key)}"${busy ? ' disabled' : ''}>Revert</button>` : ''}
          ${hist.length ? `<button type="button" class="acc-mini" data-cw-hist="${escCopy(entry.key)}" aria-expanded="${histOpen}">History (${hist.length})</button>` : ''}
        </div>
        ${histOpen && hist.length ? `<ul class="ce-hist-list">${hist.map((h, i) => {
          const shown = h.value === null ? `(original) ${entry.original}` : h.value
          const clipped = shown.length > 140 ? `${shown.slice(0, 140)}…` : shown
          return `<li class="ce-hist-item"><div><span class="ce-hist-time">${escCopy(formatTime(h.at))}</span><span class="ce-hist-val">${escCopy(clipped)}</span></div><button type="button" class="ce-btn" data-cw-restore="${escCopy(entry.key)}" data-cw-idx="${i}"${busy ? ' disabled' : ''}>restore</button></li>`
        }).join('')}</ul>` : ''}
      </article>`
    }).join('')
  }

  const loadAll = async () => {
    registerIslandCopy()
    try {
      const { registerCottageCopy } = await import('../cottage/content')
      registerCottageCopy(registerCopyRoot)
    } catch { /* cottage registry optional if chunk fails */ }
    if (disposed) return
    render()
    const snap = await fetchCopyWithHistory()
    if (disposed) return
    if (snap) {
      history = snap.history
      statusText = ''
    } else {
      statusText = 'Showing local defaults (could not reach Firestore).'
    }
    render()
  }

  const runSave = async (key: string, val: string | null, doneMsg: string) => {
    if (busyKeys.has(key)) return
    busyKeys.add(key)
    statusText = 'Saving…'
    render()
    try {
      const res = await saveCopyChange(key, val)
      history = res.history
      statusText = doneMsg
    } catch (err) {
      statusText = err instanceof Error ? err.message : 'Could not save.'
    } finally {
      busyKeys.delete(key)
      render()
    }
  }

  const onSearch = () => { query = searchEl.value; render() }
  const onAll = () => { onlyEdited = false; render() }
  const onEdited = () => { onlyEdited = true; render() }
  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement
    const editModeBtn = target.closest('[data-cw-edit-mode]')
    if (editModeBtn) { opts.onOpenCopyEdit?.(); return }
    const editBtn = target.closest<HTMLButtonElement>('[data-cw-edit]')
    if (editBtn) {
      const key = editBtn.dataset.cwEdit!
      void openCopyKeyEditor(key, {
        forceDialog: true,
        returnFocus: editBtn,
        initialHistory: history[key],
        onSaved: () => {
          void fetchCopyWithHistory().then((snap) => {
            if (snap && !disposed) {
              history = snap.history
              statusText = `Saved ${key}.`
              render()
            }
          })
        },
      })
      return
    }
    const revertBtn = target.closest<HTMLButtonElement>('[data-cw-revert]')
    if (revertBtn) {
      const key = revertBtn.dataset.cwRevert!
      void runSave(key, null, `Reverted ${key} to original.`)
      return
    }
    const histBtn = target.closest<HTMLButtonElement>('[data-cw-hist]')
    if (histBtn) {
      const key = histBtn.dataset.cwHist!
      if (openHistory.has(key)) openHistory.delete(key)
      else openHistory.add(key)
      render()
      return
    }
    const restoreBtn = target.closest<HTMLButtonElement>('[data-cw-restore]')
    if (restoreBtn) {
      const key = restoreBtn.dataset.cwRestore!
      const item = history[key]?.[Number(restoreBtn.dataset.cwIdx)]
      if (item) void runSave(key, item.value, `Restored ${key}.`)
    }
  }

  searchEl.addEventListener('input', onSearch)
  allBtn.addEventListener('click', onAll)
  editedBtn.addEventListener('click', onEdited)
  root.addEventListener('click', onClick)
  const stopSub = subscribeCopy(render)
  void loadAll()

  return () => {
    disposed = true
    stopSub()
    searchEl.removeEventListener('input', onSearch)
    allBtn.removeEventListener('click', onAll)
    editedBtn.removeEventListener('click', onEdited)
    root.removeEventListener('click', onClick)
  }
}

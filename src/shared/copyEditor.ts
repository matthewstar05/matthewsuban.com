/**
 * Admin inline word-editing mode (task 112), loaded lazily when the admin enables "✎ edit words"
 * or opens the Words tab editor.
 */
import './copyEditor.css'
import {
  cleanCopyValue,
  escCopy,
  fetchCopyWithHistory,
  formatCopyInline,
  getCopyEntry,
  isCopyOverridden,
  saveCopyChange,
  type CopyHistoryItem,
} from './copyOverrides'

interface EditorConfig {
  onOpenWordsTab?: () => void
  onModeChange?: (on: boolean) => void
}

let editMode = false
let config: EditorConfig = {}
let bar: HTMLElement | null = null
let activeClose: ((restoreFocus?: boolean) => void) | null = null
const addedTabindex = new Set<HTMLElement>()
let listenersWired = false

const formatTime = (ms: number) =>
  ms ? new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms)) : ''

export function configureCopyEditor(next: EditorConfig) {
  config = { ...config, ...next }
}

export const isCopyEditMode = (): boolean => editMode

function makeTabbable() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-copy-key]')) {
    if (el.closest('svg, .as-dialog, .ce-popover, .ce-dialog, .ce-bar')) continue
    const interactive = el.matches('a[href], button, input, select, textarea, [tabindex]')
    if (interactive) continue
    el.tabIndex = 0
    addedTabindex.add(el)
  }
}

function clearTabbable() {
  for (const el of addedTabindex) {
    if (el.isConnected) el.removeAttribute('tabindex')
  }
  addedTabindex.clear()
}

export function syncCopyEditOverlays() {
  if (!editMode) return
  clearTabbable()
  makeTabbable()
}

function ensureBar() {
  if (bar) return bar
  bar = document.createElement('div')
  bar.className = 'ce-bar'
  bar.setAttribute('role', 'region')
  bar.setAttribute('aria-label', 'Edit words mode')
  bar.innerHTML = `<span class="ce-bar-note">✎ editing words</span>
    <button type="button" class="ce-bar-btn" data-ce-words>all keys</button>
    <button type="button" class="ce-bar-btn primary" data-ce-done>done</button>`
  bar.querySelector<HTMLButtonElement>('[data-ce-words]')!.addEventListener('click', () => {
    config.onOpenWordsTab?.()
  })
  bar.querySelector<HTMLButtonElement>('[data-ce-done]')!.addEventListener('click', () => {
    setCopyEditMode(false)
  })
  document.body.append(bar)
  return bar
}

function findEditableTarget(target: EventTarget | null): { key: string; el: Element } | null {
  if (!(target instanceof Element)) return null
  if (target.closest('[data-copy-editor-open], .ce-bar, .as-dialog')) return null
  const direct = target.closest('[data-copy-key]')
  if (direct) {
    const key = direct.getAttribute('data-copy-key')
    if (key && getCopyEntry(key)) return { key, el: direct }
  }
  const mapLabel = target.closest('.mp-label')
  if (mapLabel) {
    const textEl = mapLabel.querySelector('[data-copy-key]')
    const key = textEl?.getAttribute('data-copy-key')
    if (key && getCopyEntry(key)) return { key, el: textEl! }
  }
  return null
}

function onCaptureClick(e: MouseEvent) {
  if (!editMode) return
  const found = findEditableTarget(e.target)
  if (!found) return
  e.preventDefault()
  e.stopPropagation()
  void openCopyKeyEditor(found.key, {
    anchor: found.el,
    returnFocus: found.el instanceof HTMLElement ? found.el : null,
  })
}

function onCaptureKeydown(e: KeyboardEvent) {
  if (!editMode) return
  if (e.key !== 'Enter' && e.key !== ' ') return
  if (document.querySelector('[data-copy-editor-open]')) return
  const target = e.target as Element | null
  if (!target || target.closest('input, textarea, select, [data-copy-editor-open], .ce-bar, .as-dialog')) return
  const found = findEditableTarget(target)
  if (!found) return
  e.preventDefault()
  e.stopPropagation()
  void openCopyKeyEditor(found.key, {
    anchor: found.el,
    returnFocus: found.el instanceof HTMLElement ? found.el : null,
  })
}

function wireListeners() {
  if (listenersWired) return
  listenersWired = true
  document.addEventListener('click', onCaptureClick, true)
  document.addEventListener('keydown', onCaptureKeydown, true)
}

export function setCopyEditMode(on: boolean) {
  if (on === editMode) return
  editMode = on
  document.body.classList.toggle('copy-edit-mode', on)
  if (on) {
    wireListeners()
    ensureBar().hidden = false
    makeTabbable()
  } else {
    activeClose?.(false)
    clearTabbable()
    if (bar) bar.hidden = true
  }
  config.onModeChange?.(on)
}

export interface OpenEditorOptions {
  anchor?: Element | null
  returnFocus?: HTMLElement | null
  forceDialog?: boolean
  initialHistory?: CopyHistoryItem[]
  onSaved?: () => void
}

/**
 * Opens an in-place popover for short text, or a modal dialog with live sanitized preview for long text
 * (or whenever `forceDialog` is true, such as from the Words tab).
 */
export async function openCopyKeyEditor(key: string, opts: OpenEditorOptions = {}): Promise<void> {
  const entry = getCopyEntry(key)
  if (!entry) return
  activeClose?.(false)

  const useDialog = Boolean(opts.forceDialog || entry.multiline || !opts.anchor)
  const initial = String(entry.target[entry.prop] ?? entry.original)
  const overridden = isCopyOverridden(key)

  const container = useDialog ? document.createElement('dialog') : document.createElement('div')
  container.className = useDialog ? 'ce-dialog' : 'ce-popover'
  container.setAttribute('data-copy-editor-open', '')
  container.setAttribute('aria-label', `Edit ${key}`)
  if (!useDialog) container.setAttribute('role', 'dialog')

  container.innerHTML = `
    <form class="ce-form" novalidate>
      <div class="ce-head">
        <span class="ce-key">${escCopy(key)}</span>
        ${overridden ? '<span class="ce-badge">edited</span>' : ''}
      </div>
      ${entry.multiline
        ? `<textarea class="ce-textarea" name="val" rows="5" maxlength="${entry.maxLen}" aria-label="Text for ${escCopy(key)}"></textarea>`
        : `<input class="ce-input" name="val" type="text" maxlength="${entry.maxLen}" aria-label="Text for ${escCopy(key)}" />`}
      <div class="ce-meta">
        <span class="ce-hint">${entry.multiline ? 'Supports **bold**, *italic*, and [links](https://…). Raw HTML shows as plain text.' : 'Plain text. HTML shows as harmless text.'}</span>
        <span class="ce-count" data-ce-count></span>
      </div>
      ${entry.multiline ? `<div class="ce-preview-box"><span class="ce-preview-label">Preview</span><div class="ce-preview" data-ce-preview></div></div>` : ''}
      <p class="ce-error" role="alert" data-ce-error></p>
      <div class="ce-actions">
        <button type="button" class="ce-btn" data-ce-reset${overridden ? '' : ' disabled'}>back to original</button>
        <span class="ce-spacer"></span>
        <button type="button" class="ce-btn" data-ce-cancel>Cancel</button>
        <button type="submit" class="ce-btn primary" data-ce-save>Save</button>
      </div>
      <details class="ce-history" data-ce-history>
        <summary>History (last 20 changes)</summary>
        <ul class="ce-hist-list" data-ce-hist-list><li class="ce-hist-item"><span class="ce-hist-val">Open to load history…</span></li></ul>
      </details>
    </form>
  `

  const form = container.querySelector<HTMLFormElement>('.ce-form')!
  const field = form.querySelector<HTMLInputElement | HTMLTextAreaElement>('[name="val"]')!
  const countEl = form.querySelector<HTMLElement>('[data-ce-count]')!
  const previewEl = form.querySelector<HTMLElement>('[data-ce-preview]')
  const errorEl = form.querySelector<HTMLElement>('[data-ce-error]')!
  const resetBtn = form.querySelector<HTMLButtonElement>('[data-ce-reset]')!
  const cancelBtn = form.querySelector<HTMLButtonElement>('[data-ce-cancel]')!
  const saveBtn = form.querySelector<HTMLButtonElement>('[data-ce-save]')!
  const histDetails = form.querySelector<HTMLDetailsElement>('[data-ce-history]')!
  const histList = form.querySelector<HTMLElement>('[data-ce-hist-list]')!

  field.value = initial

  const syncUi = () => {
    const len = field.value.length
    countEl.textContent = `${len} / ${entry.maxLen}`
    countEl.classList.toggle('over', len > entry.maxLen)
    resetBtn.disabled = !isCopyOverridden(key) && field.value === entry.original
    if (previewEl) previewEl.innerHTML = formatCopyInline(field.value, true)
  }
  syncUi()
  field.addEventListener('input', syncUi)

  let closed = false
  let busy = false
  let historyLoaded = false

  const close = (restoreFocus = true) => {
    if (closed) return
    closed = true
    if (activeClose === close) activeClose = null
    document.removeEventListener('keydown', onEscape, true)
    document.removeEventListener('pointerdown', onOutside, true)
    if (useDialog && (container as HTMLDialogElement).open) (container as HTMLDialogElement).close()
    container.remove()
    if (restoreFocus && opts.returnFocus?.isConnected) {
      opts.returnFocus.focus({ preventScroll: true })
    }
  }
  activeClose = close

  const onEscape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close(true)
  }

  const onOutside = (e: PointerEvent) => {
    if (useDialog || busy) return
    if (e.target instanceof Node && container.contains(e.target)) return
    close(false)
  }

  document.addEventListener('keydown', onEscape, true)
  if (!useDialog) document.addEventListener('pointerdown', onOutside, true)

  const renderHistory = (items: CopyHistoryItem[]) => {
    if (!items.length) {
      histList.innerHTML = '<li class="ce-hist-item"><span class="ce-hist-val">No previous changes yet.</span></li>'
      return
    }
    histList.innerHTML = items.map((item, idx) => {
      const shown = item.value === null ? `(original) ${entry.original}` : item.value
      const clipped = shown.length > 120 ? `${shown.slice(0, 120)}…` : shown
      return `<li class="ce-hist-item">
        <div><span class="ce-hist-time">${escCopy(formatTime(item.at))}</span><span class="ce-hist-val">${escCopy(clipped)}</span></div>
        <button type="button" class="ce-btn" data-ce-restore="${idx}">restore</button>
      </li>`
    }).join('')
    histList.querySelectorAll<HTMLButtonElement>('[data-ce-restore]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = items[Number(btn.dataset.ceRestore)]
        if (!picked) return
        void commit(picked.value)
      })
    })
  }

  if (opts.initialHistory) {
    historyLoaded = true
    renderHistory(opts.initialHistory)
  }
  histDetails.addEventListener('toggle', () => {
    if (!histDetails.open || historyLoaded) return
    historyLoaded = true
    histList.innerHTML = '<li class="ce-hist-item"><span class="ce-hist-val">Loading…</span></li>'
    void fetchCopyWithHistory().then((res) => {
      if (closed) return
      renderHistory(res?.history[key] ?? [])
    }).catch(() => {
      if (!closed) histList.innerHTML = '<li class="ce-hist-item"><span class="ce-hist-val">Could not load history.</span></li>'
    })
  })

  const commit = async (val: string | null) => {
    if (busy) return
    errorEl.textContent = ''
    if (val !== null) {
      const cleaned = cleanCopyValue(val, entry.multiline, entry.maxLen + 1)
      if (cleaned.length > entry.maxLen) {
        errorEl.textContent = `Keep this under ${entry.maxLen} characters.`
        field.focus()
        return
      }
      if (!cleaned && entry.original !== '') {
        errorEl.textContent = 'Text cannot be empty. Use "back to original" to reset.'
        field.focus()
        return
      }
    }
    busy = true
    saveBtn.disabled = true
    resetBtn.disabled = true
    cancelBtn.disabled = true
    saveBtn.textContent = 'Saving…'
    try {
      await saveCopyChange(key, val)
      opts.onSaved?.()
      close(true)
    } catch (err) {
      errorEl.textContent = err instanceof Error ? err.message : 'Could not save.'
      busy = false
      saveBtn.disabled = false
      cancelBtn.disabled = false
      saveBtn.textContent = 'Save'
      syncUi()
      field.focus()
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    void commit(field.value)
  })
  resetBtn.addEventListener('click', () => { void commit(null) })
  cancelBtn.addEventListener('click', () => close(true))
  if (useDialog) {
    container.addEventListener('cancel', (e) => {
      e.preventDefault()
      e.stopPropagation()
      close(true)
    })
    container.addEventListener('click', (e) => {
      if (e.target === container && !busy) close(true)
    })
  }

  document.body.append(container)
  if (useDialog) {
    (container as HTMLDialogElement).showModal()
  } else if (opts.anchor) {
    const r = opts.anchor.getBoundingClientRect()
    const w = Math.min(360, innerWidth - 24)
    const left = Math.max(12, Math.min(innerWidth - w - 12, r.left))
    container.style.width = `${w}px`
    container.style.left = `${left}px`
    container.style.top = `${Math.max(12, r.bottom + 8)}px`
    const box = container.getBoundingClientRect()
    if (box.bottom > innerHeight - 12) {
      container.style.top = `${Math.max(12, r.top - box.height - 8)}px`
    }
  }
  field.focus({ preventScroll: true })
  field.select()
}

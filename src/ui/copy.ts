/**
 * Copy buttons (`<button data-copy="text">`, the contact panel's email rows): copy the text, say "copied ✓" on the
 * button for a moment, and announce it in the nearest `[data-copy-status]` live region.
 */
let mounted = false

export function mountCopyButtons() {
  if (mounted) return
  mounted = true
  document.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-copy]')
    if (!btn) return
    const text = btn.dataset.copy ?? ''
    const ok = await copy(text)
    const status = btn.closest('#panel-body, #simple')?.querySelector<HTMLElement>('[data-copy-status]')
    if (status) status.textContent = ok ? `Copied ${text}` : `Couldn't copy. The address is ${text}`
    if (!ok) return
    btn.textContent = 'copied ✓'
    btn.classList.add('done')
    clearTimeout(Number(btn.dataset.timer))
    btn.dataset.timer = String(setTimeout(() => { btn.textContent = 'copy'; btn.classList.remove('done') }, 1800))
  })
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // older browsers, or no clipboard permission: the old select-and-copy way
    const t = document.createElement('textarea')
    t.value = text
    t.setAttribute('readonly', '')
    Object.assign(t.style, { position: 'fixed', opacity: '0', pointerEvents: 'none' })
    document.body.append(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}

/** Add the island account widget after the cottage scene has started. */
export function mountCottageSiteMenu(): void {
  const trigger = document.querySelector<HTMLButtonElement>('#cottage-menu-btn')
  const menu = document.querySelector<HTMLElement>('#cottage-site-menu')
  const account = document.querySelector<HTMLElement>('#cottage-account-root')
  if (!trigger || !menu || !account) return

  let open = false
  const items = () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  const setOpen = (next: boolean, focus?: 'first' | 'last') => {
    open = next
    menu.hidden = !open
    trigger.setAttribute('aria-expanded', String(open))
    trigger.setAttribute('aria-label', open ? 'Close site menu' : 'Open site menu')
    if (open && focus) items().at(focus === 'first' ? 0 : -1)?.focus()
  }
  const click = (event: MouseEvent) => {
    if (event.target === trigger || trigger.contains(event.target as Node)) {
      setOpen(!open, 'first')
      return
    }
    if (open && !menu.contains(event.target as Node)) setOpen(false)
  }
  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      trigger.focus()
      return
    }
    if (!open) {
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && event.target === trigger) {
        event.preventDefault()
        setOpen(true, event.key === 'ArrowDown' ? 'first' : 'last')
      }
      return
    }
    const list = items(), index = list.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      list[(index + (event.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault(); list[event.key === 'Home' ? 0 : list.length - 1]?.focus()
    } else if (event.key === ' ' && document.activeElement instanceof HTMLAnchorElement && menu.contains(document.activeElement)) {
      event.preventDefault()
      document.activeElement.click()
    } else if (event.key === 'Tab') setOpen(false)
  }

  document.addEventListener('click', click)
  document.addEventListener('keydown', keydown)
  // Keep Google/Firebase and its supporting chunks off the cottage's first render.
  void import('../shared/islandProfile').then(({ mountIslandProfile }) => mountIslandProfile(account))
    .catch(() => { /* fallback account link remains usable */ })
}

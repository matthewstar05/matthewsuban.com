/**
 * Each deploy renames the site's lazy parts and drops the old files, so a tab opened before a deploy can't load what
 * it hasn't fetched yet (settings, the photo viewer, chess...): those imports 404 and nothing opens. Vite reports each
 * failure as `vite:preloadError`. Nothing reloads under the visitor while they look around: the next time they go
 * somewhere (a hash change) the page reloads onto the new build, and a part they asked for can call
 * `reloadForNewBuild()` when its own load fails.
 */
const KEY = 'ms-stale-build-reload'
const WINDOW_MS = 30_000
let stale = false

/** True once a lazy part failed to load in this tab (most likely a deploy since the page was opened). */
export const isStaleBuild = () => stale

/** Typed words a reload would lose (a chat message, a caption, a name). */
function hasDraft() {
  return [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="email"]',
  )].some((el) => el.value !== el.defaultValue)
}

/**
 * Reloads onto the new build, keeping the address (so `#/settings` opens settings). Skipped while words are typed
 * somewhere, and when this tab already reloaded in the last 30 s: a second failure that soon is an outage, not an
 * old tab. Returns whether it reloaded.
 */
export function reloadForNewBuild(): boolean {
  if (hasDraft()) return false
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < WINDOW_MS) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false // no storage to remember the last reload: never risk a loop
  }
  location.reload()
  return true
}

addEventListener('vite:preloadError', () => { stale = true })
addEventListener('hashchange', () => { if (stale) reloadForNewBuild() })

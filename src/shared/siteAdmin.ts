/**
 * Whether the visitor is signed in as the site's admin (the `admin` custom claim), for things that are only Matthew's
 * for now (The Arcade, until its games are ready). A visitor who has never signed in on this browser has no saved
 * session, so the answer is no without loading Firebase at all; otherwise auth loads and settles first.
 *
 * Only a courtesy gate: whatever it hides is still in the site's code. Writes that matter are the rules' job.
 */
export async function isSiteAdmin(): Promise<boolean> {
  try {
    if (indexedDB.databases && !(await indexedDB.databases()).some((d) => d.name === 'firebaseLocalStorageDb')) return false
  } catch { /* can't tell from here: ask auth */ }
  try {
    const { subscribeAuth } = await import('./auth')
    return await new Promise<boolean>((resolve) => {
      let done = false
      let stop: (() => void) | null = null
      const finish = (admin: boolean) => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve(admin)
        queueMicrotask(() => stop?.())
      }
      // auth that never settles (offline) is a no, not a wait forever
      const timer = setTimeout(() => finish(false), 8000)
      stop = subscribeAuth((s) => { if (!s.loading) finish(s.isAdmin) })
      if (done) stop()
    })
  } catch {
    return false
  }
}

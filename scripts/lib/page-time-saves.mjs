import { actOnUserSave, loadUserSave } from '../../server/saveStore.ts'

/**
 * Fake-clock tests need the save server to live on the page's clock, not the real one.
 * Answers /api/save from the emulator store, at the time the page sent the request.
 */
export async function savesAtPageTime(context, uid) {
  await context.addInitScript(() => {
    const send = window.fetch
    window.fetch = (input, init) => send(input, input === '/api/save'
      ? { ...init, headers: { ...init.headers, 'x-page-time': String(Date.now()) } }
      : init)
  })
  await context.route('**/api/save', async (route) => {
    const body = route.request().postDataJSON()
    const now = Number(route.request().headers()['x-page-time'])
    if (body.op !== 'load' && body.op !== 'act') throw new Error(`unexpected save op: ${body.op}`)
    const data = body.op === 'load'
      ? await loadUserSave(uid, now)
      : await actOnUserSave(uid, body.actions, now, body.branch)
    await route.fulfill({ status: data.staleBranch ? 409 : 200, json: data })
  })
}

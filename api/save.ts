import { archiveConfigured, verifyUserToken } from '../server/firebaseAdmin.ts'
import { BodyTooLarge, readBody } from '../server/requestBody.ts'
import {
  RateLimitedError,
  actOnUserSave,
  deleteUserSave,
  selectUserSave,
  loadUserSave,
  setUserLeaderboardVisibility,
} from '../server/saveStore.ts'
import { ECONOMY } from '../src/shared/economy.ts'
import { normalizeSeen } from '../src/shared/seenVersions.ts'

const isSaveId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)

const NO_STORE = { 'Cache-Control': 'no-store' }

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return Response.json(data, { status, headers: { ...NO_STORE, ...extraHeaders } })
}

export async function POST(request: Request): Promise<Response> {
  if (!archiveConfigured()) {
    return json({ error: 'save_unavailable', message: 'Cloud save is not configured.' }, 503)
  }

  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  const user = token ? await verifyUserToken(token) : null
  if (!user) {
    return json({ error: 'unauthorized', message: 'Sign in again to sync your save.' }, 401)
  }

  let body: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse((await readBody(request, ECONOMY.maxRequestBytes)).toString('utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return json({ error: 'invalid_request', message: 'Expected a JSON object.' }, 400)
    }
    body = parsed as Record<string, unknown>
  } catch (err) {
    return json(
      { error: err instanceof BodyTooLarge ? 'body_too_large' : 'invalid_json', message: 'Invalid save request.' },
      err instanceof BodyTooLarge ? 413 : 400,
    )
  }

  // Never let a caller target another user's save.
  if (Object.hasOwn(body, 'uid') && body.uid !== user.uid) {
    return json({ error: 'forbidden', message: 'You can only change your own save.' }, 403)
  }

  const now = Date.now()
  try {
    switch (body.op) {
      case 'load': {
        const result = await loadUserSave(user.uid, now, normalizeSeen(body.seen))
        return json(result)
      }
      case 'leaderboard_visibility': {
        if (typeof body.show !== 'boolean') return json({ error: 'invalid_visibility' }, 400)
        return json(await setUserLeaderboardVisibility(user.uid, body.show, now))
      }
      case 'act': {
        if (!Array.isArray(body.actions) || body.actions.length < 1 || body.actions.length > ECONOMY.maxActionsPerRequest) {
          return json(
            { error: 'invalid_actions', message: `Send 1 to ${ECONOMY.maxActionsPerRequest} actions per request.` },
            400,
          )
        }
        if (body.branch !== undefined && !isSaveId(body.branch)) {
          return json({ error: 'invalid_branch' }, 400)
        }
        const result = await actOnUserSave(user.uid, body.actions, now, body.branch)
        return json(result, result.staleBranch ? 409 : 200)
      }
      case 'import':
      case 'resolve':
      case 'restore': {
        const op = body.op
        const { id, revision, choice, backupId, save } = body
        const validDecision = isSaveId(id) && isSaveId(revision)
        const validSave = save && typeof save === 'object' && !Array.isArray(save)
        const selection = op === 'restore' && validDecision && isSaveId(backupId)
          ? { op, revision, id, backupId } as const
          : op === 'resolve' && validDecision && validSave && (choice === 'browser' || choice === 'account')
            ? { op, revision, id, choice, save } as const
            : op === 'import' && validSave && (validDecision || (id === undefined && revision === undefined))
              ? { op, revision: validDecision ? revision : undefined, id: validDecision ? id : undefined, save } as const
              : null
        if (!selection) return json({ error: 'invalid_selection', message: 'Check which save you want to keep.' }, 400)
        const result = await selectUserSave(user.uid, selection, now)
        if (!result.ok) {
          return json({ ...result.state, error: result.error, message: result.message }, result.status)
        }
        const clamp = result.state.save.meta.importClamp
        return json({
          ...result.state,
          ...(op === 'import' ? { imported: true, clamped: Boolean(clamp), importClamp: clamp ?? null } : {}),
        })
      }
      case 'delete': {
        await deleteUserSave(user.uid)
        return json({ deleted: true })
      }
      default:
        return json({ error: 'unknown_op', message: 'Unknown save operation.' }, 400)
    }
  } catch (err) {
    if (err instanceof RateLimitedError) {
      return json(
        { error: 'rate_limited', message: err.message, retryAfterMs: err.retryAfterMs },
        429,
        { 'Retry-After': String(Math.max(1, Math.ceil(err.retryAfterMs / 1000))) },
      )
    }
    console.error('[api/save] request failed', err instanceof Error ? err.message : '')
    return json({ error: 'save_error', message: 'Could not reach your cloud save right now.' }, 503)
  }
}

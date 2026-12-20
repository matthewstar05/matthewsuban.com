import {
  AvatarRateLimitedError,
  AvatarValidationError,
  deleteUserAvatar,
  readUserAvatar,
  storeUserAvatar,
} from '../server/avatars.ts'
import { adminFirestore, archiveConfigured, verifyUserToken } from '../server/firebaseAdmin.ts'
import { BodyTooLarge, readBody } from '../server/requestBody.ts'
import { saveNamespace } from '../server/saveStore.ts'
import { AVATAR_MAX_UPLOAD_BYTES, isValidAvatarUid } from '../src/shared/avatarUrl.ts'

const NO_STORE = { 'Cache-Control': 'no-store' }

function json(data: unknown, status = 200, extra?: Record<string, string>): Response {
  return Response.json(data, { status, headers: { ...NO_STORE, ...extra } })
}

function bearerToken(request: Request): string | null {
  return request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] ?? null
}

function requestedUidOverride(url: URL, request: Request): string | null {
  return url.searchParams.get('uid') ?? request.headers.get('x-avatar-uid')
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const uid = url.searchParams.get('uid')
  const version = url.searchParams.get('v')
  if (!isValidAvatarUid(uid)) return json({ error: 'invalid_uid' }, 400)
  if (!archiveConfigured()) return json({ error: 'avatar_unavailable' }, 503)

  try {
    const avatar = await readUserAvatar(await adminFirestore(), saveNamespace(), uid)
    if (!avatar) return new Response(null, { status: 404, headers: NO_STORE })

    const etag = `"${avatar.hash}"`
    const matchesVersion = Boolean(version && version === avatar.hash)
    const cacheControl = matchesVersion
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=60'
    const imageHeaders = {
      'Content-Type': 'image/webp',
      'Cache-Control': cacheControl,
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    }
    const ifNoneMatch = request.headers.get('if-none-match')
    if (ifNoneMatch && ifNoneMatch.split(',').map((s) => s.trim()).includes(etag)) {
      return new Response(null, { status: 304, headers: imageHeaders })
    }
    return new Response(new Uint8Array(avatar.bytes), {
      status: 200,
      headers: { ...imageHeaders, 'Content-Length': String(avatar.bytes.length) },
    })
  } catch (err) {
    console.error('[api/avatar] GET failed', err instanceof Error ? err.message : '')
    return json({ error: 'avatar_unavailable' }, 503)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!archiveConfigured()) return json({ error: 'avatar_unavailable', message: 'Avatar uploads are unavailable right now.' }, 503)
  const token = bearerToken(request)
  const user = token ? await verifyUserToken(token) : null
  if (!user) return json({ error: 'unauthorized', message: 'Sign in again to upload a picture.' }, 401)

  const url = new URL(request.url)
  const override = requestedUidOverride(url, request)
  if (override !== null && override !== user.uid) {
    return json({ error: 'forbidden', message: 'You can only change your own picture.' }, 403)
  }

  const contentType = (request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase()
  if (contentType !== 'image/webp') {
    return json({ error: 'invalid_image_type', message: 'Upload a cropped WebP picture.' }, 415)
  }

  let bytes: Buffer
  try {
    bytes = await readBody(request, AVATAR_MAX_UPLOAD_BYTES)
  } catch (err) {
    if (err instanceof BodyTooLarge) {
      return json({ error: 'image_too_large', message: 'Pictures must be 120 KB or smaller after cropping.' }, 413)
    }
    return json({ error: 'invalid_request', message: 'Could not read the uploaded picture.' }, 400)
  }

  try {
    const saved = await storeUserAvatar(await adminFirestore(), saveNamespace(), user, bytes)
    return json(saved, 200)
  } catch (err) {
    if (err instanceof AvatarValidationError) {
      return json({ error: err.code, message: err.message }, err.status)
    }
    if (err instanceof AvatarRateLimitedError) {
      return json(
        { error: 'rate_limited', message: err.message, retryAfterMs: err.retryAfterMs },
        429,
        { 'Retry-After': String(Math.max(1, Math.ceil(err.retryAfterMs / 1000))) },
      )
    }
    console.error('[api/avatar] POST failed', err instanceof Error ? err.message : '')
    return json({ error: 'avatar_error', message: 'Could not save your picture right now.' }, 503)
  }
}

export async function DELETE(request: Request): Promise<Response> {
  if (!archiveConfigured()) return json({ error: 'avatar_unavailable' }, 503)
  const token = bearerToken(request)
  const user = token ? await verifyUserToken(token) : null
  if (!user) return json({ error: 'unauthorized' }, 401)

  const url = new URL(request.url)
  const override = requestedUidOverride(url, request)
  if (override !== null && override !== user.uid) {
    return json({ error: 'forbidden' }, 403)
  }

  try {
    await deleteUserAvatar(await adminFirestore(), saveNamespace(), user.uid)
    return json({ deleted: true })
  } catch (err) {
    console.error('[api/avatar] DELETE failed', err instanceof Error ? err.message : '')
    return json({ error: 'avatar_error' }, 503)
  }
}

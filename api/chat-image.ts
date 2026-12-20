import {
  ChatImageRateLimitedError,
  ChatImageValidationError,
  deleteChatMessageAndImage,
  readChatImage,
  storeChatImageAndMessage,
} from '../server/chatImages.ts'
import { adminFirestore, archiveConfigured, verifyUserToken } from '../server/firebaseAdmin.ts'
import { BodyTooLarge, readBody } from '../server/requestBody.ts'
import { saveNamespace } from '../server/saveStore.ts'
import {
  CHAT_IMAGE_MAX_UPLOAD_BYTES,
  isValidChatImageId,
  isValidChatMessageId,
} from '../src/shared/chatImage.ts'

const NO_STORE = { 'Cache-Control': 'no-store' }
const MAX_MULTIPART_BYTES = CHAT_IMAGE_MAX_UPLOAD_BYTES + 64 * 1024

function json(data: unknown, status = 200, extra?: Record<string, string>): Response {
  return Response.json(data, { status, headers: { ...NO_STORE, ...extra } })
}

function bearerToken(request: Request): string | null {
  return request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] ?? null
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  const messageId = url.searchParams.get('messageId')
  if (!isValidChatImageId(id)) return json({ error: 'invalid_id' }, 400)
  if (messageId !== null && !isValidChatMessageId(messageId)) return json({ error: 'invalid_message_id' }, 400)
  if (!archiveConfigured()) return json({ error: 'chat_image_unavailable' }, 503)

  try {
    const image = await readChatImage(await adminFirestore(), saveNamespace(), id, messageId)
    if (!image) return new Response(null, { status: 404, headers: NO_STORE })

    const etag = `"${image.sha256}"`
    const headers = {
      'Content-Type': image.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    }
    const ifNoneMatch = request.headers.get('if-none-match')
    if (ifNoneMatch && ifNoneMatch.split(',').map((s) => s.trim()).includes(etag)) {
      return new Response(null, { status: 304, headers })
    }
    return new Response(new Uint8Array(image.bytes), {
      status: 200,
      headers: { ...headers, 'Content-Length': String(image.bytes.length) },
    })
  } catch (err) {
    console.error('[api/chat-image] GET failed', err instanceof Error ? err.message : '')
    return json({ error: 'chat_image_unavailable' }, 503)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!archiveConfigured()) {
    return json({ error: 'chat_image_unavailable', message: 'Pictures are unavailable right now.' }, 503)
  }
  const token = bearerToken(request)
  const user = token ? await verifyUserToken(token) : null
  if (!user) {
    return json({ error: 'unauthorized', message: 'Sign in to share a picture.' }, 401)
  }

  const rawContentType = request.headers.get('content-type') ?? ''
  if (!rawContentType.toLowerCase().startsWith('multipart/form-data')) {
    return json({ error: 'invalid_request', message: 'Upload a picture using multipart form data.' }, 415)
  }

  let bodyBytes: Buffer
  try {
    bodyBytes = await readBody(request, MAX_MULTIPART_BYTES)
  } catch (err) {
    if (err instanceof BodyTooLarge) {
      return json({ error: 'image_too_large', message: 'Prepared pictures must be 1 MB or smaller.' }, 413)
    }
    return json({ error: 'invalid_request', message: 'Could not read the uploaded picture.' }, 400)
  }

  let form: FormData
  try {
    form = await new Response(new Uint8Array(bodyBytes), {
      headers: { 'Content-Type': rawContentType },
    }).formData()
  } catch {
    return json({ error: 'invalid_request', message: 'Could not read the uploaded form.' }, 400)
  }

  if (form.getAll('image').length > 1) {
    return json({ error: 'too_many_images', message: 'Share one picture per message.' }, 400)
  }
  const file = form.get('image')
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return json({ error: 'empty_image', message: 'Attach a picture first.' }, 400)
  }
  const textEntry = form.get('text')
  const text = typeof textEntry === 'string' ? textEntry : ''
  const colorEntry = form.get('color')
  const color = typeof colorEntry === 'string' ? colorEntry : undefined

  const imageBytes = Buffer.from(await file.arrayBuffer())
  try {
    const saved = await storeChatImageAndMessage(await adminFirestore(), saveNamespace(), {
      user,
      bytes: imageBytes,
      declaredType: file.type || '',
      text,
      color,
    })
    return json(saved, 200)
  } catch (err) {
    if (err instanceof ChatImageValidationError) {
      return json({ error: err.code, message: err.message }, err.status)
    }
    if (err instanceof ChatImageRateLimitedError) {
      return json(
        { error: 'rate_limited', window: err.window, message: err.message, retryAfterMs: err.retryAfterMs },
        429,
        { 'Retry-After': String(Math.max(1, Math.ceil(err.retryAfterMs / 1000))) },
      )
    }
    console.error('[api/chat-image] POST failed', err instanceof Error ? err.message : '')
    return json({ error: 'chat_image_error', message: 'Could not share your picture right now.' }, 503)
  }
}

export async function DELETE(request: Request): Promise<Response> {
  if (!archiveConfigured()) return json({ error: 'chat_image_unavailable' }, 503)
  const token = bearerToken(request)
  const user = token ? await verifyUserToken(token) : null
  if (!user) return json({ error: 'unauthorized' }, 401)
  if (!user.admin) return json({ error: 'forbidden' }, 403)

  const url = new URL(request.url)
  const messageId = url.searchParams.get('messageId')
  if (!isValidChatMessageId(messageId)) return json({ error: 'invalid_message_id' }, 400)

  try {
    const result = await deleteChatMessageAndImage(await adminFirestore(), saveNamespace(), messageId)
    return json(result, 200)
  } catch (err) {
    console.error('[api/chat-image] DELETE failed', err instanceof Error ? err.message : '')
    return json({ error: 'chat_image_error' }, 503)
  }
}

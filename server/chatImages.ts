/**
 * Server-only fireside chat image storage in Cloud Firestore (`sites/{ns}/chatImages/{id}`).
 * Stores compact images (<= 700 KiB) inline on the metadata doc and splits larger images
 * (up to 1 MiB) into `chunks/{index}` subcollection docs under the 1 MiB Firestore cap.
 * Uploads atomically verify rate limits (1/min, 20/day), store the image, and create the
 * `chatMessages/{messageId}` doc so client Firestore rules stay unchanged.
 */
import { createHash, randomBytes } from 'node:crypto'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { isSafeAvatarUrl } from '../src/shared/avatarUrl.ts'
import {
  CHAT_IMAGE_CHUNK_BYTES,
  CHAT_IMAGE_GIF_MAX_DIM,
  CHAT_IMAGE_MAX_DIM,
  CHAT_IMAGE_MAX_PER_DAY,
  CHAT_IMAGE_MAX_UPLOAD_BYTES,
  CHAT_IMAGE_MIN_INTERVAL_MS,
  CHAT_MESSAGE_MAX_LEN,
  type ChatAttachment,
  normalizeHexColor,
  parseChatAttachment,
} from '../src/shared/chatImage.ts'
import { ECONOMY } from '../src/shared/economy.ts'

export type ChatImageMime = 'image/webp' | 'image/gif'

export class ChatImageValidationError extends Error {
  readonly code: string
  readonly status: number
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export class ChatImageRateLimitedError extends Error {
  readonly window: 'minute' | 'day'
  readonly retryAfterMs: number
  constructor(window: 'minute' | 'day', retryAfterMs: number) {
    super(
      window === 'minute'
        ? 'Give it a minute before sharing another picture.'
        : "You've shared 20 pictures today. Try again tomorrow.",
    )
    this.window = window
    this.retryAfterMs = retryAfterMs
  }
}

export interface ValidatedChatImage {
  contentType: ChatImageMime
  width: number
  height: number
  sha256: string
}

export interface StoredChatImage {
  bytes: Buffer
  contentType: ChatImageMime
  width: number
  height: number
  size: number
  sha256: string
}

function imageRef(db: Firestore, namespace: string, id: string) {
  return db.doc(`sites/${namespace}/chatImages/${id}`)
}

function chunkRef(db: Firestore, namespace: string, id: string, index: number) {
  return db.doc(`sites/${namespace}/chatImages/${id}/chunks/${index}`)
}

function limitRef(db: Firestore, namespace: string, uid: string) {
  return db.doc(`sites/${namespace}/chatImageLimits/${uid}`)
}

function userRef(db: Firestore, namespace: string, uid: string) {
  return db.doc(`sites/${namespace}/users/${uid}`)
}

function messageCol(db: Firestore, namespace: string) {
  return db.collection(`sites/${namespace}/chatMessages`)
}

function messageRef(db: Firestore, namespace: string, id: string) {
  return db.doc(`sites/${namespace}/chatMessages/${id}`)
}

function toBuffer(raw: unknown): Buffer | null {
  if (Buffer.isBuffer(raw)) return raw
  if (raw instanceof Uint8Array) return Buffer.from(raw)
  return null
}

function parseVp8Dimensions(payload: Buffer): { width: number; height: number } | null {
  if (payload.length < 10) return null
  if ((payload[0]! & 0x01) !== 0) return null
  if (payload[3] !== 0x9d || payload[4] !== 0x01 || payload[5] !== 0x2a) return null
  const width = payload.readUInt16LE(6) & 0x3fff
  const height = payload.readUInt16LE(8) & 0x3fff
  return width > 0 && height > 0 ? { width, height } : null
}

function parseVp8lDimensions(payload: Buffer): { width: number; height: number } | null {
  if (payload.length < 5) return null
  if (payload[0] !== 0x2f) return null
  const bits = payload.readUInt32LE(1)
  const width = (bits & 0x3fff) + 1
  const height = ((bits >>> 14) & 0x3fff) + 1
  return width > 0 && height > 0 ? { width, height } : null
}

function validateWebp(bytes: Buffer): { width: number; height: number } {
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new ChatImageValidationError(415, 'invalid_image_type', 'Only valid WebP or GIF pictures are accepted.')
  }
  const riffSize = bytes.readUInt32LE(4)
  if (riffSize !== bytes.length - 8) {
    throw new ChatImageValidationError(400, 'corrupt_image', 'The uploaded WebP picture is incomplete or corrupted.')
  }

  let offset = 12
  let width = 0
  let height = 0
  let hasFrame = false
  let firstChunk = true

  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) {
      throw new ChatImageValidationError(400, 'corrupt_image', 'The uploaded WebP picture is truncated.')
    }
    const id = bytes.toString('ascii', offset, offset + 4)
    const size = bytes.readUInt32LE(offset + 4)
    const payloadStart = offset + 8
    const payloadEnd = payloadStart + size
    const paddedEnd = payloadEnd + (size & 1)
    if (size === 0 || paddedEnd > bytes.length) {
      throw new ChatImageValidationError(400, 'corrupt_image', 'The uploaded WebP picture has an invalid chunk.')
    }
    const payload = bytes.subarray(payloadStart, payloadEnd)

    if (id === 'VP8X') {
      if (!firstChunk || size !== 10) {
        throw new ChatImageValidationError(400, 'corrupt_image', 'Invalid extended WebP header.')
      }
      if ((payload[0]! & 0x02) !== 0) {
        throw new ChatImageValidationError(415, 'animated_not_allowed', 'Animated WebP pictures are not supported; share a GIF instead.')
      }
      width = 1 + payload.readUIntLE(4, 3)
      height = 1 + payload.readUIntLE(7, 3)
    } else if (id === 'VP8 ') {
      const dims = parseVp8Dimensions(payload)
      if (!dims) throw new ChatImageValidationError(400, 'corrupt_image', 'The WebP picture data could not be decoded.')
      if (!width || !height) {
        width = dims.width
        height = dims.height
      }
      hasFrame = true
    } else if (id === 'VP8L') {
      const dims = parseVp8lDimensions(payload)
      if (!dims) throw new ChatImageValidationError(400, 'corrupt_image', 'The lossless WebP picture data could not be decoded.')
      if (!width || !height) {
        width = dims.width
        height = dims.height
      }
      hasFrame = true
    } else if (id === 'ANIM' || id === 'ANMF') {
      throw new ChatImageValidationError(415, 'animated_not_allowed', 'Animated WebP pictures are not supported; share a GIF instead.')
    } else if (id !== 'ALPH' && id !== 'ICCP') {
      throw new ChatImageValidationError(400, 'unexpected_chunk', 'The uploaded WebP picture contains unsupported metadata.')
    }

    firstChunk = false
    offset = paddedEnd
  }

  if (!hasFrame || width < 1 || height < 1 || width > CHAT_IMAGE_MAX_DIM || height > CHAT_IMAGE_MAX_DIM) {
    throw new ChatImageValidationError(
      400,
      'invalid_dimensions',
      `Pictures must be up to ${CHAT_IMAGE_MAX_DIM}×${CHAT_IMAGE_MAX_DIM} px.`,
    )
  }
  return { width, height }
}

function validateGif(bytes: Buffer): { width: number; height: number } {
  if (bytes.length < 14) {
    throw new ChatImageValidationError(400, 'corrupt_image', 'The uploaded GIF is incomplete or corrupted.')
  }
  const magic = bytes.toString('ascii', 0, 6)
  if (magic !== 'GIF87a' && magic !== 'GIF89a') {
    throw new ChatImageValidationError(415, 'invalid_image_type', 'Only valid WebP or GIF pictures are accepted.')
  }
  const width = bytes.readUInt16LE(6)
  const height = bytes.readUInt16LE(8)
  if (width < 1 || height < 1 || width > CHAT_IMAGE_GIF_MAX_DIM || height > CHAT_IMAGE_GIF_MAX_DIM) {
    throw new ChatImageValidationError(400, 'invalid_dimensions', 'GIF dimensions are outside the allowed range.')
  }
  if (bytes[bytes.length - 1] !== 0x3b) {
    throw new ChatImageValidationError(400, 'corrupt_image', 'The uploaded GIF is missing its trailer.')
  }
  return { width, height }
}

/**
 * Validates chat image bytes strictly by magic number, declared MIME, framing/trailer,
 * metadata cleanliness (for WebP), size (<= 1 MiB), and safe dimensions.
 */
export function validateChatImageBytes(bytes: Buffer, declaredType: string): ValidatedChatImage {
  if (bytes.length === 0) {
    throw new ChatImageValidationError(400, 'empty_image', 'Attach a picture first.')
  }
  if (bytes.length > CHAT_IMAGE_MAX_UPLOAD_BYTES) {
    throw new ChatImageValidationError(413, 'image_too_large', 'Prepared pictures must be 1 MB or smaller.')
  }

  const normalizedType = declaredType.split(';')[0]!.trim().toLowerCase()
  let contentType: ChatImageMime
  let dims: { width: number; height: number }

  if (normalizedType === 'image/webp') {
    contentType = 'image/webp'
    dims = validateWebp(bytes)
  } else if (normalizedType === 'image/gif') {
    contentType = 'image/gif'
    dims = validateGif(bytes)
  } else {
    throw new ChatImageValidationError(
      415,
      'invalid_image_type',
      'Upload a prepared WebP image or a GIF up to 1 MB.',
    )
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex').slice(0, 24)
  return { contentType, width: dims.width, height: dims.height, sha256 }
}

export interface CreateChatImageInput {
  user: { uid: string; name?: string; picture?: string }
  bytes: Buffer
  declaredType: string
  text: string
  color?: string
  now?: number
}

export interface CreateChatImageResult {
  messageId: string
  attachment: ChatAttachment
  contentType: ChatImageMime
  size: number
  chunks: number
}

export async function storeChatImageAndMessage(
  db: Firestore,
  namespace: string,
  input: CreateChatImageInput,
): Promise<CreateChatImageResult> {
  const now = input.now ?? Date.now()
  const meta = validateChatImageBytes(input.bytes, input.declaredType)
  const text = input.text.trim().slice(0, CHAT_MESSAGE_MAX_LEN)
  const color = normalizeHexColor(input.color)
  const id = randomBytes(12).toString('hex')
  const attachment: ChatAttachment = { id, w: meta.width, h: meta.height, color }

  const needsChunks = input.bytes.length > CHAT_IMAGE_CHUNK_BYTES
  const chunkCount = needsChunks ? Math.ceil(input.bytes.length / CHAT_IMAGE_CHUNK_BYTES) : 0
  const imgDoc = imageRef(db, namespace, id)
  const limDoc = limitRef(db, namespace, input.user.uid)
  const uDoc = userRef(db, namespace, input.user.uid)
  const msgDoc = messageCol(db, namespace).doc()

  await db.runTransaction(async (tx) => {
    const [limitSnap, userSnap] = await Promise.all([tx.get(limDoc), tx.get(uDoc)])

    const dayCutoff = now - ECONOMY.dayMs
    const rawTimes = limitSnap.exists ? limitSnap.get('uploads') : null
    const recent = Array.isArray(rawTimes)
      ? rawTimes.filter((t): t is number => typeof t === 'number' && Number.isSafeInteger(t) && t > dayCutoff && t <= now + 60_000)
      : []

    const rawLast = limitSnap.exists ? limitSnap.get('lastUploadAt') : null
    const lastUploadAt = typeof rawLast === 'number' && Number.isSafeInteger(rawLast)
      ? rawLast
      : recent.length > 0 ? Math.max(...recent) : 0

    if (lastUploadAt > 0 && now - lastUploadAt < CHAT_IMAGE_MIN_INTERVAL_MS && lastUploadAt <= now + 60_000) {
      throw new ChatImageRateLimitedError('minute', Math.max(1000, lastUploadAt + CHAT_IMAGE_MIN_INTERVAL_MS - now))
    }
    if (recent.length >= CHAT_IMAGE_MAX_PER_DAY) {
      const oldest = Math.min(...recent)
      throw new ChatImageRateLimitedError('day', Math.max(1000, oldest + ECONOMY.dayMs - now))
    }

    const userData = userSnap.exists ? userSnap.data() : undefined
    const rawName = typeof userData?.displayName === 'string' && userData.displayName.trim()
      ? userData.displayName.trim()
      : input.user.name?.trim() || 'a visitor'
    const authorName = rawName.slice(0, 40) || 'a visitor'
    const rawAvatar = userData && 'avatarURL' in userData ? userData.avatarURL : input.user.picture
    const authorAvatarURL = isSafeAvatarUrl(rawAvatar) ? rawAvatar : null

    const updatedUploads = [...recent, now].slice(-CHAT_IMAGE_MAX_PER_DAY)
    tx.set(limDoc, { uploads: updatedUploads, lastUploadAt: now, updatedAt: now })

    const baseImageDoc = {
      id,
      messageId: msgDoc.id,
      authorId: input.user.uid,
      contentType: meta.contentType,
      size: input.bytes.length,
      w: meta.width,
      h: meta.height,
      color,
      chunks: chunkCount,
      sha256: meta.sha256,
      createdAt: FieldValue.serverTimestamp(),
    }
    if (!needsChunks) {
      tx.set(imgDoc, { ...baseImageDoc, bytes: input.bytes })
    } else {
      tx.set(imgDoc, baseImageDoc)
      for (let i = 0; i < chunkCount; i++) {
        const start = i * CHAT_IMAGE_CHUNK_BYTES
        const end = Math.min(input.bytes.length, start + CHAT_IMAGE_CHUNK_BYTES)
        tx.set(chunkRef(db, namespace, id, i), {
          index: i,
          bytes: input.bytes.subarray(start, end),
        })
      }
    }

    tx.set(msgDoc, {
      text,
      authorId: input.user.uid,
      authorName,
      authorAvatarURL,
      attachment,
      createdAt: FieldValue.serverTimestamp(),
    })
  })

  return {
    messageId: msgDoc.id,
    attachment,
    contentType: meta.contentType,
    size: input.bytes.length,
    chunks: chunkCount,
  }
}

export async function readChatImage(
  db: Firestore,
  namespace: string,
  id: string,
  messageId: string | null = null,
): Promise<StoredChatImage | null> {
  const docRef = imageRef(db, namespace, id)
  const snap = await docRef.get()
  if (!snap.exists) return null
  const data = snap.data()
  if (!data || (messageId && data.messageId !== messageId)) return null

  const contentType: ChatImageMime = data.contentType === 'image/gif' ? 'image/gif' : 'image/webp'
  const sha256 = typeof data.sha256 === 'string' && data.sha256 ? data.sha256 : id
  const width = typeof data.w === 'number' && Number.isFinite(data.w) ? data.w : 1
  const height = typeof data.h === 'number' && Number.isFinite(data.h) ? data.h : 1
  const chunkCount = typeof data.chunks === 'number' && Number.isInteger(data.chunks) ? data.chunks : 0

  let bytes: Buffer | null = null
  if (chunkCount <= 0) {
    bytes = toBuffer(data.bytes)
  } else {
    const chunkSnaps = await Promise.all(
      Array.from({ length: chunkCount }, (_, i) => chunkRef(db, namespace, id, i).get()),
    )
    const parts: Buffer[] = []
    for (const part of chunkSnaps) {
      if (!part.exists) return null
      const buf = toBuffer(part.get('bytes'))
      if (!buf) return null
      parts.push(buf)
    }
    bytes = Buffer.concat(parts)
  }

  if (!bytes || bytes.length === 0) return null
  return {
    bytes,
    contentType,
    width,
    height,
    size: bytes.length,
    sha256,
  }
}

/** Deletes a chat message and any attached image doc + chunks (keeps user rate-limit history). */
export async function deleteChatMessageAndImage(
  db: Firestore,
  namespace: string,
  messageId: string,
): Promise<{ deleted: boolean; imageDeleted: boolean; imageId: string | null }> {
  const msgDoc = messageRef(db, namespace, messageId)
  const msgSnap = await msgDoc.get()
  if (!msgSnap.exists) {
    return { deleted: false, imageDeleted: false, imageId: null }
  }

  const attachment = parseChatAttachment(msgSnap.get('attachment'))
  const batch = db.batch()
  let imageDeleted = false

  if (attachment) {
    const imgDoc = imageRef(db, namespace, attachment.id)
    const imgSnap = await imgDoc.get()
    // The existing text rules accept extra fields. Only delete an image owned by this message.
    if (imgSnap.exists && imgSnap.get('messageId') === messageId) {
      const chunkSnap = await imgDoc.collection('chunks').get()
      for (const cDoc of chunkSnap.docs) batch.delete(cDoc.ref)
      batch.delete(imgDoc)
      imageDeleted = true
    }
  }

  batch.delete(msgDoc)
  await batch.commit()
  return { deleted: true, imageDeleted, imageId: attachment?.id ?? null }
}

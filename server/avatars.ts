/**
 * Server-only avatar storage in Cloud Firestore (`sites/{ns}/avatars/{uid}`) with
 * pure-TS WebP structure/magic/dimension validation and a rolling daily rate limit.
 */
import { createHash } from 'node:crypto'
import type { Firestore } from 'firebase-admin/firestore'
import {
  AVATAR_MAX_PER_DAY,
  AVATAR_MAX_UPLOAD_BYTES,
  AVATAR_SIZE_PX,
  formatUploadedAvatarPath,
} from '../src/shared/avatarUrl.ts'
import { ECONOMY } from '../src/shared/economy.ts'

export class AvatarValidationError extends Error {
  readonly code: string
  readonly status: number
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export class AvatarRateLimitedError extends Error {
  readonly retryAfterMs: number
  constructor(retryAfterMs: number) {
    super('You have changed your picture too many times today. Try again later.')
    this.retryAfterMs = retryAfterMs
  }
}

export interface ValidatedWebp {
  width: number
  height: number
  hash: string
}

export interface StoredAvatar {
  bytes: Buffer
  hash: string
  contentType: 'image/webp'
  width: number
  height: number
  size: number
  updatedAt: number
}

function avatarRef(db: Firestore, namespace: string, uid: string) {
  return db.doc(`sites/${namespace}/avatars/${uid}`)
}

function limitRef(db: Firestore, namespace: string, uid: string) {
  return db.doc(`sites/${namespace}/avatarLimits/${uid}`)
}

function userRef(db: Firestore, namespace: string, uid: string) {
  return db.doc(`sites/${namespace}/users/${uid}`)
}

function parseVp8Dimensions(payload: Buffer): { width: number; height: number } | null {
  if (payload.length < 10) return null
  // Frame tag bit 0 must be 0 for a keyframe.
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

/**
 * Verifies WebP magic number, exact RIFF chunk framing, non-animated image payload,
 * and safe dimensions (<= 512×512) without native image libraries.
 */
export function validateWebpAvatar(bytes: Buffer): ValidatedWebp {
  if (bytes.length === 0) {
    throw new AvatarValidationError(400, 'empty_image', 'Upload a WebP image.')
  }
  if (bytes.length > AVATAR_MAX_UPLOAD_BYTES) {
    throw new AvatarValidationError(413, 'image_too_large', 'Pictures must be 120 KB or smaller after cropping.')
  }
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new AvatarValidationError(415, 'invalid_image_type', 'Only valid WebP images are accepted.')
  }
  const riffSize = bytes.readUInt32LE(4)
  if (riffSize !== bytes.length - 8) {
    throw new AvatarValidationError(400, 'corrupt_image', 'The uploaded WebP file is incomplete or corrupted.')
  }

  let offset = 12
  let width = 0
  let height = 0
  let hasFrame = false
  let firstChunk = true

  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) {
      throw new AvatarValidationError(400, 'corrupt_image', 'The uploaded WebP file is truncated.')
    }
    const id = bytes.toString('ascii', offset, offset + 4)
    const size = bytes.readUInt32LE(offset + 4)
    const payloadStart = offset + 8
    const payloadEnd = payloadStart + size
    const paddedEnd = payloadEnd + (size & 1)
    if (size === 0 || paddedEnd > bytes.length) {
      throw new AvatarValidationError(400, 'corrupt_image', 'The uploaded WebP file has an invalid chunk.')
    }
    const payload = bytes.subarray(payloadStart, payloadEnd)

    if (id === 'VP8X') {
      if (!firstChunk || size !== 10) {
        throw new AvatarValidationError(400, 'corrupt_image', 'Invalid extended WebP header.')
      }
      // Disallow animated WebP (ANIM bit = 0x02).
      if ((payload[0]! & 0x02) !== 0) {
        throw new AvatarValidationError(415, 'animated_not_allowed', 'Animated WebP pictures are not supported.')
      }
      width = 1 + payload.readUIntLE(4, 3)
      height = 1 + payload.readUIntLE(7, 3)
    } else if (id === 'VP8 ') {
      const dims = parseVp8Dimensions(payload)
      if (!dims) throw new AvatarValidationError(400, 'corrupt_image', 'The WebP image data could not be decoded.')
      if (!width || !height) {
        width = dims.width
        height = dims.height
      }
      hasFrame = true
    } else if (id === 'VP8L') {
      const dims = parseVp8lDimensions(payload)
      if (!dims) throw new AvatarValidationError(400, 'corrupt_image', 'The lossless WebP image data could not be decoded.')
      if (!width || !height) {
        width = dims.width
        height = dims.height
      }
      hasFrame = true
    } else if (id === 'ANIM' || id === 'ANMF') {
      throw new AvatarValidationError(415, 'animated_not_allowed', 'Animated WebP pictures are not supported.')
    } else if (id !== 'ALPH' && id !== 'ICCP') {
      // Reject unexpected trailing metadata/unknown chunks to ensure stripped, clean WebP output.
      throw new AvatarValidationError(400, 'unexpected_chunk', 'The uploaded WebP file contains unsupported metadata.')
    }

    firstChunk = false
    offset = paddedEnd
  }

  if (!hasFrame || width < 1 || height < 1 || width > AVATAR_SIZE_PX || height > AVATAR_SIZE_PX) {
    throw new AvatarValidationError(400, 'invalid_dimensions', `Pictures must be valid WebP images up to ${AVATAR_SIZE_PX}×${AVATAR_SIZE_PX}.`)
  }

  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
  return { width, height, hash }
}

export async function storeUserAvatar(
  db: Firestore,
  namespace: string,
  user: { uid: string; admin: boolean },
  bytes: Buffer,
  now = Date.now(),
): Promise<{ avatarURL: string; hash: string; size: number; width: number; height: number }> {
  const meta = validateWebpAvatar(bytes)
  const avatarURL = formatUploadedAvatarPath(user.uid, meta.hash)
  const aRef = avatarRef(db, namespace, user.uid)
  const lRef = limitRef(db, namespace, user.uid)
  const uRef = userRef(db, namespace, user.uid)

  await db.runTransaction(async (tx) => {
    const [limitSnap, userSnap] = await Promise.all([tx.get(lRef), tx.get(uRef)])
    const cutoff = now - ECONOMY.dayMs
    const rawTimes = limitSnap.exists ? limitSnap.get('uploads') : null
    const recent = Array.isArray(rawTimes)
      ? rawTimes.filter((t): t is number => typeof t === 'number' && Number.isSafeInteger(t) && t > cutoff && t <= now + 60_000)
      : []

    if (recent.length >= AVATAR_MAX_PER_DAY) {
      const oldest = Math.min(...recent)
      throw new AvatarRateLimitedError(Math.max(1000, oldest + ECONOMY.dayMs - now))
    }

    const updatedUploads = [...recent, now].slice(-AVATAR_MAX_PER_DAY)
    tx.set(lRef, { uploads: updatedUploads, updatedAt: now })
    tx.set(aRef, {
      bytes,
      contentType: 'image/webp',
      hash: meta.hash,
      size: bytes.length,
      width: meta.width,
      height: meta.height,
      updatedAt: now,
    })

    if (userSnap.exists) {
      tx.set(uRef, { avatarURL, customProfile: true }, { merge: true })
    } else {
      tx.set(uRef, {
        uid: user.uid,
        role: user.admin ? 'admin' : 'user',
        avatarURL,
        customProfile: true,
        createdAt: now,
      }, { merge: true })
    }
  })

  return { avatarURL, hash: meta.hash, size: bytes.length, width: meta.width, height: meta.height }
}

export async function readUserAvatar(
  db: Firestore,
  namespace: string,
  uid: string,
): Promise<StoredAvatar | null> {
  const snap = await avatarRef(db, namespace, uid).get()
  if (!snap.exists) return null
  const data = snap.data()
  if (!data) return null
  const raw = data.bytes
  const bytes = Buffer.isBuffer(raw) ? raw : raw instanceof Uint8Array ? Buffer.from(raw) : null
  const hash = typeof data.hash === 'string' ? data.hash : ''
  if (!bytes || bytes.length === 0 || !hash) return null
  return {
    bytes,
    hash,
    contentType: 'image/webp',
    width: typeof data.width === 'number' ? data.width : AVATAR_SIZE_PX,
    height: typeof data.height === 'number' ? data.height : AVATAR_SIZE_PX,
    size: bytes.length,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
  }
}

/** Deletes stored avatar bytes (keeping rate-limit history unless the whole account is deleted). */
export async function deleteUserAvatar(
  db: Firestore,
  namespace: string,
  uid: string,
  options: { includeLimit?: boolean } = {},
): Promise<void> {
  const batch = db.batch()
  batch.delete(avatarRef(db, namespace, uid))
  if (options.includeLimit) batch.delete(limitRef(db, namespace, uid))
  await batch.commit()
}

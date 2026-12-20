/** Shared avatar upload constants and URL validation (browser + server safe). */

export const AVATAR_UPLOAD_PATH = '/api/avatar'
export const AVATAR_MAX_SOURCE_BYTES = 10 * 1024 * 1024
export const AVATAR_MAX_UPLOAD_BYTES = 120 * 1024
export const AVATAR_TARGET_BYTES = 60 * 1024
export const AVATAR_SIZE_PX = 512
export const AVATAR_MAX_PER_DAY = 10

const UID_RE = /^[a-zA-Z0-9._:@-]{1,128}$/
const HASH_RE = /^[a-f0-9]{12,32}$/
const LEGACY_URL_RE = /^(https:\/\/|data:image\/svg\+xml,)/i

export function isValidAvatarUid(uid: unknown): uid is string {
  return typeof uid === 'string' && UID_RE.test(uid) && uid !== '.' && uid !== '..'
}

export function formatUploadedAvatarPath(uid: string, hash: string): string {
  return `${AVATAR_UPLOAD_PATH}?uid=${encodeURIComponent(uid)}&v=${hash}`
}

/** Validates a same-origin `/api/avatar?uid=...&v=<hash>` path (never protocol-relative or extra params). */
export function isValidUploadedAvatarPath(value: unknown, expectedUid?: string): value is string {
  if (typeof value !== 'string' || value.length > 256 || !value.startsWith(`${AVATAR_UPLOAD_PATH}?`)) return false
  let parsed: URL
  try {
    parsed = new URL(value, 'http://avatar.local')
  } catch {
    return false
  }
  if (parsed.origin !== 'http://avatar.local' || parsed.pathname !== AVATAR_UPLOAD_PATH || parsed.hash) return false
  const keys = [...parsed.searchParams.keys()]
  if (keys.length !== 2 || !parsed.searchParams.has('uid') || !parsed.searchParams.has('v')) return false
  const uid = parsed.searchParams.get('uid') ?? ''
  const version = parsed.searchParams.get('v') ?? ''
  if (!isValidAvatarUid(uid) || !HASH_RE.test(version)) return false
  if (expectedUid !== undefined && uid !== expectedUid) return false
  return true
}

/** Safe avatar URLs allowed for display: uploaded same-origin avatars, presets, or legacy https:// links. */
export function isSafeAvatarUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 1000) return false
  if (isValidUploadedAvatarPath(value)) return true
  return LEGACY_URL_RE.test(value)
}

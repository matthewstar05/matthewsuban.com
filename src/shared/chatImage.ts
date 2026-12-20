/** Shared fireside chat image attachment constants and validation (browser + server safe). */

export const CHAT_IMAGE_API = '/api/chat-image'
export const CHAT_IMAGE_MAX_SOURCE_BYTES = 5 * 1024 * 1024
export const CHAT_IMAGE_MAX_DIM = 1600
export const CHAT_IMAGE_GIF_MAX_DIM = 4096
export const CHAT_IMAGE_WEBP_QUALITY = 0.82
export const CHAT_IMAGE_TARGET_BYTES = 600 * 1024
export const CHAT_GIF_ANIMATED_MAX_BYTES = 1024 * 1024
export const CHAT_IMAGE_MAX_UPLOAD_BYTES = 1024 * 1024
/** Under 1 MiB including Firestore field overhead; images > 700 KiB split into subcollection chunks. */
export const CHAT_IMAGE_CHUNK_BYTES = 700 * 1024
export const CHAT_IMAGE_MIN_INTERVAL_MS = 60 * 1000
export const CHAT_IMAGE_MAX_PER_DAY = 20
export const CHAT_MESSAGE_MAX_LEN = 280
export const CHAT_DEFAULT_PLACEHOLDER_COLOR = '#e8dcc8'

const IMAGE_ID_RE = /^[a-f0-9]{16,40}$/
const MESSAGE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i

export interface ChatAttachment {
  id: string
  w: number
  h: number
  color: string
}

export function isValidChatImageId(value: unknown): value is string {
  return typeof value === 'string' && IMAGE_ID_RE.test(value)
}

export function isValidChatMessageId(value: unknown): value is string {
  return typeof value === 'string' && MESSAGE_ID_RE.test(value)
}

export function normalizeHexColor(value: unknown): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim())
    ? value.trim().toLowerCase()
    : CHAT_DEFAULT_PLACEHOLDER_COLOR
}

export function chatImageUrl(id: string, messageId?: string): string {
  const params = new URLSearchParams({ id })
  if (messageId) params.set('messageId', messageId)
  return `${CHAT_IMAGE_API}?${params}`
}

export function parseChatAttachment(raw: unknown): ChatAttachment | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (!isValidChatImageId(obj.id)) return null
  const { w, h } = obj
  if (typeof w !== 'number' || typeof h !== 'number' || !Number.isInteger(w) || !Number.isInteger(h)
    || w < 1 || h < 1 || w > CHAT_IMAGE_GIF_MAX_DIM || h > CHAT_IMAGE_GIF_MAX_DIM) {
    return null
  }
  return {
    id: obj.id,
    w,
    h,
    color: normalizeHexColor(obj.color),
  }
}

export function chatMessageIdFromReportPath(targetPath: string, namespace: string): string | null {
  const prefix = namespace ? `sites/${namespace}/chatMessages/` : 'chatMessages/'
  if (!targetPath.startsWith(prefix)) return null
  const id = targetPath.slice(prefix.length)
  return isValidChatMessageId(id) ? id : null
}

import { adminFirestore, archiveConfigured, verifyUserToken } from '../server/firebaseAdmin.ts'
import { hideLeaderboardEntry, readLeaderboard } from '../server/leaderboards.ts'
import { BodyTooLarge, readBody } from '../server/requestBody.ts'
import { saveNamespace } from '../server/saveStore.ts'

const privateHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' }
const publicHeaders = { 'Cache-Control': 'public, max-age=0, s-maxage=60', Vary: 'Authorization' }

function error(status: number, code: string) {
  return Response.json({ error: code }, { status, headers: privateHeaders })
}

function readViewer(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  return token ? verifyUserToken(token) : null
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const board = params.get('board')
  if (board !== 'pearls' && board !== 'starlights') return error(400, 'invalid_board')
  if (!archiveConfigured()) return error(503, 'leaderboard_unavailable')

  const personalized = request.headers.has('authorization') || params.has('viewer')
  const viewer = personalized ? await readViewer(request) : null
  if (personalized && !viewer) return error(401, 'unauthorized')
  try {
    const result = await readLeaderboard(await adminFirestore(), saveNamespace(), board, viewer)
    return Response.json(result, { headers: viewer ? privateHeaders : publicHeaders })
  } catch (err) {
    console.error('Could not read leaderboard', err)
    return error(503, 'leaderboard_unavailable')
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!archiveConfigured()) return error(503, 'leaderboard_unavailable')
  const viewer = await readViewer(request)
  if (!viewer) return error(401, 'unauthorized')
  if (!viewer.admin) return error(403, 'forbidden')
  let uid: unknown
  try {
    const body = JSON.parse((await readBody(request, 1024)).toString('utf8'))
    uid = body?.uid
  } catch (err) {
    return error(err instanceof BodyTooLarge ? 413 : 400, 'invalid_request')
  }
  if (typeof uid !== 'string' || !uid.trim() || uid.length > 128 || uid.includes('/') || uid === '.' || uid === '..') {
    return error(400, 'invalid_uid')
  }
  try {
    await hideLeaderboardEntry(await adminFirestore(), saveNamespace(), uid)
    return Response.json({ ok: true }, { headers: privateHeaders })
  } catch {
    return error(503, 'leaderboard_unavailable')
  }
}

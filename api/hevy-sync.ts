import { createHmac, timingSafeEqual } from 'node:crypto'
import { archiveConfigured } from '../server/firebaseAdmin.ts'
import { savePublicWorkout } from '../server/hevyArchive.ts'
import { BodyTooLarge, readBody } from '../server/requestBody.ts'
import { fetchHevySummary } from '../src/shared/hevyData.ts'

function sameSecret(supplied: string, expected: string): boolean {
  const a = Buffer.from(supplied)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function sync(): Promise<Response> {
  if (!archiveConfigured()) return Response.json({ error: 'Archive is not configured' }, { status: 503 })
  try {
    const { lastWorkout } = await fetchHevySummary()
    if (lastWorkout) await savePublicWorkout(lastWorkout)
    return Response.json({ saved: Boolean(lastWorkout) })
  } catch {
    console.error('[api/hevy-sync] public workout sync failed')
    return Response.json({ error: 'Could not sync the public workout' }, { status: 503 })
  }
}

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET
  if (!secret || !sameSecret(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return sync()
}

/** A signed Hevy OAuth-app event wakes the public sync without reading private workout data. */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.HEVY_WEBHOOK_SIGNING_SECRET
  const owner = process.env.HEVY_WEBHOOK_USER_ID
  if (!secret || !owner) return Response.json({ error: 'Webhook is not configured' }, { status: 503 })
  let body: Buffer
  try {
    body = await readBody(request, 8192)
  } catch (error) {
    return Response.json({ error: 'Invalid webhook body' }, { status: error instanceof BodyTooLarge ? 413 : 400 })
  }
  const expected = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex')
  if (!sameSecret(request.headers.get('hevy-signature') ?? '', expected)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const event = JSON.parse(body.toString('utf8'))
    if (event.userId !== owner || event.type !== 'workout.created') {
      return Response.json({ ignored: true })
    }
    if (typeof event.workoutId !== 'string' || !event.workoutId) {
      return Response.json({ error: 'Missing workout ID' }, { status: 400 })
    }
  } catch {
    return Response.json({ error: 'Invalid webhook event' }, { status: 400 })
  }
  return sync()
}

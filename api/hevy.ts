import { fetchHevySummary } from '../src/shared/hevyData'

/**
 * Vercel Function: proxies public read-only Hevy profile data (`matthesu`) so the browser avoids
 * direct cross-origin rejection from api.hevyapp.com.
 */
export async function GET(): Promise<Response> {
  try {
    const data = await fetchHevySummary(fetch)
    return Response.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900',
      },
    })
  } catch (err) {
    console.error('[api/hevy] failed to fetch public profile:', err)
    return Response.json(
      { error: err instanceof Error ? err.message : 'Unable to reach Hevy' },
      { status: 502 },
    )
  }
}

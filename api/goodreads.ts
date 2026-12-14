import { fetchGoodreadsBook } from '../server/goodreads.ts'

/** One book's public Goodreads details for the cottage's shelf: `/api/goodreads?id=5907`. Kept at the edge for a day. */
export async function GET(request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^[1-9]\d{0,11}$/.test(id)) return Response.json({ error: 'Invalid book' }, { status: 400 })
  try {
    const book = await fetchGoodreadsBook(id)
    if (!book) return Response.json({ error: 'No such book' }, { status: 404, headers: { 'Cache-Control': 'public, s-maxage=3600' } })
    return Response.json(book, { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=2592000' } })
  } catch (err) {
    console.error('[api/goodreads] could not read the book', err instanceof Error ? err.message : '')
    return Response.json({ error: 'Goodreads is unavailable' }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}

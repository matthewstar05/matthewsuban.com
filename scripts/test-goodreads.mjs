// The bookshelf's Goodreads reader, on made-up pages (no network). Run: node scripts/test-goodreads.mjs [--live]
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { coverFromSearch, fetchGoodreadsBook, parseBookPage, plainText } from '../server/goodreads.ts'
import { coverUrl, goodreadsId } from '../src/shared/goodreads.ts'
import { GET } from '../api/goodreads.ts'

assert.equal(goodreadsId('https://www.goodreads.com/book/show/5907.The_Hobbit'), '5907')
assert.equal(goodreadsId('https://goodreads.com/book/show/181007664-my-dear-you?x=1'), '181007664')
assert.equal(goodreadsId('https://www.goodreads.com/author/show/5907'), undefined)
assert.equal(goodreadsId(undefined), undefined)
assert.equal(coverUrl('https://evil.example/gr-assets.com/a.jpg'), undefined)
assert.equal(coverUrl('http://i.gr-assets.com/a.jpg'), undefined)
assert.equal(coverUrl('https://notgr-assets.com/a.jpg'), undefined)

assert.equal(plainText('<b>One</b>\n <i>two</i><br /> <br />Three &amp; &#39;four&#x27; <script>x</script>&lt;b&gt;'), "One two\n\nThree & 'four' x<b>")

const page = (book, work = {}) => `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { apolloState: {
  ROOT_QUERY: { 'getBookByLegacyId({"legacyId":"7"})': { __ref: 'Book:a' } },
  'Book:a': { __typename: 'Book', legacyId: 7, title: 'Seven', description: 'A tale.', work: { __ref: 'Work:w' }, ...book },
  'Work:w': { legacyId: 70, stats: { averageRating: 3.8, ratingsCount: 3020 }, ...work },
} } } })}</script></html>`
const cover = 'https://i.gr-assets.com/images/S/compressed.photo.goodreads.com/books/1i/7.jpg'
const genreFixture = await readFile(new URL('./fixtures/goodreads-genres.html', import.meta.url), 'utf8')
assert.deepEqual(parseBookPage(genreFixture, '7').book, { id: '7', cover, rating: 3.8, ratings: 3020, synopsis: 'A tale.', genres: ['Fantasy', 'Classics', 'Fiction', 'Adventure', 'Young Adult'] })
assert.equal(parseBookPage(page({ imageUrl: cover }), '7').book.genres, undefined)
assert.equal(parseBookPage('<html>changed</html>', '7'), null)
assert.deepEqual(parseBookPage(page({ imageUrl: '', description: null }, { stats: { averageRating: 0, ratingsCount: 0 } }), '7').book, { id: '7' }, 'an unrated book claims no rating')

const results = [{ workId: '99', imageUrl: 'https://i.gr-assets.com/wrong._SY75_.jpg' }, { workId: '70', imageUrl: cover.replace('.jpg', '._SY75_.jpg') }]
assert.equal(coverFromSearch(results, '70'), cover, 'another edition of the same work, full size')
assert.equal(coverFromSearch(results, '71'), undefined)
const get = async (url) => String(url).includes('auto_complete') ? Response.json(results) : new Response(page({ imageUrl: '' }))
assert.equal((await fetchGoodreadsBook('7', get)).cover, cover)
assert.equal(await fetchGoodreadsBook('7', async () => new Response('', { status: 404 })), null)
await assert.rejects(fetchGoodreadsBook('7', async () => new Response('', { status: 503 })))
for (const id of ['', '0', '12x', '../../x', '1234567890123']) assert.equal((await GET(new Request(`https://x.test/api/goodreads?id=${encodeURIComponent(id)}`))).status, 400)

if (process.argv.includes('--live')) for (const id of ['181007664', '5907']) console.log(await (await GET(new Request(`https://x.test/api/goodreads?id=${id}`))).json())
console.log('goodreads: ok')

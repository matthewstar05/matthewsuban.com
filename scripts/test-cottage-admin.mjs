// Task 77: the admin's bookshelf and fragrance editors, against the Firebase emulators.
// Run: npx --no-install firebase emulators:exec --config firebase/firebase.json --project demo-cottage-admin --only auth,firestore "node scripts/test-cottage-admin.mjs"
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { initializeApp as adminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { getFirestore as adminDb } from 'firebase-admin/firestore'

const projectId = 'demo-cottage-admin'
assert.equal(process.env.GCLOUD_PROJECT, projectId, 'run only through the isolated demo emulator')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`, VITE_FIREBASE_PROJECT_ID: projectId,
  VITE_FIREBASE_APP_ID: '1:123:web:test', VITE_FIRESTORE_NAMESPACE: 'main', VITE_USE_FIREBASE_EMULATOR: '1',
})
const admin = adminApp({ projectId }, 'cottage-admin-test')
await adminAuth(admin).createUser({ uid: 'visitor', displayName: 'Visitor Vee' })
await adminAuth(admin).createUser({ uid: 'boss', displayName: 'Boss' })
await adminAuth(admin).setCustomUserClaims('boss', { admin: true })
// production already has the lifting card's PR doc; without it the card's read is a 404
await adminDb(admin).doc('sites/main/config/hevyPrs').set({ seeded: true })
const configDoc = async (id) => (await adminDb(admin).doc(`sites/main/config/${id}`).get()).data()

const PORT = 4861
const ORIGIN = `http://127.0.0.1:${PORT}`
const server = await createServer({ server: { host: '127.0.0.1', port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
const SHOTS = process.env.SHOTS ?? 'qa/77'
const errors = []
/** console errors we expect: the non-admin's refused write */
let allowDenied = false

async function pageFor(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...options })
  const page = await context.newPage()
  // Goodreads itself is covered by test-goodreads.mjs; here it answers the same every time, and has no Earthsea
  await page.route('**/api/goodreads?**', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id')
    const synopsis = `${'In a hole in the ground there lived a hobbit. '.repeat(24).trim()}\n\n<b>Not markup</b>`
    return route.fulfill({ json: id === '5907' ? { id, rating: 4.3, ratings: 4687385, synopsis, genres: ['Fantasy', 'Classics'] } : { id } })
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  // only the site's own requests and messages count: the radio's YouTube frame has its own (it is barred from
  // picture-in-picture on purpose, and says so)
  const ours = (url) => !url || url.startsWith(ORIGIN) || url.startsWith('http://127.0.0.1:8080/') || url.startsWith('http://127.0.0.1:9099/')
  page.on('response', (r) => { if (r.status() >= 400 && ours(r.url())) errors.push(`http ${r.status()}: ${r.url()}`) })
  page.on('console', (m) => {
    if (m.type() !== 'error' || !ours(m.location()?.url) || m.text().includes('picture-in-picture')) return
    const text = m.text()
    if (allowDenied && /permission|insufficient/i.test(text)) return
    // swiftshader's WebGL noise in headless Chrome is not the page's
    if (/GPU stall|WebGL|GL_|swiftshader/i.test(text)) return
    errors.push(`console: ${text}`)
  })
  return page
}
async function login(page, uid) {
  const t = await adminAuth(admin).createCustomToken(uid)
  await page.evaluate(async (t) => {
    const { signInWithCustomToken } = await import('/node_modules/.vite/deps/firebase_auth.js')
    const { getFirebaseAuth } = await import('/src/shared/firebaseAuth.ts')
    await signInWithCustomToken(getFirebaseAuth(), t)
  }, t)
}
const BOTTLE = 65414 // Afnan 9pm: sourced at $50 · 100 ml
const OTHER = 815 // Burberry Touch: sourced at $110 · 100 ml
const detailText = (page) => page.locator('.fragrance-detail').innerText()

try {
  // ---------------------------------------------------------------- a visitor who never signed in
  {
    const page = await pageFor()
    const firebaseRequests = []
    page.on('request', (r) => { if (/firebase_(firestore|auth|app)|firebase\/(firestore|auth)|@firebase/.test(r.url())) firebaseRequests.push(r.url()) })
    await page.goto(`${ORIGIN}/cottage/collection/`)
    await page.locator(`[data-id="${BOTTLE}"]`).click()
    await page.waitForTimeout(800)
    assert.match(await detailText(page), /\$50/, 'the sourced price shows')
    assert.equal(await page.locator('[data-edit-bottle]').count(), 0, 'visitors get no editor')
    assert.deepEqual(firebaseRequests, [], 'a signed-out visitor loads no Firebase SDK on the collection page')
    await page.context().close()
  }

  // ---------------------------------------------------------------- a signed-in visitor who isn't the admin
  {
    const page = await pageFor()
    await page.goto(`${ORIGIN}/account/`)
    await login(page, 'visitor')
    await page.waitForSelector('#profile-card:not([hidden])')
    assert.equal(await page.locator('#cottage-admin-card').isVisible(), false, 'no admin links for visitors')
    await page.goto(`${ORIGIN}/cottage/collection/`)
    await page.locator(`[data-id="${BOTTLE}"]`).click()
    await page.waitForTimeout(1500)
    assert.equal(await page.locator('[data-edit-bottle]').count(), 0, 'a signed-in non-admin gets no editor')
    allowDenied = true
    const refused = await page.evaluate(async () => {
      const config = await import('/src/shared/cottageConfig.ts')
      const out = []
      for (const attempt of [
        () => config.saveBooks([{ id: 'x', title: 'Mine now', author: 'Me' }]),
        () => config.saveFragranceOverride(65414, { rating: 1 }),
      ]) {
        try { await attempt(); out.push('saved') } catch (e) { out.push(e.message) }
      }
      return out
    })
    allowDenied = false
    assert.deepEqual(refused, ['Only the admin account can save this.', 'Only the admin account can save this.'], 'the rules refuse a non-admin write')
    assert.equal(await configDoc('books'), undefined)
    assert.equal(await configDoc('fragrances'), undefined)
    await page.context().close()
  }

  // ---------------------------------------------------------------- the admin: the bookshelf in the cottage
  const boss = await pageFor()
  await boss.goto(`${ORIGIN}/account/`)
  await login(boss, 'boss')
  await boss.waitForSelector('#cottage-admin-card:not([hidden])')
  assert.equal(await boss.locator('#cottage-admin-card a[href="/cottage/?open=books"]').count(), 1)
  await boss.screenshot({ path: `${SHOTS}/account-links.png`, fullPage: true })

  await boss.goto(`${ORIGIN}/cottage/?q=low&open=books`)
  await boss.locator('body.ready').waitFor({ timeout: 60000 })
  const card = boss.locator('#card')
  await card.locator('.books').waitFor()
  assert.equal(await card.locator('.books li.placeholder').count(), 4, 'with no saved shelf, dev shows the placeholders')
  await card.getByRole('button', { name: 'Edit shelf' }).click()
  assert.match(await card.innerText(), /isn’t saved yet/)

  const addBook = async (fields) => {
    await card.getByRole('button', { name: '+ Add book' }).click()
    const form = card.locator('[data-book-form]')
    for (const [name, value] of Object.entries(fields)) await form.locator(`[name="${name}"]`).fill(value)
    await form.getByRole('button', { name: 'Save' }).click()
  }
  await addBook({ title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', rating: '4.5', goodreadsUrl: 'https://www.goodreads.com/book/show/13642.A_Wizard_of_Earthsea', note: 'Read it every winter.' })
  await card.locator('.book-status', { hasText: 'Added “A Wizard of Earthsea”' }).waitFor()
  // a bad link is refused before anything is saved
  await card.getByRole('button', { name: '+ Add book' }).click()
  const form = card.locator('[data-book-form]')
  await form.locator('[name="title"]').fill('The Hobbit')
  await form.locator('[name="author"]').fill('J. R. R. Tolkien')
  await form.locator('[name="goodreadsUrl"]').fill('http://example.com/hobbit')
  await form.getByRole('button', { name: 'Save' }).click()
  assert.match(await card.locator('.book-error').innerText(), /goodreads\.com/)
  assert.equal(await boss.evaluate(() => document.activeElement?.className), 'book-error', 'the error takes focus')
  assert.equal(await form.locator('[name="title"]').inputValue(), 'The Hobbit', 'what was typed survives the error')
  await form.locator('[name="goodreadsUrl"]').fill('https://www.goodreads.com/book/show/5907.The_Hobbit')
  await form.locator('[name="rating"]').fill('4')
  await form.getByRole('textbox', { name: 'Genres' }).fill(' Portal Fantasy, Mythic Fiction , portal fantasy, ')
  await form.getByRole('button', { name: 'Save' }).click()
  await card.locator('.book-status', { hasText: 'Added “The Hobbit”' }).waitFor()
  assert.equal(await boss.evaluate(() => document.activeElement?.dataset.shelf), 'edit', 'focus lands on the new book')
  await addBook({ title: 'Placeholder to delete', author: 'Nobody' })
  await card.locator('.book-status', { hasText: 'Added “Placeholder to delete”' }).waitFor()

  let books = (await configDoc('books')).items
  assert.deepEqual(books.map((b) => b.title), ['A Wizard of Earthsea', 'The Hobbit', 'Placeholder to delete'])
  assert.equal(books[0].rating, 4.5)
  assert.equal(books[0].goodreadsUrl, 'https://www.goodreads.com/book/show/13642.A_Wizard_of_Earthsea')
  assert.deepEqual(books[1].genres, ['Portal Fantasy', 'Mythic Fiction'])
  assert.ok((await configDoc('books')).updatedAt, 'saves are stamped')

  // reorder: The Hobbit up
  await card.getByRole('button', { name: 'Move The Hobbit up' }).click()
  await card.locator('.book-status', { hasText: 'Moved “The Hobbit” up' }).waitFor()
  assert.equal(await boss.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Move The Hobbit down', 'focus follows the book to the top')
  // edit
  await card.locator('[data-shelf="edit"][data-i="1"]').click()
  assert.equal(await card.locator('[data-book-form] [name="title"]').inputValue(), 'A Wizard of Earthsea', 'the form is filled')
  await card.locator('[data-book-form] [name="rating"]').fill('5')
  await card.locator('[data-book-form]').getByRole('button', { name: 'Save' }).click()
  await card.locator('.book-status', { hasText: 'Saved “A Wizard of Earthsea”' }).waitFor()
  // Escape in the form cancels it and keeps the card open
  await card.locator('[data-shelf="edit"][data-i="0"]').click()
  await card.locator('[data-book-form] [name="author"]').press('Escape')
  assert.equal(await card.locator('[data-book-form]').count(), 0, 'Escape cancels the edit')
  assert.equal(await card.isVisible(), true, '…and leaves the card open')
  // delete, with the inline confirm
  await card.locator('[data-shelf="delete"][data-i="2"]').click()
  await card.getByRole('button', { name: 'Yes, remove' }).click()
  await card.locator('.book-status', { hasText: 'Removed “Placeholder to delete”' }).waitFor()
  books = (await configDoc('books')).items
  assert.deepEqual(books.map((b) => [b.title, b.rating ?? null]), [['The Hobbit', 4], ['A Wizard of Earthsea', 5]])
  await card.screenshot({ path: `${SHOTS}/bookshelf-editing.png` })

  // Create books on both other shelves, then move one and keep its rating and review.
  const readingTab = card.getByRole('tab', { name: 'Reading', exact: true })
  const plannedTab = card.getByRole('tab', { name: 'Planned', exact: true })
  const readTab = card.getByRole('tab', { name: 'Read', exact: true })
  assert.deepEqual(await card.getByRole('tab').evaluateAll((tabs) => tabs.map((tab) => tab.id)),
    ['book-tab-reading', 'book-tab-planned', 'book-tab-read'])
  await readTab.press('ArrowRight')
  assert.equal(await readingTab.getAttribute('aria-selected'), 'true')
  assert.equal(await boss.evaluate(() => document.activeElement?.id), 'book-tab-reading')
  await readingTab.press('ArrowRight')
  assert.equal(await plannedTab.getAttribute('aria-selected'), 'true')
  await addBook({ title: 'Piranesi', author: 'Susanna Clarke', note: 'The House.\n\nThe tides.' })
  await card.locator('.book-status', { hasText: 'Added “Piranesi”' }).waitFor()
  await readingTab.click()
  await addBook({ title: 'Jonathan Strange & Mr Norrell', author: 'Susanna Clarke', note: '   ' })
  await card.locator('.book-status', { hasText: 'Added “Jonathan Strange & Mr Norrell”' }).waitFor()
  await plannedTab.click()
  await card.getByRole('button', { name: 'Edit', exact: true }).click()
  assert.equal(await form.locator('[name="status"]').inputValue(), 'planned')
  await form.locator('[name="status"]').selectOption('reading')
  await form.locator('[name="rating"]').fill('4.5')
  await form.getByRole('button', { name: 'Save' }).click()
  await card.locator('.book-status', { hasText: 'Saved “Piranesi”' }).waitFor()
  assert.equal(await readingTab.getAttribute('aria-selected'), 'true')
  // picking the card (here, its cover) opens the book's page, with the review on its paper
  const bookPage = card.locator('.book-page')
  await card.locator('.books li', { hasText: 'Piranesi' }).locator('.book-cover').click()
  assert.equal(await bookPage.locator('.book-paper').textContent(), 'The House.\n\nThe tides.')
  assert.equal(await bookPage.locator('.book-scores + h4').textContent(), 'Matthew’s review')
  assert.match(await bookPage.innerText(), /Currently reading[\s\S]*4\.5 \/ 5/)
  // an edit shows on the open page, and the reading progress is saved
  await card.locator('.books li', { hasText: 'Piranesi' }).getByRole('button', { name: 'Edit', exact: true }).click()
  await form.locator('[name="progress"]').fill('Chapter 7')
  await form.getByRole('button', { name: 'Save' }).click()
  await bookPage.getByText('Chapter 7').waitFor()
  await bookPage.getByRole('button', { name: 'Back to the shelf' }).click()
  assert.equal(await bookPage.isVisible(), false)
  assert.equal(await boss.evaluate(() => document.activeElement?.dataset.bookOpen !== undefined), true, 'focus goes back to the book')
  await card.getByRole('button', { name: 'Move Jonathan Strange & Mr Norrell up' }).click()
  await card.locator('.book-status', { hasText: 'Moved “Jonathan Strange & Mr Norrell” up' }).waitFor()
  books = (await configDoc('books')).items
  assert.deepEqual(books.map(({ title, status }) => [title, status]), [
    ['The Hobbit', 'read'], ['A Wizard of Earthsea', 'read'], ['Jonathan Strange & Mr Norrell', 'reading'], ['Piranesi', 'reading'],
  ])
  assert.equal(books[3].rating, 4.5)
  assert.equal(books[3].progress, 'Chapter 7')
  await plannedTab.click()
  assert.match(await card.getByRole('tabpanel').innerText(), /No books lined up yet/)
  await card.getByRole('button', { name: 'Done' }).click()

  // The published shelf survives reload, including books saved before shelf statuses existed.
  const { status: _legacyStatus, ...legacy } = books[0]
  await adminDb(admin).doc('sites/main/config/books').update({ items: [legacy, ...books.slice(1)] })
  await boss.reload()
  await boss.locator('body.ready').waitFor({ timeout: 60000 })
  await card.getByRole('button', { name: 'Piranesi', exact: true }).waitFor()
  await readTab.click()
  const shelf = await card.innerText()
  assert.match(shelf, /The Hobbit[\s\S]*A Wizard of Earthsea/)
  assert.match(shelf, /5 \/ 5/)
  assert.equal(await card.locator('.books li.placeholder').count(), 0, 'placeholders go once a shelf is saved')
  const settled = (locator) => locator.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => {}))
  const sizeOf = (locator) => locator.evaluate((el) => [el.offsetWidth, el.offsetHeight])
  const size = await sizeOf(card)
  for (const tab of [plannedTab, readingTab, readTab]) { await tab.click(); assert.deepEqual(await sizeOf(card), size, 'the shelf keeps its size') }
  await card.getByRole('button', { name: 'The Hobbit', exact: true }).press('Enter')
  assert.deepEqual(await sizeOf(card), size, '…with a book open too')
  await settled(bookPage)
  const beside = await Promise.all([bookPage.boundingBox(), card.boundingBox()])
  assert.ok(beside[0].x + beside[0].width <= beside[1].x && beside[0].x >= 0, 'the page opens to the left of the card')
  const hobbit = await bookPage.innerText()
  assert.match(hobbit, /Finished[\s\S]*4\.3[\s\S]*4,687,385 ratings[\s\S]*4 \/ 5[\s\S]*lived a hobbit/)
  assert.match(hobbit, /<b>Not markup<\/b>/, 'Goodreads text is never markup')
  const genres = bookPage.getByRole('list', { name: 'Genres' }).getByRole('listitem')
  assert.deepEqual(await genres.allTextContents(), ['Portal Fantasy', 'Mythic Fiction'], 'the saved override wins after reload')
  const detailsLink = bookPage.locator('dt').getByRole('link', { name: 'Goodreads', exact: true })
  assert.equal(await bookPage.locator('a').count(), 1)
  assert.equal(await detailsLink.getAttribute('href'), 'https://www.goodreads.com/book/show/5907.The_Hobbit')
  assert.equal(await detailsLink.getAttribute('rel'), 'noopener')
  assert.equal(await detailsLink.getAttribute('target'), '_blank')
  assert.equal(await bookPage.locator('.book-paper').count(), 0)
  assert.equal(await bookPage.locator('.book-synopsis').evaluate((el) => el.scrollHeight === el.clientHeight), true, 'the synopsis is fully expanded')
  assert.equal(await bookPage.locator('.book-page-scroll').evaluate((el) => el.scrollHeight > el.clientHeight), true, 'the book page scrolls')
  await boss.screenshot({ path: `${SHOTS}/bookshelf-open.png` })
  // Escape puts the book back, then closes the shelf
  await boss.keyboard.press('Escape')
  assert.deepEqual([await bookPage.isVisible(), await card.isVisible()], [false, true])
  assert.equal(await boss.evaluate(() => document.activeElement?.textContent), 'The Hobbit')
  await card.getByRole('button', { name: 'Edit shelf' }).click()
  await card.locator('.books li', { hasText: 'The Hobbit' }).getByRole('button', { name: 'Edit', exact: true }).click()
  const genreInput = form.getByRole('textbox', { name: 'Genres' })
  assert.equal(await genreInput.inputValue(), 'Portal Fantasy, Mythic Fiction')
  await form.locator('[name="goodreadsUrl"]').press('Tab')
  assert.ok(await genreInput.evaluate((el) => el === document.activeElement && getComputedStyle(el).outlineStyle === 'solid'))
  await genreInput.fill('')
  await form.getByRole('button', { name: 'Save' }).click()
  await card.locator('.book-status', { hasText: 'Saved “The Hobbit”' }).waitFor()
  assert.equal((await configDoc('books')).items[0].genres, undefined)
  await card.getByRole('button', { name: 'Done' }).click()
  await card.getByRole('button', { name: 'The Hobbit', exact: true }).press('Enter')
  assert.deepEqual(await genres.allTextContents(), ['Fantasy', 'Classics'], 'clearing the override restores Goodreads genres')
  await boss.keyboard.press('Escape')
  await readingTab.click()
  await card.getByRole('button', { name: 'Jonathan Strange & Mr Norrell', exact: true }).press('Enter')
  assert.deepEqual(await bookPage.locator('dt').allTextContents(), ['Matthew’s rating'], 'the unlinked book has no Goodreads row')
  assert.equal(await bookPage.locator('.book-unrated').innerText(), 'not rated yet')
  assert.equal(await bookPage.locator('.book-paper').count(), 0, 'a blank review is omitted')
  await boss.keyboard.press('Escape')

  const reader = await pageFor({ viewport: { width: 320, height: 720 } })
  await reader.goto(`${ORIGIN}/cottage/?q=low&open=books`)
  await reader.locator('body.ready').waitFor({ timeout: 60000 })
  const readerCard = reader.locator('#card')
  await readerCard.getByRole('button', { name: 'Piranesi', exact: true }).waitFor()
  assert.equal(await readerCard.getByRole('button', { name: 'Edit shelf' }).count(), 0)
  const profiles = readerCard.getByRole('navigation', { name: 'Matthew’s reading profiles' })
  for (const name of ['Reading', 'Planned', 'Read']) {
    await readerCard.getByRole('tab', { name, exact: true }).click()
    const goodreads = profiles.getByRole('link', { name: 'Goodreads' })
    const anilist = profiles.getByRole('link', { name: 'AniList' })
    assert.equal(await goodreads.getAttribute('href'), 'https://www.goodreads.com/user/show/207213751-matthew-suban')
    assert.equal(await anilist.getAttribute('href'), 'https://anilist.co/user/StarLyfe/')
    await goodreads.click({ trial: true })
    await anilist.click({ trial: true })
  }
  assert.equal(await readerCard.evaluate((el) => el.scrollWidth <= el.clientWidth), true, 'tabs fit on a 320px mobile viewport')
  await readerCard.screenshot({ path: `${SHOTS}/bookshelf-phone.png` })
  // on a phone the book's page lies over the shelf, which can't be reached until it goes
  await readerCard.getByRole('button', { name: 'The Hobbit', exact: true }).click()
  await settled(readerCard.locator('.book-page'))
  const [pageBox, shelfBox] = await Promise.all([readerCard.locator('.book-page').boundingBox(), readerCard.boundingBox()])
  assert.deepEqual(pageBox, shelfBox)
  assert.equal(await readerCard.locator('#card-body').evaluate((el) => el.inert), true)
  assert.equal(await readerCard.locator('.book-page-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await readerCard.screenshot({ path: `${SHOTS}/bookshelf-phone-open.png` })
  await readerCard.getByRole('button', { name: 'Back to the shelf' }).click()
  assert.equal(await readerCard.locator('#card-body').evaluate((el) => el.inert), false)
  await reader.context().close()

  // ---------------------------------------------------------------- the admin: a bottle, in the cottage's cabinet
  await boss.goto(`${ORIGIN}/cottage/?q=low&open=fragrances`)
  await boss.locator('body.ready').waitFor({ timeout: 60000 })
  await boss.locator('.fragrance-mount [data-edit-bottle]').waitFor({ timeout: 20000 })
  await boss.locator(`.fragrance-mount [data-id="${OTHER}"]`).click()
  await boss.locator('.fragrance-mount [data-edit-bottle]').click()
  const bottleForm = boss.locator('[data-bottle-form]')
  assert.equal(await bottleForm.locator('[name="amount"]').inputValue(), '110', 'the form starts from what the page shows')
  await bottleForm.locator('[name="rating"]').fill('11')
  await bottleForm.getByRole('button', { name: 'Save' }).click()
  assert.match(await boss.locator('.bottle-error').innerText(), /0 to 10/)
  await bottleForm.locator('[name="rating"]').fill('7.5')
  await bottleForm.locator('[name="clearPrice"]').check()
  assert.equal(await bottleForm.locator('[name="amount"]').isVisible(), false, 'showing no price hides the price fields')
  await bottleForm.getByRole('button', { name: 'Save' }).click()
  await boss.locator('.fragrance-status', { hasText: 'Saved.' }).waitFor()
  assert.match(await boss.locator('.fragrance-mount .fragrance-detail').innerText(), /Price pending verification/)
  let bottles = (await configDoc('fragrances')).bottles
  assert.deepEqual(bottles[String(OTHER)], { rating: 7.5, clearPrice: true })
  // on a phone the cabinet is a sheet: editing opens it all the way
  await boss.setViewportSize({ width: 390, height: 844 })
  await boss.locator('.fragrance-catalog').evaluate((el) => { el.dataset.sheet = 'half' })
  await boss.locator('.fragrance-mount [data-edit-bottle]').click()
  assert.equal(await boss.locator('.fragrance-catalog').getAttribute('data-sheet'), 'full')
  assert.equal(await bottleForm.locator('[name="rating"]').isVisible(), true, 'the form shows in the sheet')
  assert.equal(await bottleForm.locator('[name="rating"]').inputValue(), '7.5', 'the saved rating fills the form')
  await boss.screenshot({ path: `${SHOTS}/cabinet-phone.png` })
  await bottleForm.locator('[name="rating"]').press('Escape')
  assert.equal(await bottleForm.count(), 0, 'Escape cancels the edit')
  assert.equal(await boss.locator('.fragrance-mount').count(), 1, '…and the cabinet stays open')
  await boss.setViewportSize({ width: 1280, height: 900 })

  // ---------------------------------------------------------------- the admin: a bottle, on the plain collection page
  await boss.goto(`${ORIGIN}/cottage/collection/`)
  await boss.locator(`[data-id="${BOTTLE}"]`).click()
  await boss.locator('[data-edit-bottle]').waitFor()
  await boss.locator('[data-edit-bottle]').click()
  await bottleForm.locator('[name="rating"]').fill('8.5')
  await bottleForm.locator('[name="rank"]').fill('1')
  await bottleForm.locator('[name="notes"]').fill('Vanilla and apple on a cold night. My favourite.')
  await bottleForm.locator('[name="amount"]').fill('55')
  await bottleForm.locator('[name="size"]').fill('105 ml')
  await bottleForm.locator('[name="year"]').fill('2014')
  await boss.screenshot({ path: `${SHOTS}/bottle-form.png` })
  await bottleForm.getByRole('button', { name: 'Save' }).click()
  await boss.locator('.fragrance-status', { hasText: 'Saved.' }).waitFor()
  assert.equal(await boss.evaluate(() => document.activeElement?.hasAttribute('data-edit-bottle')), true, 'focus returns to Edit bottle')
  let detail = await detailText(boss)
  assert.match(detail, /\$55/)
  assert.match(detail, /105 ml|105 ml/)
  assert.match(detail, /#1 of/)
  assert.match(detail, /2014/)
  assert.match(detail, /Vanilla and apple/)
  bottles = (await configDoc('fragrances')).bottles
  assert.equal(bottles[String(OTHER)].clearPrice, true, 'an edit elsewhere is kept')
  const saved = bottles[String(BOTTLE)]
  assert.equal(saved.rating, 8.5)
  assert.equal(saved.rank, 1)
  assert.equal(saved.year, 2014)
  assert.equal(saved.msrp.amount, 55)
  assert.equal(saved.msrp.size, '105 ml')
  assert.equal(saved.concentration, undefined, 'unchanged sourced values are not copied into the override')
  // filters and sort read the new values at once
  await boss.selectOption('[data-rating]', '8')
  assert.equal(await boss.locator('[role="listbox"] li').count(), 1)
  await boss.selectOption('[data-rating]', '')
  await boss.selectOption('[data-sort]', 'rank')
  assert.equal(await boss.locator('[role="listbox"] li').first().getAttribute('data-id'), String(BOTTLE), 'rank 1 sorts first')
  await boss.selectOption('[data-price]', 'pending')
  assert.ok(await boss.locator(`[role="listbox"] [data-id="${OTHER}"]`).count(), 'a cleared price counts as pending')
  await boss.selectOption('[data-price]', '')
  await boss.screenshot({ path: `${SHOTS}/bottle-saved.png` })

  // a visitor sees it after a reload, without signing in
  {
    const page = await pageFor()
    await page.goto(`${ORIGIN}/cottage/collection/`)
    await page.locator(`[data-id="${BOTTLE}"]`).click()
    await page.waitForFunction(() => /\$55/.test(document.querySelector('.fragrance-detail')?.textContent ?? ''))
    assert.match(await detailText(page), /Vanilla and apple/)
    assert.equal(await page.locator('[data-edit-bottle]').count(), 0)
    await page.context().close()
  }

  // undo goes back to the sourced details
  await boss.reload()
  await boss.locator(`[data-id="${BOTTLE}"]`).click()
  await boss.locator('[data-edit-bottle]').click()
  await bottleForm.getByRole('button', { name: 'Back to the sourced details' }).click()
  await boss.locator('.fragrance-status', { hasText: 'Back to the sourced details.' }).waitFor()
  detail = await detailText(boss)
  assert.match(detail, /\$50/)
  bottles = (await configDoc('fragrances')).bottles
  assert.equal(bottles[String(BOTTLE)], undefined)
  assert.ok(bottles[String(OTHER)], 'the other bottle keeps its edit')

  // a phone: the form fits
  await boss.setViewportSize({ width: 390, height: 844 })
  await boss.locator('[data-edit-bottle]').click()
  assert.equal(await boss.evaluate(() => document.documentElement.scrollWidth), 390, 'no sideways scroll on a phone')
  await boss.screenshot({ path: `${SHOTS}/bottle-form-phone.png`, fullPage: true })

  // signing out takes the tools away
  await boss.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
  await boss.locator('[data-edit-bottle], [data-bottle-form]').first().waitFor({ state: 'detached' })

  // verify the cottage overlay exposes Admin shelf shortcuts in-place without reloading
  await boss.setViewportSize({ width: 1280, height: 900 })
  await boss.goto(`${ORIGIN}/cottage/?q=low`)
  await boss.locator('body.ready').waitFor({ timeout: 60000 })
  await boss.evaluate(() => { window.__cottageAlive = true })
  await boss.locator('#cottage-menu-btn').click()
  await boss.locator('#cottage-site-menu a[href="#/account"]').click()
  await boss.locator('dialog[data-account-settings-overlay][open]').waitFor()
  await login(boss, 'visitor')
  await boss.waitForSelector('#profile-card:not([hidden])')
  assert.equal(await boss.locator('#as-tab-admin').isVisible(), false, 'non-admin sees no Admin tab in cottage overlay')
  await boss.evaluate(async () => (await import('/src/shared/auth.ts')).signOutAccount())
  await boss.waitForSelector('#profile-card', { state: 'hidden' })
  await login(boss, 'boss')
  await boss.locator('#as-tab-admin:not([hidden])').waitFor()
  await boss.locator('#as-tab-admin').click()
  await boss.locator('[data-open-cottage-thing="books"]').click()
  await boss.locator('#card.open[data-thing="books"]').waitFor({ timeout: 15000 })
  assert.equal(await boss.evaluate(() => window.__cottageAlive), true, 'cottage did not reload when opening bookshelf from overlay')

  assert.deepEqual(errors, [], 'no console errors')
  console.log('cottage admin: all checks passed (page + overlay)')
} finally {
  await browser.close()
  await server.close()
}

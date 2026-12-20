// Run: firebase emulators:exec --config firebase/firebase.json --project demo-chat-images --only auth,firestore "node scripts/test-chat-images.mjs"
import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { createServer } from 'vite'

const projectId = 'demo-chat-images'
assert.equal(process.env.GCLOUD_PROJECT, projectId)
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099')
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
Object.assign(process.env, { FIREBASE_PROJECT_ID: projectId, FIREBASE_NAMESPACE: 'main', VITE_FIREBASE_PROJECT_ID: projectId })

const app = initializeApp({ projectId }, 'chat-image-test')
const auth = getAuth(app)
const db = getFirestore(app)
const server = await createServer({ server: { host: '127.0.0.1', port: 4878, strictPort: true }, logLevel: 'error' })
const origin = 'http://127.0.0.1:4878'

// A 2×2 solid-color WebP encoded by cwebp.
const webp = Buffer.from('UklGRjQAAABXRUJQVlA4ICgAAACwAQCdASoCAAIAAgA0JZgCdLoABKoAAP4TH8WtbhaWH6PrhFkBAAAA', 'base64')

// A GIF with a comment extension large enough to exercise Firestore chunking.
const smallGif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')
const commentBlock = Buffer.alloc(256, 65)
commentBlock[0] = 255
const gif = Buffer.concat([
  smallGif.subarray(0, -1), Buffer.from([0x21, 0xfe]),
  ...Array(3000).fill(commentBlock), Buffer.from([0, 0x3b]),
])
async function user(uid, admin = false) {
  await auth.createUser({ uid, displayName: uid })
  if (admin) await auth.setCustomUserClaims(uid, { admin: true })
  const token = await auth.createCustomToken(uid)
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, returnSecureToken: true }) })
  assert.equal(res.status, 200)
  return (await res.json()).idToken
}
function upload(token, bytes = webp, type = 'image/webp') {
  const body = new FormData()
  body.set('image', new Blob([bytes], { type }), 'image.webp')
  body.set('text', 'emulator image')
  body.set('color', '#aabbcc')
  return fetch(`${origin}/api/chat-image`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body })
}

function remove(token, messageId) {
  return fetch(`${origin}/api/chat-image?messageId=${messageId}`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
  })
}

function readMessage(token, messageId) {
  const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`
  return fetch(`${base}/sites/main/chatMessages/${messageId}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
}

try {
  await server.listen()
  const alice = await user('alice')
  const bob = await user('bob')
  const admin = await user('moderator', true)
  assert.equal((await upload(null)).status, 401)
  assert.equal((await upload(alice, Buffer.from('plain text'), 'text/plain')).status, 415)
  assert.equal((await upload(alice, Buffer.from('not an image'), 'image/webp')).status, 415)
  assert.equal((await upload(alice, Buffer.alloc(1024 * 1024 + 1), 'image/webp')).status, 413)
  const results = await Promise.all([upload(alice), upload(alice)])
  const [created, limited] = results.sort((a, b) => a.status - b.status)
  assert.equal(created.status, 200, await created.clone().text())
  assert.equal(limited.status, 429)
  assert.equal((await limited.json()).window, 'minute')
  const saved = await created.json()
  const visitorView = await readMessage(bob, saved.messageId)
  assert.equal(visitorView.status, 200, await visitorView.clone().text())
  const { fields } = await visitorView.json()
  assert.equal(fields.text.stringValue, 'emulator image')
  assert.equal(fields.authorId.stringValue, 'alice')
  assert.equal(fields.attachment.mapValue.fields.id.stringValue, saved.attachment.id)

  const imageUrl = `${origin}/api/chat-image?id=${saved.attachment.id}`
  const image = await fetch(`${imageUrl}&messageId=${saved.messageId}`)
  assert.equal(image.status, 200)
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), webp)
  assert.match(image.headers.get('cache-control'), /immutable/)
  assert.equal((await fetch(imageUrl, { headers: { 'If-None-Match': image.headers.get('etag') } })).status, 304)
  assert.equal((await remove(bob, saved.messageId)).status, 403)

  await db.doc('sites/main/chatMessages/mistagged').set({ text: 'mistagged copy', attachment: saved.attachment })
  assert.equal((await fetch(`${imageUrl}&messageId=mistagged`)).status, 404)
  assert.equal((await (await remove(admin, 'mistagged')).json()).imageDeleted, false)
  assert.equal((await fetch(imageUrl)).status, 200)

  const removed = await remove(admin, saved.messageId)
  assert.equal(removed.status, 200, await removed.clone().text())
  assert.equal((await readMessage(bob, saved.messageId)).status, 404)
  assert.equal((await fetch(imageUrl)).status, 404)

  const times = Array.from({ length: 20 }, (_, i) => Date.now() - (i + 2) * 60_000)
  await db.doc('sites/main/chatImageLimits/alice').set({ uploads: times, lastUploadAt: times[0] })
  const daily = await upload(alice)
  assert.equal(daily.status, 429)
  assert.equal((await daily.json()).window, 'day')

  const gifResponse = await upload(bob, gif, 'image/gif')
  assert.equal(gifResponse.status, 200, await gifResponse.clone().text())
  const gifSaved = await gifResponse.json()
  assert.equal(gifSaved.chunks, 2)
  const gifDoc = db.doc(`sites/main/chatImages/${gifSaved.attachment.id}`)
  const gifRead = await fetch(`${origin}/api/chat-image?id=${gifSaved.attachment.id}`)
  assert.equal(gifRead.headers.get('content-type'), 'image/gif')
  assert.deepEqual(Buffer.from(await gifRead.arrayBuffer()), gif)
  assert.equal((await remove(admin, gifSaved.messageId)).status, 200)
  assert.ok((await gifDoc.collection('chunks').get()).empty)
  assert.equal((await gifDoc.get()).exists, false)
  console.log('PASS: upload and second visitor read, signed-out/type/size rejection, concurrent and daily limits, caching, ownership, and admin deletion with chunk cleanup')
} finally {
  await server.close()
  await deleteApp(app)
}

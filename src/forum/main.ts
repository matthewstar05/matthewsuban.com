import '../shared/staleBuild'
import './forum.css'
import diaryEntries from 'virtual:diary'
import { type AuthState } from '../shared/auth'
import { isSafeAvatarUrl } from '../shared/avatarUrl'
import { firestoreNamespace } from '../shared/collections'
import { CHAT_IMAGE_API, chatImageUrl, chatMessageIdFromReportPath, isValidChatImageId } from '../shared/chatImage'
import { mountAuthWidget } from '../shared/authWidget'
import { isFirebaseConfigured } from '../shared/firebase'
import { devAdmin } from '../shared/forumAccess'
import { chatModerationWords, forumGate } from '../content'
import {
  addComment, buildCommentTree, createThread, deleteComment, deleteThread, dismissReport,
  getUserVote, loadComments, loadReports, loadThreads, submitReport, togglePinThread,
  toggleVote, updateThread, type BoardId, type CommentNode, type ForumComment, type ForumThread, type SortMode,
} from './data'
import { esc, fmtDate, fmtDateTime, formatPlainText } from './format'

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T

const BOARD_NAMES: Record<BoardId, string> = {
  all: 'All Boards',
  blog: "Matthew's Blog",
  general: 'General',
  projects: 'Projects',
  photography: 'Photography',
}
const PAGE_SIZE = 10
const POST_COOLDOWN_MS = 15_000
const COMMENT_COOLDOWN_MS = 3_000

const viewEl = $('#forum-view')
const statusEl = $('#forum-status')
const newPostBtn = $<HTMLButtonElement>('#new-post-btn')
const reportsBtn = $<HTMLButtonElement>('#reports-btn')
const composerDialog = $<HTMLDialogElement>('#composer-dialog')
const composerForm = $<HTMLFormElement>('#composer-form')
const composerTitleEl = $('#composer-title')
const composerBoard = $<HTMLSelectElement>('#composer-board')
const composerSubject = $<HTMLInputElement>('#composer-subject')
const composerBody = $<HTMLTextAreaElement>('#composer-body')
const composerErr = $('#composer-error')
const composerSubmit = $<HTMLButtonElement>('#composer-submit')
const blogOpt = $<HTMLOptionElement>('#opt-blog')
const reportsDialog = $<HTMLDialogElement>('#reports-dialog')
const reportsList = $('#reports-list')

let auth: AuthState | null = null
let threads: ForumThread[] = []
let activeBoard: BoardId = 'all'
let searchQuery = ''
let sortMode: SortMode = 'recent'
let page = 1
let currentThreadId: string | null = null
let currentComments: ForumComment[] = []
let currentVote: 1 | -1 | null = null
let replyParentId: string | null = null
let editingThread: ForumThread | null = null
let lastPostAt = 0
let lastCommentAt = 0

function initChrome() {
  // original 88x31 pixel-art badges drawn inline as crisp SVG
  const badges = [
    ['HTML 4.0', 'COMPLIANT', '#000080', '#ffff00'],
    ['THREE.JS', 'WEBGL2 3D', '#2b580c', '#d8f3dc'],
    ['PET SELENE', 'FREE CATS', '#6b1d45', '#ffd6e7'],
    ['800 x 600', 'BEST VIEWED', '#4a4a4a', '#ffffff'],
    ['COZY FIRE', '24/7 CHAT', '#7f2700', '#ffdf9e'],
    ['90s BBS', 'NO TRACKERS', '#004d4d', '#aefeff'],
  ]
  $('#badges').innerHTML = badges.map(([top, bot, bg, fg]) => `
    <svg viewBox="0 0 88 31" role="img" aria-label="${esc(top)} ${esc(bot)}">
      <rect width="88" height="31" fill="${bg}" stroke="#fff" stroke-width="1"/>
      <rect x="1" y="1" width="86" height="29" fill="none" stroke="#000" stroke-width="1"/>
      <line x1="2" y1="15" x2="86" y2="15" stroke="${fg}" stroke-opacity="0.45"/>
      <text x="44" y="11" fill="${fg}" font-family="Verdana,sans-serif" font-size="8" font-weight="bold" text-anchor="middle">${esc(top)}</text>
      <text x="44" y="25" fill="#ffffff" font-family="Courier New,monospace" font-size="8" font-weight="bold" text-anchor="middle">${esc(bot)}</text>
    </svg>`).join('')

  // classic local hit counter (session-deduped)
  try {
    const k = 'ms-bbs-hits'
    const s = 'ms-bbs-hit-session'
    let n = Number(localStorage.getItem(k) || '482')
    if (!sessionStorage.getItem(s)) { n += 1; localStorage.setItem(k, String(n)); sessionStorage.setItem(s, '1') }
    $('#hit-counter').textContent = String(n).padStart(6, '0')
  } catch { /* ignore storage disabled */ }
}

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '')
  if (h.startsWith('t/')) {
    currentThreadId = decodeURIComponent(h.slice(2))
    return
  }
  currentThreadId = null
  if (h.startsWith('board/')) {
    const b = h.slice(6) as BoardId
    if (b in BOARD_NAMES) activeBoard = b
  }
}

function setStatus(msg: string) {
  statusEl.textContent = msg
}

function filteredThreads(): ForumThread[] {
  const q = searchQuery.trim().toLowerCase()
  const list = threads.filter((t) => {
    if (activeBoard !== 'all' && t.board !== activeBoard) return false
    if (q && !t.title.toLowerCase().includes(q) && !t.body.toLowerCase().includes(q) && !t.authorName.toLowerCase().includes(q)) return false
    return true
  })
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (sortMode === 'upvoted') return b.voteCount - a.voteCount || b.createdAt - a.createdAt
    if (sortMode === 'replies') return b.commentCount - a.commentCount || b.createdAt - a.createdAt
    return b.createdAt - a.createdAt
  })
}

function syncToolbar() {
  document.querySelectorAll<HTMLElement>('[data-board]').forEach((el) => {
    el.setAttribute('aria-selected', String(el.dataset.board === activeBoard))
  })
  const signedIn = Boolean(auth?.user && auth?.profile)
  newPostBtn.disabled = !isFirebaseConfigured()
  newPostBtn.textContent = signedIn ? '+ New Thread' : 'Sign in to Post'
  reportsBtn.hidden = !auth?.isAdmin
  blogOpt.hidden = !auth?.isAdmin
}

async function refreshThreads() {
  if (!isFirebaseConfigured()) {
    threads = []
    setStatus('Firebase is not configured yet (public VITE_FIREBASE_* env vars missing). Showing offline diary archive.')
    render()
    return
  }
  setStatus('Connecting to bulletin board…')
  try {
    threads = await loadThreads(Boolean(auth?.isAdmin))
    setStatus('')
    if (currentThreadId) await openThreadData(currentThreadId)
    else render()
  } catch (err) {
    setStatus(err instanceof Error ? err.message : 'Could not load threads.')
    render()
  }
}

async function openThreadData(id: string) {
  currentThreadId = id
  replyParentId = null
  const t = threads.find((x) => x.id === id)
  if (!t) {
    render()
    return
  }
  setStatus('Loading replies…')
  try {
    const [comments, vote] = await Promise.all([
      loadComments(t),
      auth?.user && t.source === 'communityPosts' ? getUserVote(t.id, auth.user.uid) : Promise.resolve(null),
    ])
    currentComments = comments
    currentVote = vote
    setStatus('')
  } catch (err) {
    currentComments = []
    setStatus(err instanceof Error ? err.message : 'Could not load comments.')
  }
  render()
}

function renderCommentNodes(nodes: CommentNode[], thread: ForumThread): string {
  const canModerate = Boolean(auth?.isAdmin)
  const uid = auth?.user?.uid
  return nodes.map((n) => {
    const c = n.comment
    const canDelete = Boolean(canModerate || (uid && uid === c.authorId))
    const canReply = Boolean(auth?.user && thread.source === 'communityPosts')
    const av = isSafeAvatarUrl(c.authorAvatarURL)
      ? `<img src="${esc(c.authorAvatarURL)}" alt="" width="18" height="18" style="border-radius:50%;object-fit:cover;vertical-align:middle" referrerpolicy="no-referrer" />`
      : ''
    const html = `<article class="bbs-comment" style="--depth:${n.depth}" data-cid="${esc(c.id)}">
      <div class="bbs-comment-meta">
        ${av} <strong>${esc(c.authorName)}</strong> · <time>${esc(fmtDateTime(c.createdAt))}</time>
        ${canReply ? `<button type="button" class="win-btn" data-reply-to="${esc(c.id)}" data-reply-author="${esc(c.authorName)}">Reply</button>` : ''}
        ${auth?.user ? `<button type="button" class="win-btn" data-report="sites/main/${thread.source}/${esc(thread.id)}/comments/${esc(c.id)}" data-report-title="Comment by ${esc(c.authorName)}">Report</button>` : ''}
        ${canDelete ? `<button type="button" class="win-btn danger" data-del-comment="${esc(c.id)}">Delete</button>` : ''}
      </div>
      <div class="bbs-comment-text">${formatPlainText(c.content)}</div>
    </article>`
    return html + renderCommentNodes(n.children, thread)
  }).join('')
}

function renderListView() {
  const list = filteredThreads()
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  if (page > totalPages) page = totalPages
  const slice = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const diaryBlock = (activeBoard === 'all' || activeBoard === 'blog') && diaryEntries.length
    ? `<div class="bbs-diary-box">
        <h3>📓 From Matthew's Island Diary</h3>
        <ul class="bbs-diary-list">${diaryEntries.map((d) => `
          <li><a href="/diary/#${esc(d.slug)}"><strong>${esc(d.title)}</strong></a> <span class="bbs-author">(${esc(d.date)})</span></li>`).join('')}
        </ul>
      </div>`
    : ''

  viewEl.innerHTML = `
    <div class="bbs-controls">
      <form id="search-form" class="bbs-search">
        <label for="search-input"><strong>Search:</strong></label>
        <input id="search-input" type="search" value="${esc(searchQuery)}" placeholder="title, body, author..." />
        <button type="submit" class="win-btn">Find</button>
        ${searchQuery ? `<button type="button" class="win-btn" id="clear-search">Clear</button>` : ''}
      </form>
      <div class="bbs-search">
        <label for="sort-select"><strong>Sort:</strong></label>
        <select id="sort-select">
          <option value="recent" ${sortMode === 'recent' ? 'selected' : ''}>Newest</option>
          <option value="upvoted" ${sortMode === 'upvoted' ? 'selected' : ''}>Most Upvoted</option>
          <option value="replies" ${sortMode === 'replies' ? 'selected' : ''}>Most Replies</option>
        </select>
      </div>
    </div>
    ${slice.length ? `<table class="bbs-table">
      <thead>
        <tr>
          <th style="width:120px">Board</th>
          <th>Subject &amp; Author</th>
          <th style="width:80px">Score</th>
          <th style="width:80px">Replies</th>
          <th style="width:130px">Posted</th>
        </tr>
      </thead>
      <tbody>
        ${slice.map((t) => `<tr>
          <td><span class="bbs-board-tag ${t.board === 'blog' ? 'blog' : ''}">${esc(BOARD_NAMES[t.board])}</span></td>
          <td>
            ${t.pinned ? '<span class="bbs-pin">PINNED</span>' : ''}
            <button type="button" class="bbs-thread-link" data-open-thread="${esc(t.id)}">${esc(t.title)}</button>
            <div class="bbs-author">by ${esc(t.authorName)}</div>
          </td>
          <td data-label="Score"><strong>${t.voteCount >= 0 ? `+${t.voteCount}` : t.voteCount}</strong></td>
          <td data-label="Replies">${t.commentCount}</td>
          <td data-label="Posted">${esc(fmtDate(t.createdAt))}</td>
        </tr>`).join('')}
      </tbody>
    </table>` : `<p class="bbs-thread-card">No threads in this board match yet. Be the first to start one!</p>`}
    <div class="bbs-pagination">
      <button type="button" class="win-btn" data-page="-1" ${page <= 1 ? 'disabled' : ''}>« Prev</button>
      <span>Page <strong>${page}</strong> of <strong>${totalPages}</strong> (${list.length} threads)</span>
      <button type="button" class="win-btn" data-page="1" ${page >= totalPages ? 'disabled' : ''}>Next »</button>
    </div>
    ${diaryBlock}`
}

function renderThreadView() {
  const t = threads.find((x) => x.id === currentThreadId)
  if (!t) {
    viewEl.innerHTML = `<div class="bbs-thread-card"><p>Thread not found (it may have been deleted).</p><button type="button" class="win-btn" id="back-list">← Back to ${esc(BOARD_NAMES[activeBoard])}</button></div>`
    return
  }
  const tree = buildCommentTree(currentComments)
  const isAuthor = Boolean(auth?.user && auth.user.uid === t.authorId)
  const canEdit = Boolean(auth?.isAdmin || (isAuthor && t.source === 'communityPosts'))
  const signedIn = Boolean(auth?.user && auth?.profile)

  viewEl.innerHTML = `
    <p style="margin:0 0 8px"><button type="button" class="win-btn" id="back-list">← Back to ${esc(BOARD_NAMES[activeBoard])}</button></p>
    <article class="bbs-thread-card">
      <div class="bbs-thread-head">
        <div>
          <span class="bbs-board-tag ${t.board === 'blog' ? 'blog' : ''}">${esc(BOARD_NAMES[t.board])}</span>
          ${t.pinned ? '<span class="bbs-pin">PINNED</span>' : ''}
          <h2>${esc(t.title)}</h2>
          <div class="bbs-author">Posted by <strong>${esc(t.authorName)}</strong> on ${esc(fmtDateTime(t.createdAt))}${t.updatedAt > t.createdAt + 2000 ? ` · edited ${esc(fmtDateTime(t.updatedAt))}` : ''}</div>
        </div>
        ${t.source === 'communityPosts' ? `<div class="bbs-vote-box" aria-label="Post votes">
          <button type="button" class="win-btn ${currentVote === 1 ? 'active' : ''}" data-vote="1" ${signedIn ? '' : 'disabled'} aria-label="Upvote">▲</button>
          <strong style="padding:0 6px">${t.voteCount}</strong>
          <button type="button" class="win-btn ${currentVote === -1 ? 'active' : ''}" data-vote="-1" ${signedIn ? '' : 'disabled'} aria-label="Downvote">▼</button>
        </div>` : ''}
      </div>
      <div class="bbs-post-body">${formatPlainText(t.body)}</div>
      <div class="bbs-post-actions">
        ${canEdit ? `<button type="button" class="win-btn" id="edit-thread">Edit</button><button type="button" class="win-btn danger" id="delete-thread">Delete</button>` : ''}
        ${auth?.isAdmin && t.source === 'communityPosts' ? `<button type="button" class="win-btn" id="pin-thread">${t.pinned ? 'Unpin' : 'Pin thread'}</button>` : ''}
        ${signedIn ? `<button type="button" class="win-btn" data-report="sites/main/${t.source}/${esc(t.id)}" data-report-title="${esc(t.title)}">Report</button>` : ''}
      </div>
    </article>

    <section class="bbs-comments" aria-label="Replies">
      <h3>Replies (${currentComments.length})</h3>
      ${currentComments.length ? renderCommentNodes(tree, t) : '<p class="bbs-author">No replies yet.</p>'}
      ${signedIn
        ? `<form id="reply-form" class="bbs-reply-form">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <strong id="reply-heading">${replyParentId ? 'Replying to comment' : 'Post a reply'}</strong>
              ${replyParentId ? '<button type="button" class="win-btn" id="cancel-reply">Reply to thread instead</button>' : ''}
            </div>
            <textarea id="reply-text" rows="4" maxlength="2000" required placeholder="Write a plain-text reply (max 2000 chars)..."></textarea>
            <div><button type="submit" class="win-btn primary">Post Reply</button></div>
          </form>`
        : '<p class="bbs-author"><strong>Sign in with Google above to post a reply or vote.</strong></p>'}
    </section>`
}

function render() {
  syncToolbar()
  if (currentThreadId) renderThreadView()
  else renderListView()
}

function openComposer(edit?: ForumThread) {
  if (!auth?.user || !auth?.profile) {
    setStatus('Sign in with Google first to post a thread.')
    document.querySelector<HTMLButtonElement>('[data-auth-in]')?.focus()
    return
  }
  editingThread = edit ?? null
  composerTitleEl.textContent = edit ? 'Edit Thread' : 'Post New Thread'
  composerSubmit.textContent = edit ? 'Save Edit' : 'Submit Post'
  composerErr.textContent = ''
  if (edit) {
    composerBoard.value = edit.board
    composerBoard.disabled = true
    composerSubject.value = edit.title
    composerBody.value = edit.body
  } else {
    composerBoard.disabled = false
    composerBoard.value = activeBoard === 'blog' && auth.isAdmin ? 'blog' : (activeBoard === 'all' || activeBoard === 'blog' ? 'general' : activeBoard)
    composerSubject.value = ''
    composerBody.value = ''
  }
  composerDialog.showModal()
}

composerForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!auth?.user || !auth?.profile) return
  const title = composerSubject.value.trim()
  const body = composerBody.value.trim()
  const board = composerBoard.value as ForumThread['board']
  if (!title || !body) {
    composerErr.textContent = 'Subject and message are required.'
    return
  }
  if (!editingThread && !auth.isAdmin) {
    if (board === 'blog') {
      composerErr.textContent = "Only Matthew (admin) can start a post in Matthew's Blog."
      return
    }
    const wait = POST_COOLDOWN_MS - (Date.now() - lastPostAt)
    if (wait > 0) {
      composerErr.textContent = `Please wait ${Math.ceil(wait / 1000)}s before posting another thread.`
      return
    }
  }
  composerSubmit.disabled = true
  composerErr.textContent = ''
  try {
    if (editingThread) {
      await updateThread(editingThread, title, body)
      composerDialog.close()
      await refreshThreads()
    } else {
      const id = await createThread(auth.user, auth.profile, { board, title, body })
      lastPostAt = Date.now()
      composerDialog.close()
      location.hash = `#/t/${encodeURIComponent(id)}`
      await refreshThreads()
    }
  } catch (err) {
    composerErr.textContent = err instanceof Error ? err.message : 'Post failed.'
  } finally {
    composerSubmit.disabled = false
  }
})

$('#composer-close').addEventListener('click', () => composerDialog.close())
$('#composer-cancel').addEventListener('click', () => composerDialog.close())
$('#reports-close').addEventListener('click', () => reportsDialog.close())

newPostBtn.addEventListener('click', () => {
  if (!auth?.user) document.querySelector<HTMLButtonElement>('[data-auth-in]')?.click()
  else openComposer()
})

reportsBtn.addEventListener('click', async () => {
  if (!auth?.isAdmin) return
  reportsList.innerHTML = '<p>Loading moderation reports…</p>'
  reportsDialog.showModal()
  try {
    const reps = await loadReports()
    reportsList.innerHTML = reps.length
      ? reps.map((r) => {
        const chatMsgId = chatMessageIdFromReportPath(r.targetPath, firestoreNamespace())
        const thumb = chatMsgId && r.attachmentId && isValidChatImageId(r.attachmentId)
          ? `<div class="bbs-report-pic"><img src="${esc(chatImageUrl(r.attachmentId, chatMsgId))}" alt="${esc(chatModerationWords.pictureAlt)}" loading="lazy" /></div>`
          : ''
        const delChat = chatMsgId
          ? `<button type="button" class="win-btn" data-delete-chat-msg="${esc(chatMsgId)}" data-report-id="${esc(r.id)}">${esc(r.attachmentId ? chatModerationWords.deletePicture : chatModerationWords.deleteMessage)}</button>`
          : ''
        return `<div class="bbs-report-item">
          <div><strong>${esc(r.targetTitle)}</strong> · <code>${esc(r.targetPath)}</code></div>
          ${thumb}
          <div>${formatPlainText(r.reason)}</div>
          <div class="bbs-author">Reported by ${esc(r.reporterName)} on ${esc(fmtDateTime(r.createdAt))}</div>
          <div class="bbs-report-actions">${delChat}<button type="button" class="win-btn" data-dismiss-report="${esc(r.id)}">Dismiss report</button></div>
        </div>`
      }).join('')
      : '<p>No open reports. The island is peaceful.</p>'
  } catch (err) {
    reportsList.innerHTML = `<p class="bbs-err">${esc(err instanceof Error ? err.message : 'Could not load reports.')}</p>`
  }
})

reportsList.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement
  const delBtn = target.closest<HTMLButtonElement>('[data-delete-chat-msg]')
  if (delBtn && auth?.isAdmin && auth.user) {
    const msgId = delBtn.dataset.deleteChatMsg!
    const reportId = delBtn.dataset.reportId
    delBtn.disabled = true
    try {
      const token = await auth.user.getIdToken()
      const res = await fetch(`${CHAT_IMAGE_API}?messageId=${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error(chatModerationWords.deleteFailed)
      if (reportId) await dismissReport(reportId)
      delBtn.closest('.bbs-report-item')?.remove()
      setStatus(chatModerationWords.deleted)
    } catch (err) {
      delBtn.disabled = false
      setStatus(err instanceof Error ? err.message : chatModerationWords.deleteFailed)
    }
    return
  }
  const id = target.closest<HTMLElement>('[data-dismiss-report]')?.dataset.dismissReport
  if (!id || !auth?.isAdmin) return
  await dismissReport(id)
  target.closest('.bbs-report-item')?.remove()
})

document.querySelector('.bbs-boards')!.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-board]')?.dataset.board as BoardId | undefined
  if (!b) return
  activeBoard = b
  currentThreadId = null
  page = 1
  location.hash = b === 'all' ? '#/' : `#/board/${b}`
  render()
})

viewEl.addEventListener('submit', async (e) => {
  const f = e.target as HTMLFormElement
  if (f.id === 'search-form') {
    e.preventDefault()
    searchQuery = ($<HTMLInputElement>('#search-input').value || '').trim()
    page = 1
    render()
    return
  }
  if (f.id === 'reply-form') {
    e.preventDefault()
    if (!auth?.user || !auth?.profile || !currentThreadId) return
    const t = threads.find((x) => x.id === currentThreadId)
    if (!t) return
    const wait = COMMENT_COOLDOWN_MS - (Date.now() - lastCommentAt)
    if (!auth.isAdmin && wait > 0) {
      setStatus(`Wait ${Math.ceil(wait / 1000)}s before replying again.`)
      return
    }
    const ta = $<HTMLTextAreaElement>('#reply-text')
    const txt = ta.value.trim()
    if (!txt) return
    try {
      await addComment(t, auth.user, auth.profile, txt, replyParentId)
      lastCommentAt = Date.now()
      replyParentId = null
      if (t.source === 'communityPosts') t.commentCount += 1
      await openThreadData(t.id)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Reply failed.')
    }
  }
})

viewEl.addEventListener('change', (e) => {
  if ((e.target as HTMLElement).id === 'sort-select') {
    sortMode = (e.target as HTMLSelectElement).value as SortMode
    page = 1
    render()
  }
})

viewEl.addEventListener('error', (e) => {
  const img = e.target as HTMLImageElement
  if (img.tagName === 'IMG') img.remove()
}, true)

viewEl.addEventListener('click', async (e) => {
  const el = e.target as HTMLElement
  const openBtn = el.closest<HTMLElement>('[data-open-thread]')
  if (openBtn) {
    const id = openBtn.dataset.openThread!
    location.hash = `#/t/${encodeURIComponent(id)}`
    await openThreadData(id)
    return
  }
  if (el.id === 'clear-search') { searchQuery = ''; page = 1; render(); return }
  const pageDelta = el.closest<HTMLElement>('[data-page]')?.dataset.page
  if (pageDelta) { page += Number(pageDelta); render(); return }
  if (el.id === 'back-list') {
    currentThreadId = null
    location.hash = activeBoard === 'all' ? '#/' : `#/board/${activeBoard}`
    render()
    return
  }
  const t = currentThreadId ? threads.find((x) => x.id === currentThreadId) : undefined
  if (!t) return
  if (el.id === 'edit-thread') { openComposer(t); return }
  if (el.id === 'pin-thread' && auth?.isAdmin) {
    await togglePinThread(t)
    t.pinned = !t.pinned
    render()
    return
  }
  if (el.id === 'delete-thread') {
    if (!confirm('Delete this thread permanently?')) return
    await deleteThread(t)
    currentThreadId = null
    location.hash = '#/'
    await refreshThreads()
    return
  }
  const voteAttr = el.closest<HTMLElement>('[data-vote]')?.dataset.vote
  if (voteAttr && auth?.user && t.source === 'communityPosts') {
    const res = await toggleVote(t.id, auth.user.uid, currentVote, Number(voteAttr) as 1 | -1)
    currentVote = res.vote
    t.voteCount += res.delta
    render()
    return
  }
  const replyBtn = el.closest<HTMLElement>('[data-reply-to]')
  if (replyBtn) {
    replyParentId = replyBtn.dataset.replyTo!
    render()
    const ta = document.querySelector<HTMLTextAreaElement>('#reply-text')
    const hd = document.querySelector('#reply-heading')
    if (hd) hd.textContent = `Replying to ${replyBtn.dataset.replyAuthor}`
    ta?.focus()
    return
  }
  if (el.id === 'cancel-reply') { replyParentId = null; render(); return }
  const delCid = el.closest<HTMLElement>('[data-del-comment]')?.dataset.delComment
  if (delCid) {
    await deleteComment(t, delCid)
    if (t.source === 'communityPosts' && t.commentCount > 0) t.commentCount -= 1
    await openThreadData(t.id)
    return
  }
  const repBtn = el.closest<HTMLElement>('[data-report]')
  if (repBtn && auth?.user && auth?.profile) {
    const reason = prompt(`Why are you reporting "${repBtn.dataset.reportTitle}"? (max 500 chars)`)
    if (!reason || !reason.trim()) return
    await submitReport(auth.user, auth.profile, repBtn.dataset.report!, repBtn.dataset.reportTitle || 'Item', reason)
    setStatus('Report submitted for Matthew to review. Thank you.')
  }
})

addEventListener('hashchange', () => {
  if (gateState !== 'open') return
  parseHash()
  if (currentThreadId) void openThreadData(currentThreadId)
  else render()
})

// ------------------------------------------------------------------ the gate (task 52): the sysop only, for now
type GateState = 'checking' | 'wip' | 'open'
let gateState: GateState = 'checking'
const gateChecking = $('#gate-checking'), gateSignIn = $('#gate-signin')
function setGate(next: GateState) {
  gateChecking.hidden = next !== 'checking'
  gateSignIn.hidden = next !== 'wip' || Boolean(auth?.user)
  if (next === gateState && document.body.dataset.gate === next) return
  const was = gateState
  gateState = next
  document.body.dataset.gate = next
  if (next === 'open' && was !== 'open') {
    // boot the board exactly as before
    parseHash()
    void refreshThreads()
  } else if (next !== 'open' && was === 'open') {
    // signed out: forget what was loaded and close the board again
    threads = []
    currentThreadId = null
    currentComments = []
    viewEl.replaceChildren()
    setStatus('')
    if (composerDialog.open) composerDialog.close()
    if (reportsDialog.open) reportsDialog.close()
  }
}
$('#gate-title').textContent = forumGate.gateTitle
$('#gate-text').textContent = forumGate.gateBody
gateChecking.textContent = forumGate.checking
gateSignIn.textContent = forumGate.gateSignIn
$('#gate-back').textContent = forumGate.back
setGate('checking')
// never sit on "checking" for long: after 2.5 s without an answer the card explains, and opens if auth says admin later
window.setTimeout(() => { if (gateState === 'checking') setGate('wip') }, 2500)

initChrome()
mountAuthWidget($('#forum-auth'), {
  promptText: 'Sign in with Google to start threads, reply, vote or report:',
  onChange: (next) => {
    const wasAdmin = auth?.isAdmin
    auth = next
    syncToolbar()
    if (!isFirebaseConfigured() && !devAdmin) { setGate('wip'); return }
    if (next.loading && !devAdmin) return
    if (next.isAdmin || devAdmin) {
      if (gateState !== 'open') { setGate('open'); return }
      if (wasAdmin !== next.isAdmin) void refreshThreads()
    } else setGate('wip')
  },
})

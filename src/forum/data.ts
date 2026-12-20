import {
  addDoc, deleteDoc, doc, getDoc, getDocs, increment, limit, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import type { UserProfile } from '../shared/auth'
import { getCollections } from '../shared/collections'
import { getFirebaseDb } from '../shared/firebase'
import { extractTipTapText } from './format'

export type BoardId = 'all' | 'blog' | 'general' | 'projects' | 'photography'
export type SortMode = 'recent' | 'upvoted' | 'replies'

export interface ForumThread {
  id: string
  source: 'communityPosts' | 'posts'
  board: Exclude<BoardId, 'all'>
  title: string
  body: string
  authorId: string
  authorName: string
  authorAvatarURL: string | null
  pinned: boolean
  voteCount: number
  commentCount: number
  createdAt: number
  updatedAt: number
}

export interface ForumComment {
  id: string
  postId: string
  parentId: string | null
  authorId: string
  authorName: string
  authorAvatarURL: string | null
  content: string
  createdAt: number
}

export interface CommentNode {
  comment: ForumComment
  children: CommentNode[]
  depth: number
}

export interface ForumReport {
  id: string
  targetPath: string
  targetTitle: string
  reason: string
  reporterId: string
  reporterName: string
  createdAt: number
  attachmentId?: string
}

function toMillis(v: unknown): number {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis()
  }
  return Date.now()
}

export function buildCommentTree(comments: ForumComment[]): CommentNode[] {
  const map = new Map<string, CommentNode>()
  for (const c of comments) map.set(c.id, { comment: c, children: [], depth: 0 })
  const roots: CommentNode[] = []
  for (const c of comments) {
    const node = map.get(c.id)!
    if (c.parentId && map.has(c.parentId)) {
      const parent = map.get(c.parentId)!
      node.depth = parent.depth + 1
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  }
  return roots
}

export async function loadThreads(isAdmin: boolean): Promise<ForumThread[]> {
  const cols = getCollections(getFirebaseDb())
  const commQ = query(cols.communityPosts, orderBy('createdAt', 'desc'), limit(150))
  const postsQ = isAdmin
    ? query(cols.posts, orderBy('createdAt', 'desc'), limit(50))
    : query(cols.posts, where('status', '==', 'published'), limit(50))

  const [commSnap, blogSnap] = await Promise.all([
    getDocs(commQ),
    getDocs(postsQ).catch(() => null),
  ])

  const out: ForumThread[] = commSnap.docs.map((d) => {
    const x = d.data()
    const rawBoard = x.board as string | undefined
    const board: ForumThread['board'] = rawBoard === 'blog' || rawBoard === 'projects' || rawBoard === 'photography' ? rawBoard : 'general'
    return {
      id: d.id,
      source: 'communityPosts',
      board,
      title: String(x.title ?? 'Untitled'),
      body: String(x.body ?? ''),
      authorId: String(x.authorId ?? ''),
      authorName: String(x.authorName ?? 'Visitor'),
      authorAvatarURL: (x.authorAvatarURL as string | null) ?? null,
      pinned: Boolean(x.pinned),
      voteCount: Number(x.voteCount ?? 0),
      commentCount: Number(x.commentCount ?? 0),
      createdAt: toMillis(x.createdAt),
      updatedAt: toMillis(x.updatedAt ?? x.createdAt),
    }
  })

  if (blogSnap) {
    for (const d of blogSnap.docs) {
      const x = d.data()
      if (x.status !== 'published' && !isAdmin) continue
      out.push({
        id: d.id,
        source: 'posts',
        board: 'blog',
        title: String(x.title ?? 'Blog Post'),
        body: extractTipTapText(x.content) || String(x.body ?? ''),
        authorId: String(x.authorId ?? ''),
        authorName: 'Matthew',
        authorAvatarURL: null,
        pinned: true,
        voteCount: 0,
        commentCount: 0,
        createdAt: toMillis(x.publishDate ?? x.createdAt),
        updatedAt: toMillis(x.updatedAt ?? x.createdAt),
      })
    }
  }
  return out
}

export async function createThread(
  user: User,
  profile: UserProfile,
  input: { board: ForumThread['board']; title: string; body: string },
): Promise<string> {
  const db = getFirebaseDb()
  const cols = getCollections(db)
  const postRef = doc(cols.communityPosts)
  const userRef = doc(cols.users, user.uid)
  const now = Date.now()
  const batch = writeBatch(db)
  batch.set(postRef, {
    title: input.title.trim().slice(0, 300),
    body: input.body.trim().slice(0, 10000),
    board: input.board,
    pinned: false,
    imageURL: null,
    authorId: user.uid,
    authorName: profile.displayName,
    authorAvatarURL: profile.avatarURL ?? null,
    voteCount: 0,
    commentCount: 0,
    createdAt: now,
    updatedAt: now,
  })
  batch.set(userRef, {
    uid: user.uid,
    displayName: profile.displayName,
    avatarURL: profile.avatarURL ?? null,
    lastPostAt: serverTimestamp(),
  }, { merge: true })
  await batch.commit()
  return postRef.id
}

export async function updateThread(thread: ForumThread, title: string, body: string) {
  const cols = getCollections(getFirebaseDb())
  const target = thread.source === 'posts' ? cols.posts : cols.communityPosts
  await updateDoc(doc(target, thread.id), {
    title: title.trim().slice(0, 300),
    body: body.trim().slice(0, 10000),
    updatedAt: Date.now(),
  })
}

export async function togglePinThread(thread: ForumThread) {
  if (thread.source !== 'communityPosts') return
  await updateDoc(doc(getCollections(getFirebaseDb()).communityPosts, thread.id), {
    pinned: !thread.pinned,
  })
}

export async function deleteThread(thread: ForumThread) {
  const cols = getCollections(getFirebaseDb())
  const target = thread.source === 'posts' ? cols.posts : cols.communityPosts
  await deleteDoc(doc(target, thread.id))
}

export async function loadComments(thread: ForumThread): Promise<ForumComment[]> {
  const cols = getCollections(getFirebaseDb())
  const sub = thread.source === 'posts' ? cols.postComments(thread.id) : cols.communityPostComments(thread.id)
  const snap = await getDocs(query(sub, orderBy('createdAt', 'asc'), limit(300)))
  return snap.docs.map((d) => {
    const x = d.data()
    return {
      id: d.id,
      postId: thread.id,
      parentId: (x.parentId as string | null) ?? null,
      authorId: String(x.authorId ?? ''),
      authorName: String(x.authorName ?? x.displayName ?? 'Visitor'),
      authorAvatarURL: (x.authorAvatarURL as string | null) ?? (x.avatarURL as string | null) ?? null,
      content: String(x.content ?? ''),
      createdAt: toMillis(x.createdAt),
    }
  })
}

export async function addComment(
  thread: ForumThread,
  user: User,
  profile: UserProfile,
  content: string,
  parentId: string | null,
) {
  const cols = getCollections(getFirebaseDb())
  const text = content.trim().slice(0, 2000)
  if (!text) return
  if (thread.source === 'posts') {
    await addDoc(cols.postComments(thread.id), {
      postId: thread.id,
      authorId: user.uid,
      displayName: profile.displayName,
      avatarURL: profile.avatarURL ?? null,
      content: text,
      createdAt: serverTimestamp(),
    })
    return
  }
  await addDoc(cols.communityPostComments(thread.id), {
    postId: thread.id,
    parentId,
    authorId: user.uid,
    authorName: profile.displayName,
    authorAvatarURL: profile.avatarURL ?? null,
    content: text,
    createdAt: serverTimestamp(),
  })
  await updateDoc(doc(cols.communityPosts, thread.id), { commentCount: increment(1) }).catch(() => {})
}

export async function deleteComment(thread: ForumThread, commentId: string) {
  const cols = getCollections(getFirebaseDb())
  const sub = thread.source === 'posts' ? cols.postComments(thread.id) : cols.communityPostComments(thread.id)
  await deleteDoc(doc(sub, commentId))
  if (thread.source === 'communityPosts') {
    await updateDoc(doc(cols.communityPosts, thread.id), { commentCount: increment(-1) }).catch(() => {})
  }
}

export async function getUserVote(postId: string, uid: string): Promise<1 | -1 | null> {
  const snap = await getDoc(doc(getCollections(getFirebaseDb()).communityPostVotes(postId), uid))
  if (!snap.exists()) return null
  const v = snap.data().value
  return v === 1 || v === -1 ? v : null
}

export async function toggleVote(postId: string, uid: string, prev: 1 | -1 | null, next: 1 | -1): Promise<{ vote: 1 | -1 | null; delta: number }> {
  const cols = getCollections(getFirebaseDb())
  const voteRef = doc(cols.communityPostVotes(postId), uid)
  const postRef = doc(cols.communityPosts, postId)
  if (prev === next) {
    await deleteDoc(voteRef)
    await updateDoc(postRef, { voteCount: increment(-next) }).catch(() => {})
    return { vote: null, delta: -next }
  }
  const delta = prev === null ? next : next - prev
  await setDoc(voteRef, { value: next, createdAt: Date.now() })
  await updateDoc(postRef, { voteCount: increment(delta) }).catch(() => {})
  return { vote: next, delta }
}

export async function submitReport(user: User, profile: UserProfile, targetPath: string, targetTitle: string, reason: string) {
  await addDoc(getCollections(getFirebaseDb()).reports, {
    targetPath: targetPath.slice(0, 300),
    targetTitle: targetTitle.slice(0, 140),
    reason: reason.trim().slice(0, 500),
    reporterId: user.uid,
    reporterName: profile.displayName,
    createdAt: Date.now(),
  })
}

export async function loadReports(): Promise<ForumReport[]> {
  const snap = await getDocs(query(getCollections(getFirebaseDb()).reports, orderBy('createdAt', 'desc'), limit(50)))
  return snap.docs.map((d) => {
    const x = d.data()
    return {
      id: d.id,
      targetPath: String(x.targetPath ?? ''),
      targetTitle: String(x.targetTitle ?? ''),
      reason: String(x.reason ?? ''),
      reporterId: String(x.reporterId ?? ''),
      reporterName: String(x.reporterName ?? 'Visitor'),
      createdAt: toMillis(x.createdAt),
      ...(typeof x.attachmentId === 'string' && x.attachmentId ? { attachmentId: x.attachmentId } : {}),
    }
  })
}

export async function dismissReport(id: string) {
  await deleteDoc(doc(getCollections(getFirebaseDb()).reports, id))
}

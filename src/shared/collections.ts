import {
  collection, doc, type CollectionReference, type DocumentData, type Firestore,
} from 'firebase/firestore'

/**
 * Firestore paths compatible with the legacy site (`sites/{namespace}/{collection}` on `msweb-29031`).
 */
export function firestoreNamespace(): string {
  const ns = import.meta.env.VITE_FIRESTORE_NAMESPACE?.trim()
  return ns === '' ? '' : ns ?? 'main'
}

export interface IslandCollections {
  namespace: string
  config: CollectionReference<DocumentData>
  users: CollectionReference<DocumentData>
  posts: CollectionReference<DocumentData>
  photography: CollectionReference<DocumentData>
  communityPosts: CollectionReference<DocumentData>
  chatMessages: CollectionReference<DocumentData>
  reports: CollectionReference<DocumentData>
  postComments: (postId: string) => CollectionReference<DocumentData>
  communityPostComments: (postId: string) => CollectionReference<DocumentData>
  communityPostVotes: (postId: string) => CollectionReference<DocumentData>
}

export function getCollections(db: Firestore): IslandCollections {
  const namespace = firestoreNamespace()
  const col = (name: string) => namespace ? collection(db, 'sites', namespace, name) : collection(db, name)
  const posts = col('posts')
  const communityPosts = col('communityPosts')

  return {
    namespace,
    config: col('config'),
    users: col('users'),
    posts,
    photography: col('photography'),
    communityPosts,
    chatMessages: col('chatMessages'),
    reports: col('reports'),
    postComments: (postId: string) => collection(doc(posts, postId), 'comments'),
    communityPostComments: (postId: string) => collection(doc(communityPosts, postId), 'comments'),
    communityPostVotes: (postId: string) => collection(doc(communityPosts, postId), 'votes'),
  }
}

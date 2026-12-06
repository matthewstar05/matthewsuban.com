/** The diary's entries, compiled from content/diary/*.md at build time (src/diary/compile.ts). Newest first. */
declare module 'virtual:diary' {
  const entries: { slug: string; title: string; date: string; html: string; draft: boolean }[]
  export default entries
}
declare module 'virtual:diary-index' {
  const entries: { slug: string; title: string; date: string; draft: boolean }[]
  export default entries
}

/**
 * Thin wrapper around the island's polaroid `Viewer` (task 15) for viewing
 * fireside chat pictures full size (task 114). Lazily loaded on first click.
 */
import type { Photo } from '../content'
import { Viewer } from '../ui/viewer'
import { fireside as words } from './content'

export interface ChatViewerItem {
  id: string
  src: string
  w: number
  h: number
  authorName: string
  text: string
}

export interface ChatViewerController {
  open: (items: ChatViewerItem[], index: number, from?: DOMRect | null) => void
  syncReport: () => void
  destroy: () => void
}

const FLAG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V5m0 1h10l-1.8 4L15 14H5"/></svg>'

export function createChatViewer(opts: {
  reducedMotion: () => boolean
  canReport: (messageId: string) => boolean
  onReport: (messageId: string) => void
}): ChatViewerController {
  let currentItems: ChatViewerItem[] = []
  let currentIndex = -1
  let reportBtn: HTMLButtonElement | null = null
  let reportSep: HTMLElement | null = null

  const toPhotos = (items: ChatViewerItem[]): Photo[] =>
    items.map((item) => ({
      src: item.src,
      w: item.w,
      h: item.h,
      alt: item.text ? `${item.authorName}: ${item.text}` : words.sharedPic(item.authorName),
      caption: item.authorName,
      note: item.text || undefined,
    }))

  const syncReportVisibility = () => {
    if (!reportBtn || !reportSep) return
    const item = currentItems[currentIndex]
    const show = !!item && opts.canReport(item.id)
    reportBtn.hidden = !show
    reportBtn.disabled = !show
    reportSep.hidden = !show
  }

  const viewer = new Viewer([], {
    go(i) {
      if (!currentItems[i]) return
      currentIndex = i
      viewer.show(i)
      syncReportVisibility()
    },
    close() {
      viewer.hide()
    },
  }, {
    reducedMotion: opts.reducedMotion,
    closeOnEscape: true,
  })

  viewer.el.classList.add('fs-chat-viewer')

  const tools = viewer.el.querySelector('.viewer-tools')
  if (tools) {
    reportSep = document.createElement('span')
    reportSep.className = 'viewer-sep fs-viewer-report-sep'
    reportSep.setAttribute('aria-hidden', 'true')
    reportBtn = document.createElement('button')
    reportBtn.type = 'button'
    reportBtn.className = 'viewer-btn fs-viewer-report'
    reportBtn.setAttribute('aria-label', words.reportPictureTitle)
    reportBtn.title = words.reportPictureTitle
    reportBtn.innerHTML = FLAG_SVG
    reportBtn.addEventListener('click', (e) => {
      e.stopPropagation()
      const item = currentItems[currentIndex]
      if (!item) return
      viewer.hide()
      opts.onReport(item.id)
    })
    tools.append(reportSep, reportBtn)
    syncReportVisibility()
  }

  return {
    open(items, index, from) {
      if (!items.length) return
      currentItems = items
      currentIndex = Math.max(0, Math.min(items.length - 1, index))
      viewer.setPhotos(toPhotos(items))
      viewer.show(currentIndex, from)
      syncReportVisibility()
    },
    syncReport: syncReportVisibility,
    destroy() {
      viewer.destroy()
    },
  }
}

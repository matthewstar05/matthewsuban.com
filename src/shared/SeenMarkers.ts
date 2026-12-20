import { Vector3, type Camera } from 'three'
import type { System } from '../core/Experience'
import { seen } from './seen'
import './seenMarkers.css'

interface MarkerOptions {
  camera: Camera
  enabled: () => boolean
  low: boolean
  distance?: [near: number, far: number]
  description?: string
  reducedMotion?: () => boolean
  panelBounds?: () => DOMRect | undefined
}

interface Marker {
  id: string
  position: (out: Vector3) => Vector3 | null
  control?: HTMLElement | (() => HTMLElement | null | undefined)
}

interface Entry extends Marker {
  badge: HTMLElement
  described?: HTMLElement
}

/** Project decorative badges onto the canvas without adding geometry or draw calls. */
export class SeenMarkers implements System {
  private readonly layer = document.createElement('div')
  private readonly entries: Entry[] = []
  private readonly point = new Vector3()
  private readonly cameraPosition = new Vector3()
  private readonly description = document.createElement('span')

  constructor(private readonly options: MarkerOptions) {
    this.layer.className = 'seen-markers'
    this.layer.classList.toggle('low', options.low)
    this.layer.setAttribute('aria-hidden', 'true')
    this.layer.hidden = true
    this.description.id = 'seen-marker-description'
    this.description.hidden = true
    this.description.textContent = options.description ?? ''
    document.body.append(this.layer, this.description)
  }

  add(marker: Marker) {
    const badge = document.createElement('span')
    badge.className = 'seen-marker'
    badge.dataset.seenId = marker.id
    badge.hidden = true
    this.layer.append(badge)
    this.entries.push({ ...marker, badge })
  }

  private describe(entry: Entry, control: HTMLElement | null | undefined) {
    if (entry.described === control || (!entry.described && !control)) return
    const id = this.description.id
    if (entry.described) {
      const current = entry.described.getAttribute('aria-describedby')?.split(/\s+/).filter((value) => value && value !== id) ?? []
      if (current.length) entry.described.setAttribute('aria-describedby', current.join(' '))
      else entry.described.removeAttribute('aria-describedby')
    }
    if (control) {
      const current = control.getAttribute('aria-describedby')
      control.setAttribute('aria-describedby', current ? `${current} ${id}` : id)
    }
    entry.described = control ?? undefined
  }

  update(_t: number, _dt: number) {
    const enabled = this.options.enabled()
    if (!enabled && this.layer.hidden) return
    this.layer.hidden = !enabled
    this.layer.classList.toggle('still', this.options.reducedMotion?.() ?? false)
    const { camera, low, distance } = this.options
    const near = distance?.[0] ?? 40
    const far = distance?.[1] ?? 85
    const width = innerWidth, height = innerHeight
    const panel = enabled ? this.options.panelBounds?.() : undefined
    if (enabled) {
      camera.updateMatrixWorld()
      this.cameraPosition.setFromMatrixPosition(camera.matrixWorld)
    }
    for (const entry of this.entries) {
      const position = enabled && !seen(entry.id) ? entry.position(this.point) : null
      const control = position && this.options.description
        ? entry.described?.isConnected ? entry.described
          : typeof entry.control === 'function' ? entry.control() : entry.control
        : null
      this.describe(entry, control)
      if (!position) {
        entry.badge.hidden = true
        continue
      }
      const range = position.distanceTo(this.cameraPosition)
      const opacity = Math.min(1, (far - range) / (far - near))
      position.project(camera)
      const x = (position.x + 1) * width * 0.5
      const y = (1 - position.y) * height * 0.5
      const covered = panel && x > panel.left - 7 && x < panel.right + 7 && y > panel.top - 8 && y < panel.bottom + 17
      entry.badge.hidden = !!covered || position.z < -1 || position.z > 1 || opacity <= 0
        || x < 10 || x > width - 10 || y < 10 || y > height - 10
      if (entry.badge.hidden) continue
      // Snap and use fewer opacity steps on low to reduce style churn during orbit.
      entry.badge.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
      entry.badge.style.opacity = String(Math.round(opacity * (low ? 6 : 20)) / (low ? 6 : 20))
    }
  }
}

import type { Experience } from '../core/Experience'

/**
 * `?stats`: a small readout for checking the island on a real device, updated twice a second.
 * Not loaded at all without the parameter.
 */
export function mountStats(exp: Experience) {
  const el = document.createElement('pre')
  el.className = 'stats'
  el.setAttribute('aria-hidden', 'true')
  document.body.append(el)

  const gl = exp.renderer.getContext()
  const dbg = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  const ram = (navigator as any).deviceMemory ? ` · ${(navigator as any).deviceMemory} GB RAM` : ''

  // count every pass of a frame, not only the last one
  const info = exp.renderer.info
  info.autoReset = false
  const render = exp.composer.render.bind(exp.composer)
  let calls = 0, tris = 0
  exp.composer.render = (dt?: number) => {
    info.reset()
    render(dt)
    calls = info.render.calls
    tris = info.render.triangles
  }

  let frames = 0, worst = 0, last = performance.now(), start = last
  exp.add({
    update() {
      const now = performance.now()
      worst = Math.max(worst, now - last)
      last = now
      frames++
      if (now - start < 500) return
      const fps = (frames * 1000) / (now - start)
      const pr = exp.renderer.getPixelRatio()
      const heap = (performance as any).memory ? ` · heap ${Math.round((performance as any).memory.usedJSHeapSize / 1048576)} MB` : ''
      el.textContent = [
        `${fps.toFixed(0)} fps · slowest frame ${worst.toFixed(0)} ms`,
        `${exp.q.tier} tier · pixel ratio ${pr.toFixed(2)} · ${Math.round(innerWidth * pr)}×${Math.round(innerHeight * pr)}`,
        `${calls} draw calls · ${Math.round(tris / 1000)}k triangles · ${info.memory.textures} textures${heap}`,
        `${gpu}${ram}`,
      ].join('\n')
      frames = 0
      worst = 0
      start = now
    },
  })
}

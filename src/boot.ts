/**
 * Lightweight entry point for `index.html`.
 *
 * Routes `#/simple`, `?site=prodev`, `?site=portfolio`, and no-WebGL browsers straight to the fast,
 * zero-WebGL professional site without downloading Three.js, GSAP, postprocessing, or island assets.
 */

import './shared/staleBuild'
import princessSofiaUrl from './assets/fonts/princess-sofia-400-basic.woff2?url'
import { getSubdomainConfig, type SiteVariant, type SubdomainConfig } from './shared/subdomains'

export type { SiteVariant }

function resolveInitialRoute(): { variant: SiteVariant | null; subdomain: SubdomainConfig | null } {
  const subdomain =
    getSubdomainConfig(location.hostname) ??
    getSubdomainConfig(document.documentElement.dataset.siteHost)
  if (subdomain) return { variant: subdomain.variant, subdomain }
  const raw = new URLSearchParams(location.search).get('site')?.trim().toLowerCase()
  if (raw === 'prodev' || raw === 'portfolio' || raw === 'simple') return { variant: raw, subdomain: null }
  return { variant: null, subdomain: null }
}

function isSimpleHash(): boolean {
  const first = location.hash.split('?')[0].replace(/^#\/?/, '').split('/').filter(Boolean)[0]
  return first === 'simple'
}

function probeWebGL2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

let islandFontsLoaded = false
export function ensureIslandFonts() {
  if (islandFontsLoaded) return
  islandFontsLoaded = true
  const add = (attrs: Record<string, string>) => {
    const link = document.createElement('link')
    for (const [k, v] of Object.entries(attrs)) link.setAttribute(k, v)
    document.head.append(link)
  }
  add({ rel: 'preload', href: princessSofiaUrl, as: 'font', type: 'font/woff2', crossorigin: '' })
  add({ rel: 'preconnect', href: 'https://fonts.googleapis.com' })
  add({ rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' })
  add({
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600&family=Nunito:ital,wght@0,400;0,600;0,700;1,400&display=swap',
  })
}

async function start() {
  const { variant: resolvedVariant, subdomain } = resolveInitialRoute()
  const simpleHash = isSimpleHash()
  const wantsSimple = resolvedVariant !== null || simpleHash
  const webgl2 = wantsSimple ? null : probeWebGL2()

  if (wantsSimple || !webgl2) {
    const variant: SiteVariant = resolvedVariant ?? 'simple'
    const noWebgl = webgl2 === false
    document.documentElement.dataset.siteMode = variant
    if (noWebgl) document.documentElement.dataset.noWebgl = '1'
    document.documentElement.classList.remove('from-cottage')

    const { mountStandaloneSimple } = await import('./simple/page')
    let islandBooting = false
    const enterIsland = () => {
      if (islandBooting) return
      if (!probeWebGL2()) return
      islandBooting = true
      ctrl.unmount()
      delete document.documentElement.dataset.siteMode
      delete document.documentElement.dataset.noWebgl
      delete document.documentElement.dataset.theme
      document.documentElement.classList.remove('simple-active')
      document.body.classList.remove('simple-active', 'night')
      const loader = document.getElementById('loader')
      loader?.classList.remove('gone', 'returning')
      const simple = document.getElementById('simple')
      simple?.classList.add('hidden')
      ensureIslandFonts()
      ;(globalThis as { __enterIslandNow?: boolean }).__enterIslandNow = true
      if (location.hash.startsWith('#/simple')) location.hash = '#/'
      void import('./main')
    }
    const ctrl = mountStandaloneSimple({ variant, subdomain, noWebgl, onEnterIsland: enterIsland })
    return
  }

  // Only preload/fetch island fonts once we know we're booting the 3D island.
  ensureIslandFonts()
  await import('./main')
}

void start()

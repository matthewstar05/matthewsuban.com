import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const work = await mkdtemp(join(tmpdir(), 'island-map-'))
const vite = await createServer({
  configFile: false, cacheDir: join(work, 'vite'), optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
})
let browser
try {
  const { mapPainting } = await vite.ssrLoadModule('/src/ui/mapArt.ts')
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1600, height: 1600 } })
  await page.setContent(`<!doctype html><style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${mapPainting()}`)
  const png = join(work, 'painting.png')
  await page.screenshot({ path: png, omitBackground: true })
  execFileSync('cwebp', ['-quiet', '-q', '88', '-m', '6', png, '-o', 'src/assets/map/painting.webp'])
} finally {
  await browser?.close()
  await vite.close()
  await rm(work, { force: true, recursive: true })
}

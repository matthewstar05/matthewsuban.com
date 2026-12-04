# 13 · Play Voxism in the browser

**Size:** M · **Bake:** no · **Depends on:** – · **Status:** see the [board](../ROADMAP.md#board)

> **Your words:** "add the voxism.html link as a subpage to the webiste (Play Voxism)! … I want visitors to be able to play the web html version of voxism … For some reason I think this only works on macOS … for now let's just specify that it only works on mac /linux or something"

## Goal
A "Play Voxism ▶" button in the Game dev panel opens a full-screen playable Voxism page. Visitors on unsupported setups see an honest note instead of a broken game.

## Prompt
1. **Source:** the legacy Next.js site (`../legacy stuff/port/legacy-website/`) serves `src/subpages/Voxism.html` through `src/app/voxism/route.ts`, with assets in `public/voxism/` (`Voxism.js` 226 KB, `Voxism.wasm` 1.4 MB, `Voxism.data` 12.6 MB). It's an Emscripten build with pthreads, which need `SharedArrayBuffer`. That's why it sends `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`. The HTML already has a Windows canvas-size workaround and a context-lost handler.
2. **Copy** the four files into `public/play/voxism/` as a static page (outside Vite, untouched). Fix `locateFile` paths if they assume `/voxism/`. Version the folder (`/play/voxism/v1/` with a redirect from `/play/voxism`) so its big files can be cached for a long time safely.
3. **`vercel.json` headers** for `/play/voxism/(.*)`: COOP/COEP, `application/wasm`, long cache for the versioned folder, and `X-Robots-Tag: noindex` if you want it unlisted.
4. **Page chrome:**
   - A small "← back to the island" link to `/#/creative/games`.
   - A loading bar for the 14 MB download.
   - Controls help (keyboard and mouse).
   - A platform notice: phones and tablets get "desktop only". Windows gets "works best on macOS or Linux; Windows support is experimental" with a "try anyway" button.
   - Detect `crossOriginIsolated`. If it's false, explain instead of hanging.
5. **Entry point:** a primary "Play Voxism ▶" chip on the Voxism entry in `creative.games.list` (`src/content.ts`), shown in the panel and on the simple page.
6. **Windows (try, don't promise):** run `rex hosts` to see if you have a Windows machine I can test on. If so, capture the real error. Likely suspects: ANGLE/D3D11 rejecting a GL feature the engine uses, or the thread pool. Record findings in the Log and the parking lot. Don't block shipping on it.

## Out of scope
Rebuilding Voxism from its C++ source. Mobile controls.

## Done when
- [ ] Clicking "Play Voxism" on the 👀 preview loads and plays the game on your Mac in Chrome and Safari. `crossOriginIsolated` is `true`.
- [ ] The island itself is unaffected: COOP/COEP apply only under `/play/voxism/`.
- [ ] Phone and Windows notices show correctly (test by spoofing the user agent).
- [ ] Repo size grows by about 14 MB. Accepted, or split out to Git LFS / Vercel Blob if you'd rather (ask before doing that).

## Log
*(filled in while working)*

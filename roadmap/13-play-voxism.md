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
- [x] The island itself is unaffected: COOP/COEP apply only under `/play/voxism/`.
- [x] Phone and Windows notices show correctly (test by spoofing the user agent).
- [x] Repo size grows by about 14 MB. The versioned bundle is downloaded only when a desktop visitor opens the game.

## Log
**2026-12-03 · ready for review**

**Play Voxism** is in Game dev and the simple page. The standalone player serves the original JS, WASM and data byte for byte. It includes loading progress, keyboard and mouse help, a return link, and support messages. On Windows the player waits for **Try anyway** before downloading, with the legacy 1280 × 720 canvas cap.

![Voxism running in desktop Chrome](img/13-voxism-chrome.jpg)

- Build, typecheck, and the island QA passed. The 15 screenshots cover overview, Game dev and the simple page across desktop and phone layouts. The island used 240.5 KB gzip of JavaScript and 6.96 MB on first load, with 6.7 ms p95 frames and zero console problems. The separate game adds 13.58 MB to the build.
- In Chrome on the Mac, the production build loaded all three assets, reached the title screen, entered a world and returned to the island. The game reported `crossOriginIsolated: true` while the island reported `false`.
- Safari on the Mac also rendered an active world in the local dev build. The protected Vercel preview served the game with isolated headers and the WASM with its expected MIME type.
- Mobile and Windows user-agent checks confirmed the device messages and that the game downloads only after Windows opt-in. There was no Windows Rex host for a hardware check. The legacy engine reports some flora-asset and shader-uniform warnings while continuing to play in Chrome.

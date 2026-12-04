# 12 · Link preview image for shared links

**Size:** XS · **Bake:** no · **Depends on:** 1 · **Status:** see the [board](../ROADMAP.md#board)

> *(Not from your list; found in the repo.)* `index.html` points `og:image` at `/og.jpg`, which doesn't exist, so links shared on iMessage, Discord or LinkedIn show no picture.

## Goal
Sharing the site shows a pretty picture of the island.

## Prompt
1. Use the task 1 harness to capture a 1200 × 630 overview frame, by day, without the HUD. Frame it so the cottage, tree and windmill read at thumbnail size. Save it as `public/og.jpg`, under 300 KB.
2. Add `og:image:width/height/alt`, `twitter:image`, and a `twitter:title`/`description` that match.
3. Note in the Log that `og:url` should become `https://matthewsuban.com` once O1 is done.

## Done when
- [ ] `/og.jpg` is served. The preview looks right in a card validator, or in a Discord or iMessage paste on the preview URL.

## Log
**2026-12-03 · ready for review**

- The daytime overview is a 1200 × 630 JPEG, 86.7 KB, with the island framed among the clouds and the controls hidden. The cottage, tree and windmill remain visible at card size.
- Verified that the local site serves `/og.jpg` as `image/jpeg` and that the Open Graph and Twitter image, title, description and alt text agree.
- The card points to the Vercel alias currently serving the island. Update `og:url`, `og:image` and `twitter:image` to `https://matthewsuban.com` once O1 moves the domain. The external card check remains open until the image is publicly served.

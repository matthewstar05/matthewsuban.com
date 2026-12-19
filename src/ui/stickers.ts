import type { CreativeId } from '../content'

/**
 * Hand-drawn die-cut vinyl stickers for The Creative Grove panel (task 97): one 120×120 storybook drawing per corner,
 * matching the actual charms on the wishing tree and sharing the palette & warm-plum ink of `groveIcons.ts`.
 * Each is cut out of a soft paper backing that follows its silhouette (the `sticker-cut` SVG filter).
 */
const INK = '#3c313b'

const ART: Record<CreativeId, string> = {
  // coral-and-cream retro film camera (Fujifilm-inspired) with a polaroid tucked behind its shoulder
  photography: `
    <g transform="rotate(11 84 36)">
      <rect x="68" y="16" width="32" height="38" rx="3" fill="#fff6e5" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="72" y="20" width="24" height="23" rx="1.5" fill="#7eb4c8" stroke="${INK}" stroke-width="1.6"/>
      <path d="M72 36l7-7 6 6 4-3.5 7 5.5v6H72Z" fill="#e89a78"/>
      <circle cx="88" cy="26" r="2.8" fill="#f6d272"/>
    </g>
    <path d="M37 42l4.8-9.5h20.4l4.8 9.5Z" fill="#f4ead6" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <rect x="26" y="34.5" width="11" height="7.5" rx="2" fill="#4f495a" stroke="${INK}" stroke-width="2.2"/>
    <rect x="68" y="36.5" width="10" height="5.5" rx="2" fill="#d99f35" stroke="${INK}" stroke-width="2"/>
    <rect x="16" y="42" width="78" height="54" rx="12" fill="#e88a6a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M17.5 55.5h75v-3.5a8.5 8.5 0 0 0-8.5-8.5h-58a8.5 8.5 0 0 0-8.5 8.5Z" fill="#f5ebda"/>
    <path d="M16 56h78" stroke="${INK}" stroke-width="2.2"/>
    <path d="M17.5 79h75v6a9.5 9.5 0 0 1-9.5 9.5H27a9.5 9.5 0 0 1-9.5-9.5Z" fill="#cf6c50"/>
    <rect x="73" y="60" width="14" height="8" rx="2.5" fill="#fff6e5" stroke="${INK}" stroke-width="2"/>
    <rect x="24" y="46.5" width="13" height="6" rx="1.8" fill="#526d88" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="54" cy="70" r="21" fill="#fff6e5" stroke="${INK}" stroke-width="2.8"/>
    <circle cx="54" cy="70" r="16" fill="#433e4e"/>
    <circle cx="54" cy="70" r="10.2" fill="#6eb0a8" stroke="#2d2836" stroke-width="1.4"/>
    <circle cx="54" cy="70" r="5" fill="#3a6d6b"/>
    <circle cx="49.5" cy="65.2" r="3.4" fill="#fff" opacity="0.9"/>
    <circle cx="58.5" cy="74.4" r="1.6" fill="#d9f2ee" opacity="0.8"/>`,

  // the island's slate-blue & sakura-pink upright arcade cabinet (with a hex-circuit nod on the CRT)
  games: `
    <rect x="30" y="17" width="60" height="86" rx="8" fill="#728da8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M77 18.5h5a6.5 6.5 0 0 1 6.5 6.5v70a6.5 6.5 0 0 1-6.5 6.5h-5Z" fill="#5a7590"/>
    <path d="M33 18.5v83M87 18.5v83" stroke="#f4a6c0" stroke-width="3.6" stroke-linecap="round"/>
    <rect x="36" y="21" width="48" height="14.5" rx="3.5" fill="#fff4d6" stroke="${INK}" stroke-width="2.3"/>
    <circle cx="45" cy="28.3" r="3" fill="#e88a6a"/><circle cx="55" cy="28.3" r="3" fill="#f5c85c"/>
    <circle cx="65" cy="28.3" r="3" fill="#79b8b0"/><circle cx="75" cy="28.3" r="3" fill="#f4a6c0"/>
    <rect x="36.5" y="40" width="47" height="28" rx="4.5" fill="#353042" stroke="${INK}" stroke-width="2.4"/>
    <path d="M40 44.5l10 0-8 14-2 0Z" fill="#fff" opacity="0.08"/>
    <path d="M60 46l7 4v8l-7 4-7-4v-8Z" fill="none" stroke="#79d2c4" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M60 54v8M60 54l7-4M60 54l-7-4" stroke="#f5c85c" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="60" cy="54" r="2.2" fill="#fff6e5"/>
    <path d="M23 70.5h74l-4 11.5H27Z" fill="#526d88" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M25.5 72h69" stroke="#f4a6c0" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M41 72.5v-8.5" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="41" cy="61.5" r="5.5" fill="#e86e5c" stroke="${INK}" stroke-width="2.2"/>
    <circle cx="39.2" cy="59.8" r="1.7" fill="#fff" opacity="0.75"/>
    <circle cx="62" cy="76.2" r="3.4" fill="#f5c85c" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="72.5" cy="76.2" r="3.4" fill="#79b8b0" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="83" cy="76.2" r="3.4" fill="#f4a6c0" stroke="${INK}" stroke-width="1.8"/>
    <rect x="49" y="86.5" width="22" height="12.5" rx="2.5" fill="#c9953e" stroke="${INK}" stroke-width="2.1"/>
    <rect x="53.5" y="89.5" width="4" height="6.2" rx="1" fill="#f7da7c" stroke="${INK}" stroke-width="1.2"/>
    <rect x="62.5" y="89.5" width="4" height="6.2" rx="1" fill="#f7da7c" stroke="${INK}" stroke-width="1.2"/>`,

  // the wishing tree's glowing cream-and-walnut film lantern with reel & coral tassel
  video: `
    <circle cx="60" cy="17.5" r="4.5" fill="none" stroke="${INK}" stroke-width="2.6"/>
    <path d="M60 22v3" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M60 87v14" stroke="#cf6c50" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M56.5 96l3.5 9 3.5-9" fill="#e88a6a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="60" cy="90.5" r="4.8" fill="#e88a6a" stroke="${INK}" stroke-width="2.2"/>
    <rect x="28" y="25" width="64" height="11" rx="4.5" fill="#8c5d3f" stroke="${INK}" stroke-width="2.8"/>
    <path d="M32 28h56" stroke="#b98761" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
    <rect x="30" y="77" width="60" height="10.5" rx="4.5" fill="#8c5d3f" stroke="${INK}" stroke-width="2.8"/>
    <rect x="33" y="35.5" width="54" height="42" rx="4" fill="#fbe299" stroke="${INK}" stroke-width="2.8"/>
    <rect x="35" y="37" width="50" height="15" rx="2" fill="#fff7da" opacity="0.65"/>
    <path d="M43 37v39M77 37v39" stroke="#e4b756" stroke-width="1.6" opacity="0.65"/>
    <circle cx="60" cy="56.5" r="20.5" fill="#433e4e" stroke="${INK}" stroke-width="2.8"/>
    <circle cx="60" cy="56.5" r="16.5" fill="none" stroke="#f5c85c" stroke-width="2" stroke-dasharray="3.2 7.2" opacity="0.8"/>
    <circle cx="60" cy="56.5" r="12" fill="#fff6e5" stroke="${INK}" stroke-width="2"/>
    <path d="M56.5 49.5l12 7-12 7Z" fill="#e88a6a" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,

  // the rosewood open music box with ♫ lid, golden comb, floating note & quill
  studio: `
    <g transform="rotate(-14 23 56)">
      <path d="M23 22c-6 10-8 22-4 36l6 2c5-12 5-25-2-38Z" fill="#f7eedd" stroke="${INK}" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M23 26l-2 46" stroke="#7c4d32" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M18 39h6.5M18 47h7" stroke="#c9b498" stroke-width="1.4" stroke-linecap="round"/>
    </g>
    <path d="M31 24h58l5 32H26Z" fill="#8c5d3f" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M35 28h50l3.6 24H31.4Z" fill="#fff5de" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M52 46V35l17-3.4V42.5" fill="none" stroke="#9e6746" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M52 38.6l17-3.4" fill="none" stroke="#9e6746" stroke-width="2.2" stroke-linecap="round"/>
    <ellipse cx="49" cy="46.2" rx="4.2" ry="3.2" transform="rotate(-18 49 46.2)" fill="#d99d36" stroke="${INK}" stroke-width="1.4"/>
    <ellipse cx="66" cy="42.8" rx="4.2" ry="3.2" transform="rotate(-18 66 42.8)" fill="#e88a6a" stroke="${INK}" stroke-width="1.4"/>
    <rect x="24" y="55" width="72" height="36" rx="6.5" fill="#9e6746" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M26 78h68v5.5a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6Z" fill="#7a4c31"/>
    <path d="M25.5 76.5h69" stroke="#f5c85c" stroke-width="2.6"/>
    <rect x="31" y="58.5" width="58" height="12.5" rx="3" fill="#46332a" stroke="${INK}" stroke-width="2"/>
    <rect x="34" y="61" width="32" height="7" rx="2.5" fill="#f5c85c" stroke="${INK}" stroke-width="1.4"/>
    <path d="M40 62.5h1.5M47 65.5h1.5M54 62.5h1.5M60 65.5h1.5" stroke="#633f28" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="69" y="61.5" width="16.5" height="6.5" rx="1.2" fill="#d9e4e8" stroke="${INK}" stroke-width="1.3"/>
    <path d="M72.5 61.5v6.5M76 61.5v6.5M79.5 61.5v6.5M83 61.5v6.5" stroke="#6b7e88" stroke-width="1.2"/>
    <path d="M96 72h8" stroke="#d99d36" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="104.5" cy="72" r="4" fill="#f5c85c" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="36" cy="93.5" rx="5.2" ry="3.6" fill="#d99d36" stroke="${INK}" stroke-width="2.1"/>
    <ellipse cx="84" cy="93.5" rx="5.2" ry="3.6" fill="#d99d36" stroke="${INK}" stroke-width="2.1"/>
    <g transform="translate(88 18)">
      <path d="M0 10V0l8-2.2" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="-2.4" cy="10.4" rx="3.4" ry="2.5" transform="rotate(-18 -2.4 10.4)" fill="#f4a6c0" stroke="${INK}" stroke-width="1.5"/>
    </g>`,
}

/** The die-cut paper backing: source alpha blurred and thresholded into a clean rounded sticker border. */
const cut = (id: string) => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="4.4" result="blur"/>
  <feComponentTransfer in="blur" result="mask"><feFuncA type="linear" slope="26" intercept="-1.4"/></feComponentTransfer>
  <feFlood class="sticker-flood" flood-color="#fffaf0"/><feComposite in2="mask" operator="in" result="backing"/>
  <feMerge><feMergeNode in="backing"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>`

export function stickerSvg(id: CreativeId) {
  const f = `sticker-cut-${id}`
  return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs>${cut(f)}</defs><g filter="url(#${f})">${ART[id]}</g></svg>`
}

import type { CreativeId } from '../content'

/**
 * Hand-drawn inked icon set for The Creative Grove (task 97).
 * One shared warm-plum ink stroke (#3c313b) and the island's pastel palette so the grove panel stickers,
 * sub-panel headings, studio tabs, hover labels, map cartouches and simple page all read as one family.
 */
export type GroveIconId =
  | CreativeId
  | 'creative'
  | 'music'
  | 'writing'
  | 'guitar'
  | 'viola'
  | 'selene'

const INK = '#3c313b'

/** Compact 24×24 color icons used beside headings, tabs and hover labels. */
const ICONS: Record<GroveIconId, string> = {
  // wishing tree sakura blossom & twin leaves
  creative: `
    <path d="M5.5 18.5c2.2-1 4-2.5 5.2-4.6" fill="none" stroke="#7f5a44" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M8.5 15.8c-3.4-.2-5.4 1.2-6 3.5 2.7.5 5-.7 6-3.5Z" fill="#7aae62" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M14.5 15.8c3.4-.2 5.4 1.2 6 3.5-2.7.5-5-.7-6-3.5Z" fill="#93c178" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <g transform="translate(12 10.5)">
      <ellipse cx="0" cy="-4.6" rx="2.7" ry="3.8" fill="#f7b3c8" stroke="${INK}" stroke-width="1.15"/>
      <ellipse cx="4.4" cy="-1.4" rx="2.7" ry="3.8" transform="rotate(72 4.4 -1.4)" fill="#f4a0bb" stroke="${INK}" stroke-width="1.15"/>
      <ellipse cx="2.7" cy="3.8" rx="2.7" ry="3.8" transform="rotate(144 2.7 3.8)" fill="#f7b3c8" stroke="${INK}" stroke-width="1.15"/>
      <ellipse cx="-2.7" cy="3.8" rx="2.7" ry="3.8" transform="rotate(216 -2.7 3.8)" fill="#f4a0bb" stroke="${INK}" stroke-width="1.15"/>
      <ellipse cx="-4.4" cy="-1.4" rx="2.7" ry="3.8" transform="rotate(288 -4.4 -1.4)" fill="#f7b3c8" stroke="${INK}" stroke-width="1.15"/>
      <circle r="2" fill="#f5c85c" stroke="${INK}" stroke-width="0.9"/>
    </g>`,

  // coral-and-cream retro film camera with teal lens
  photography: `
    <path d="M8.5 7.5l1.2-2.2h4.6l1.2 2.2" fill="#f6ecda" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <rect x="3" y="7.5" width="18" height="12" rx="3" fill="#e88a6a" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M3.6 10.2h16.8V8.8a1.8 1.8 0 0 0-1.8-1.3H5.4a1.8 1.8 0 0 0-1.8 1.3Z" fill="#f6ecda"/>
    <path d="M3.6 10.2h16.8" stroke="${INK}" stroke-width="1.1"/>
    <rect x="16" y="10.8" width="2.8" height="1.8" rx="0.6" fill="#fff6e5" stroke="${INK}" stroke-width="0.8"/>
    <circle cx="11.2" cy="14.2" r="4.1" fill="#fff6e5" stroke="${INK}" stroke-width="1.25"/>
    <circle cx="11.2" cy="14.2" r="2.4" fill="#68ada5" stroke="${INK}" stroke-width="0.9"/>
    <circle cx="10.3" cy="13.3" r="0.8" fill="#fff" opacity="0.9"/>`,

  // pastel slate-blue & sakura-pink upright arcade cabinet
  games: `
    <rect x="6" y="2.8" width="12" height="18.4" rx="2" fill="#728da8" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
    <rect x="7.4" y="4.2" width="9.2" height="2.7" rx="0.8" fill="#fff3d1" stroke="${INK}" stroke-width="0.9"/>
    <rect x="7.5" y="8" width="9" height="6" rx="1" fill="#373245" stroke="${INK}" stroke-width="0.9"/>
    <path d="M12 9.4l1.5.9v1.7l-1.5.9-1.5-.9v-1.7Z" fill="#79d2c4"/>
    <path d="M4.8 15h14.4l-.8 2H5.6Z" fill="#f4a6c0" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="8.6" cy="14.3" r="1.25" fill="#e86e5c" stroke="${INK}" stroke-width="0.7"/>
    <circle cx="13.5" cy="16" r="0.75" fill="#f5c85c"/>
    <circle cx="15.5" cy="16" r="0.75" fill="#79b8b0"/>
    <rect x="10.2" y="18" width="3.6" height="2.4" rx="0.6" fill="#d9a143" stroke="${INK}" stroke-width="0.7"/>`,

  // hanging cream-gold film lantern with reel & coral tassel
  video: `
    <path d="M12 1.8v3" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M12 17.5v4.3" stroke="#d46858" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12" cy="19.6" r="1.2" fill="#e88a6a" stroke="${INK}" stroke-width="0.9"/>
    <rect x="6" y="4.7" width="12" height="2.5" rx="1" fill="#8c5d3f" stroke="${INK}" stroke-width="1.25"/>
    <rect x="6.6" y="15.3" width="10.8" height="2.4" rx="1" fill="#8c5d3f" stroke="${INK}" stroke-width="1.25"/>
    <rect x="7" y="7.1" width="10" height="8.3" rx="1.2" fill="#fae299" stroke="${INK}" stroke-width="1.3"/>
    <circle cx="12" cy="11.2" r="3.6" fill="#443f50" stroke="${INK}" stroke-width="1"/>
    <path d="M11 9.5l3 1.7-3 1.7Z" fill="#fff6e5"/>`,

  // open rosewood music box with brass note
  studio: `
    <path d="M5.5 5.2h13l1 5.6h-15Z" fill="#f6ecda" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M10.5 9.2V6.6l3.4-.6v2.6" fill="none" stroke="#9e6746" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="9.7" cy="9.2" r="1" fill="#d99d36"/><circle cx="13.1" cy="8.6" r="1" fill="#d99d36"/>
    <rect x="3.8" y="10.8" width="16.4" height="8.2" rx="1.8" fill="#9e6746" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
    <rect x="6.2" y="12.6" width="11.6" height="2.5" rx="0.8" fill="#f5c85c" stroke="${INK}" stroke-width="0.9"/>
    <circle cx="6.6" cy="19.6" r="1.2" fill="#d99d36" stroke="${INK}" stroke-width="0.9"/>
    <circle cx="17.4" cy="19.6" r="1.2" fill="#d99d36" stroke="${INK}" stroke-width="0.9"/>
    <path d="M20.2 14.8h1.5" stroke="#d99d36" stroke-width="1.5" stroke-linecap="round"/>`,

  // beamed eighth note (studio music tab)
  music: `
    <path d="M9.5 16.5V6.6l9.2-2v9.8" fill="none" stroke="var(--icon-ink, ${INK})" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M9.5 9.8l9.2-2" fill="none" stroke="var(--icon-ink, ${INK})" stroke-width="1.5" stroke-linecap="round"/>
    <ellipse cx="7.4" cy="16.8" rx="2.8" ry="2.2" transform="rotate(-18 7.4 16.8)" fill="#e88a6a" stroke="var(--icon-ink, ${INK})" stroke-width="1.3"/>
    <ellipse cx="16.6" cy="14.7" rx="2.8" ry="2.2" transform="rotate(-18 16.6 14.7)" fill="#f5c85c" stroke="var(--icon-ink, ${INK})" stroke-width="1.3"/>`,

  // open crimson-bound diary journal (studio writing tab & stump journal)
  writing: `
    <rect x="2.6" y="6.8" width="18.8" height="11.6" rx="1.6" fill="#c95f56" stroke="var(--icon-ink, ${INK})" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M4.2 5.4c3.2-.6 5.8-.2 7.8 1.5 2-1.7 4.6-2.1 7.8-1.5v11c-3.2-.6-5.8-.2-7.8 1.5-2-1.7-4.6-2.1-7.8-1.5Z" fill="#fff6e5" stroke="var(--icon-ink, ${INK})" stroke-width="1.25" stroke-linejoin="round"/>
    <path d="M12 6.9v11" stroke="${INK}" stroke-width="1.15"/>
    <path d="M6.4 9.5h3.5M6.4 12.2h3.5M14.1 9.5h3.5M14.1 12.2h3.5" stroke="#8b7d85" stroke-width="1" stroke-linecap="round"/>`,

  // honey-spruce acoustic guitar
  guitar: `
    <g transform="rotate(38 12 12)">
      <circle cx="12" cy="16.6" r="4.3" fill="#efb45d" stroke="${INK}" stroke-width="1.3"/>
      <circle cx="12" cy="12" r="3" fill="#efb45d" stroke="${INK}" stroke-width="1.3"/>
      <circle cx="12" cy="13.4" r="1.25" fill="#4f3728"/>
      <rect x="10.9" y="4.2" width="2.2" height="7.6" rx="0.6" fill="#825438" stroke="${INK}" stroke-width="1.05"/>
      <rect x="10.3" y="2.2" width="3.4" height="2.8" rx="0.8" fill="#633f28" stroke="${INK}" stroke-width="1.05"/>
    </g>`,

  // amber-chestnut viola & bow
  viola: `
    <g transform="rotate(-18 11 12.5)">
      <circle cx="11" cy="16.5" r="3.8" fill="#c9743c" stroke="${INK}" stroke-width="1.3"/>
      <circle cx="11" cy="11.6" r="2.6" fill="#c9743c" stroke="${INK}" stroke-width="1.3"/>
      <rect x="10.1" y="4.2" width="1.8" height="7" rx="0.5" fill="#52372c" stroke="${INK}" stroke-width="1"/>
      <circle cx="11" cy="3.2" r="1.15" fill="#7c4d32" stroke="${INK}" stroke-width="0.9"/>
      <path d="M9.6 14.2c-.3.9-.3 1.7 0 2.5M12.4 14.2c.3.9.3 1.7 0 2.5" stroke="#422a20" stroke-width="0.9" stroke-linecap="round"/>
    </g>
    <path d="M18.6 4.2l-2.4 15.8" stroke="#633f28" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M17.8 4.4l-2.2 14.9" stroke="#f6ecda" stroke-width="0.7" opacity="0.9"/>`,

  // Selene curled asleep on a rose cushion
  selene: `
    <ellipse cx="12" cy="16.4" rx="8.6" ry="3.8" fill="#e9a9b9" stroke="${INK}" stroke-width="1.25"/>
    <path d="M6.2 15.2c0-4.2 3-7 6.8-6.8 3.6.2 5.4 2.8 5.2 5.8-.2 2.4-2.2 3.6-5.8 3.6-3.7 0-6.2-.5-6.2-2.6Z" fill="#4f4d5e" stroke="${INK}" stroke-width="1.25" stroke-linejoin="round"/>
    <path d="M7.8 11.4l-.8-3.1 2.8 1.4M12.2 9.2l1.8-2.4.8 3" fill="#4f4d5e" stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"/>
    <path d="M9 13.6c.6.4 1.3.4 1.9 0M13 13.6c.6.4 1.3.4 1.9 0" fill="none" stroke="#f6ecda" stroke-width="1" stroke-linecap="round"/>`,
}

/** Monochrome fine-line stamps for map cartouches (Fu Baoshi ink #26211d / vermilion #b4442f accents). */
export const MAP_STAMPS: Partial<Record<'creative' | 'games', string>> = {
  creative: `<g fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="0" cy="-3.4" r="2.2" fill="#e4a3ad" stroke="#26211d" stroke-width="0.8"/>
    <circle cx="3.2" cy="-1" r="2.2" fill="#e4a3ad" stroke="#26211d" stroke-width="0.8"/>
    <circle cx="2" cy="2.8" r="2.2" fill="#e4a3ad" stroke="#26211d" stroke-width="0.8"/>
    <circle cx="-2" cy="2.8" r="2.2" fill="#e4a3ad" stroke="#26211d" stroke-width="0.8"/>
    <circle cx="-3.2" cy="-1" r="2.2" fill="#e4a3ad" stroke="#26211d" stroke-width="0.8"/>
    <circle cx="0" cy="0" r="1.4" fill="#e8b65e" stroke="none"/>
  </g>`,
  games: `<g stroke="#26211d" stroke-width="0.95" stroke-linejoin="round">
    <rect x="-4.5" y="-6" width="9" height="12" rx="1.4" fill="#8193a6"/>
    <rect x="-3" y="-4.3" width="6" height="4" rx="0.5" fill="#c6dfd2"/>
    <path d="M-5.2 2h10.4l-.6 1.5h-9.2Z" fill="#dbc29c"/>
    <circle cx="-2.2" cy="1.1" r="0.85" fill="#b4442f" stroke="none"/>
  </g>`,
}

/** Inline 24×24 grove icon SVG. Decorative by default since surrounding text names it. */
export function groveIconSvg(id: GroveIconId, cls = 'grove-icon'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[id]}</svg>`
}

/** Botanical flourish below the Princess Sofia title in The Creative Grove panel (Direction A). */
export function groveTitleHeader(eyebrow: string, title: string, eyebrowAttrs = '', titleAttrs = ''): string {
  return `<header class="grove-title">
    <p class="grove-eyebrow">
      <svg class="grove-sprig" viewBox="0 0 42 14" aria-hidden="true" focusable="false">
        <path d="M2 8.5c8.5 0 14.5-3.8 21.5-3.8" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" opacity="0.55"/>
        <path d="M23.5 4.7c4.2-3 9.8-2.4 13 1-4 3-9.3 2.5-13-1Z" fill="var(--grove-leaf)"/>
        <path d="M17.5 8.5c-2.2 3-7 3.8-9.8 1.8 2.2-3.4 6.5-3.8 9.8-1.8Z" fill="var(--grove-leaf)" opacity="0.72"/>
        <circle cx="39" cy="6.8" r="2" fill="var(--grove-blossom)"/>
      </svg>
      <span${eyebrowAttrs ? ` ${eyebrowAttrs}` : ''}>${eyebrow}</span>
      <svg class="grove-sprig flip" viewBox="0 0 42 14" aria-hidden="true" focusable="false">
        <path d="M2 8.5c8.5 0 14.5-3.8 21.5-3.8" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" opacity="0.55"/>
        <path d="M23.5 4.7c4.2-3 9.8-2.4 13 1-4 3-9.3 2.5-13-1Z" fill="var(--grove-leaf)"/>
        <path d="M17.5 8.5c-2.2 3-7 3.8-9.8 1.8 2.2-3.4 6.5-3.8 9.8-1.8Z" fill="var(--grove-leaf)" opacity="0.72"/>
        <circle cx="39" cy="6.8" r="2" fill="var(--grove-blossom)"/>
      </svg>
    </p>
    <h2 id="panel-title" class="grove-heading"${titleAttrs ? ` ${titleAttrs}` : ''}>${title}</h2>
    <svg class="grove-flourish" viewBox="0 0 320 26" aria-hidden="true" focusable="false">
      <path d="M14 13 C 74 22, 128 6, 160 13 C 192 20, 246 4, 306 13" fill="none" stroke="var(--grove-branch)" stroke-width="1.9" stroke-linecap="round"/>
      <path d="M84 15.2 C 75.5 6.2, 64.5 5.2, 57.5 10.2 C 65.5 16.4, 76 18.2, 84 15.2 Z" fill="var(--grove-leaf)"/>
      <path d="M111 11.4 C 117.5 3.4, 127.5 2.4, 134.5 7.2 C 126.5 12.2, 118.5 14.2, 111 11.4 Z" fill="var(--grove-leaf-lt)"/>
      <path d="M236 13.8 C 244.5 4.8, 255.5 3.8, 262.5 8.8 C 254.5 14.8, 244 16.8, 236 13.8 Z" fill="var(--grove-leaf)"/>
      <path d="M209 12 C 202.5 4, 192.5 3.6, 185.5 8.8 C 193.5 14, 201.5 15, 209 12 Z" fill="var(--grove-leaf-lt)"/>
      <g transform="translate(160 13)">
        <path d="M0-1 C-3-4 -3.2-8.2 -1.2-9 L0-7.5 L1.2-9 C3.2-8.2 3-4 0-1Z" fill="var(--grove-blossom)"/>
        <path d="M0-1 C-3-4 -3.2-8.2 -1.2-9 L0-7.5 L1.2-9 C3.2-8.2 3-4 0-1Z" transform="rotate(72)" fill="var(--grove-blossom-lt)"/>
        <path d="M0-1 C-3-4 -3.2-8.2 -1.2-9 L0-7.5 L1.2-9 C3.2-8.2 3-4 0-1Z" transform="rotate(144)" fill="var(--grove-blossom)"/>
        <path d="M0-1 C-3-4 -3.2-8.2 -1.2-9 L0-7.5 L1.2-9 C3.2-8.2 3-4 0-1Z" transform="rotate(216)" fill="var(--grove-blossom-lt)"/>
        <path d="M0-1 C-3-4 -3.2-8.2 -1.2-9 L0-7.5 L1.2-9 C3.2-8.2 3-4 0-1Z" transform="rotate(288)" fill="var(--grove-blossom)"/>
        <circle r="2.3" fill="#f5c85c"/>
      </g>
      <circle class="grove-glint" cx="42" cy="8.5" r="2.2" fill="#f5c85c"/>
      <circle class="grove-glint" cx="278" cy="17.5" r="2" fill="var(--grove-blossom)"/>
      <circle class="grove-glint" cx="143" cy="6.2" r="1.4" fill="#f5c85c" opacity="0.85"/>
      <circle class="grove-glint" cx="177" cy="20" r="1.5" fill="#f5c85c" opacity="0.85"/>
    </svg>
  </header>`
}

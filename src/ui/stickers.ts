import type { CreativeId } from '../content'

/**
 * Flat sticker art for the creative grove's panel: one 120×120 drawing per corner of the grove. Each is cut out of
 * a white backing that follows its silhouette (the `sticker-cut` filter), so it reads as a die-cut vinyl sticker.
 */
const ART: Record<CreativeId, string> = {
  // a coral film camera with a teal lens
  photography: `
    <path d="M45 41 l5 -10 h20 l5 10 z" fill="#d06f55" stroke="#d06f55" stroke-width="3" stroke-linejoin="round"/>
    <rect x="27" y="33" width="12" height="8" rx="2" fill="#3f3a4a"/>
    <rect x="18" y="40" width="84" height="56" rx="12" fill="#e88a6a"/>
    <rect x="18" y="57" width="84" height="22" fill="#cf6d55"/>
    <rect x="80" y="46" width="15" height="8" rx="2.5" fill="#fff3dc"/>
    <circle cx="60" cy="68" r="22" fill="#fff3dc"/>
    <circle cx="60" cy="68" r="17" fill="#3f3a4a"/>
    <circle cx="60" cy="68" r="10.5" fill="#79b8b0"/>
    <circle cx="55.5" cy="63.5" r="3.6" fill="#fff" opacity="0.85"/>`,
  // a lavender gamepad
  games: `
    <path d="M36 40 H84 C95 40 100 46 102 54 L107 80 C109 89 99 95 92 89 L82 78 H38 L28 89 C21 95 11 89 13 80 L18 54 C20 46 25 40 36 40 Z" fill="#8e86d6"/>
    <path d="M36 40 H84 C93 40 98 44 100.5 50 H19.5 C22 44 27 40 36 40 Z" fill="#a49ee2"/>
    <rect x="34.5" y="50" width="7" height="18" rx="1.6" fill="#3f3a4a"/>
    <rect x="29" y="55.5" width="18" height="7" rx="1.6" fill="#3f3a4a"/>
    <rect x="51.5" y="57" width="7" height="3.6" rx="1.8" fill="#6c63b8"/>
    <rect x="61.5" y="57" width="7" height="3.6" rx="1.8" fill="#6c63b8"/>
    <circle cx="82" cy="51" r="4.2" fill="#e88a6a"/>
    <circle cx="89.5" cy="58.5" r="4.2" fill="#f2c45a"/>
    <circle cx="82" cy="66" r="4.2" fill="#79b8b0"/>
    <circle cx="74.5" cy="58.5" r="4.2" fill="#f4a6c0"/>`,
  // the play button
  video: `
    <rect x="13" y="29" width="94" height="66" rx="21" fill="#ff1f3d"/>
    <path d="M51 47 L77 62 L51 77 Z" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`,
  // an acoustic guitar, head up and to the right
  studio: `
    <g transform="rotate(40 60 58)">
      <circle cx="60" cy="86" r="22" fill="#f0b35e"/>
      <circle cx="60" cy="62" r="16" fill="#f0b35e"/>
      <path d="M44 88 a16 16 0 0 0 32 0 a22 22 0 0 1 -32 0 z" fill="#dc9a48"/>
      <circle cx="60" cy="66" r="6.5" fill="#4a3424"/>
      <rect x="51" y="88" width="18" height="4.5" rx="1.5" fill="#6b4430"/>
      <rect x="56" y="14" width="8" height="46" rx="1" fill="#8a5a3b"/>
      <path d="M56 22 h8 M56 30 h8 M56 38 h8 M56 46 h8" stroke="#d9b48a" stroke-width="1"/>
      <rect x="53" y="2" width="14" height="15" rx="3.5" fill="#6b4430"/>
      <circle cx="50.5" cy="6.5" r="2.4" fill="#c99a4a"/><circle cx="50.5" cy="13" r="2.4" fill="#c99a4a"/>
      <circle cx="69.5" cy="6.5" r="2.4" fill="#c99a4a"/><circle cx="69.5" cy="13" r="2.4" fill="#c99a4a"/>
      <path d="M58 6 V90 M60 6 V90 M62 6 V90" stroke="#fff3dc" stroke-width="0.7" opacity="0.9"/>
    </g>`,
}

/** The die-cut white backing: the drawing's alpha, blurred and thresholded so the border is round and ~7 units wide. */
const cut = (id: string) => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="blur"/>
  <feComponentTransfer in="blur" result="mask"><feFuncA type="linear" slope="26" intercept="-1.4"/></feComponentTransfer>
  <feFlood flood-color="#fff"/><feComposite in2="mask" operator="in" result="backing"/>
  <feMerge><feMergeNode in="backing"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>`

export function stickerSvg(id: CreativeId) {
  const f = `sticker-cut-${id}`
  return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs>${cut(f)}</defs><g filter="url(#${f})">${ART[id]}</g></svg>`
}

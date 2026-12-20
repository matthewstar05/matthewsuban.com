export const PROFILE_AVATARS: Array<{ id: string; emoji: string; bg: string; label: string }> = [
  { id: 'fish', emoji: '🐟', bg: '#bfe3ef', label: 'Fish' },
  { id: 'blossom', emoji: '🌸', bg: '#fbd9e1', label: 'Blossom' },
  { id: 'moon', emoji: '🌙', bg: '#cfd3f2', label: 'Moon' },
  { id: 'star', emoji: '⭐', bg: '#fbe7b0', label: 'Star' },
  { id: 'frog', emoji: '🐸', bg: '#d3ecc6', label: 'Frog' },
  { id: 'mushroom', emoji: '🍄', bg: '#f6d3c6', label: 'Mushroom' },
  { id: 'tea', emoji: '🍵', bg: '#e3e9cf', label: 'Tea' },
  { id: 'snow', emoji: '❄️', bg: '#dcecf8', label: 'Snowflake' },
  { id: 'cat', emoji: '🐈', bg: '#efe1c6', label: 'Cat' },
  { id: 'leaf', emoji: '🌿', bg: '#cfe8dc', label: 'Leaf' },
]
export const profileAvatarURL = (p: (typeof PROFILE_AVATARS)[number]) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><circle cx='32' cy='32' r='32' fill='${p.bg}'/><text x='32' y='43' font-size='32' text-anchor='middle'>${p.emoji}</text></svg>`)

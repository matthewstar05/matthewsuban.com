/**
 * Every word, link and media item on the island lives here.
 * Anything marked TODO is a placeholder waiting for Matthew's real content:
 * search this file for "TODO" to find them all.
 */

export interface Link { label: string; href: string }
export interface Project {
  title: string
  kind: string
  year: string
  blurb: string
  tech: string[]
  links?: Link[]
  image?: string
  /** a strip of screenshots under the card (task 78), each opening in the lightbox */
  screenshots?: string[]
  /** a button to play it in the browser */
  play?: Link
  placeholder?: boolean
}
export interface Photo {
  /** about 1600 px on the long side: the lightbox (and the viewer, task 15) */
  src: string
  /** about 640 px: the polaroid on the tree and the panel's grid */
  thumb?: string
  /** pixel width of `thumb`, when known, for srcset */
  thumbW?: number
  /** the biggest copy kept (about 3200 px, or the original if smaller): for zooming in (task 15) */
  large?: string
  /** pixel width of `large`, when known, for srcset */
  largeW?: number
  alt: string
  caption?: string
  /** the second line under the caption (from the gallery's description) */
  note?: string
  /** `src`'s pixel size, used for layout */
  w: number
  h: number
  /** only what the photo's own metadata says */
  details?: { camera?: string; date?: string; aperture?: string; shutter?: string; iso?: string; ev?: string }
  /** where it came from, to re-sync later: the legacy gallery's Firestore id (sites/main/photography) */
  source?: string
}
export interface Video { id: string; title: string; date?: string }
export interface Track {
  title: string
  note?: string
  /** a piece the island generates live (src/audio/Ambient.ts SONGS): these are what the music box plays in turn */
  song?: import('./audio/Ambient').SongId
  /** an audio file of yours in public/music/, played from the panel */
  src?: string
  /** the track on Spotify: the "now playing" note links to it */
  spotify?: string
  placeholder?: boolean
}

export const site = {
  name: 'Matthew Suban',
  short: 'matthew',
  /** Optional subtitle shown in the HUD and simple page. */
  tagline: '',
  place: 'San Luis Obispo, California',
  url: 'https://matthewsuban.com',
}

export const about = {
  headshot: '/images/headshot.jpg',
  // TODO: replace with Matthew's own words.
  intro:
    "hi, i'm matthew! i'm a student at Cal Poly in San Luis Obispo who likes building things that feel alive: game engines, little worlds like this island, and photos of places worth remembering.",
  paragraphs: [
    // TODO: a paragraph about what you study and what you want to do next.
    'I study at Cal Poly, San Luis Obispo, where I spend most of my time on graphics, games and the web. I like the moment a pile of code turns into a place you want to wander around in.',
  ],
  facts: [
    { label: 'currently based in', value: 'San Luis Obispo, CA' },
    { label: 'Hometown', value: 'Thousand Oaks, CA' },
    {
      label: 'school',
      value: 'Cal Poly SLO',
      degrees: [
        { title: 'M.S. Quantitative Economics', focus: 'Computational Finance and Mechanism Design' },
        { title: 'B.S. Computer Science', focus: 'Artificial Intelligence and Computer Graphics' },
      ],
    },
    { label: 'into', value: 'graphics · games · photos · web' },
  ],
}

export const projects: Project[] = [
  {
    title: "Matthew's Island",
    kind: 'Web · three.js',
    year: '2026',
    blurb:
      'This site. A floating island built from a Blender script with baked day and night lighting, 100k blades of wind-blown grass on the GPU, and an ambient score generated live in your browser.',
    tech: ['three.js', 'GLSL', 'Blender Python', 'Web Audio', 'TypeScript'],
    links: [{ label: 'source', href: 'https://github.com/matthewstar05/matthewsuban.com' }],
  },
  // the game dev work (task 78: it lived in the arcade until the arcade became a deck of minigames)
  {
    title: 'Voxism',
    kind: 'C++ · OpenGL voxel engine',
    year: '2026',
    blurb:
      'A micro-voxel renderer and game made with Paul Motter and Owen McManus for CSC 476 (Advanced Computer Graphics) at Cal Poly. Procedural fractal-noise terrain in multithreaded chunks with greedy meshing, deferred Cook-Torrance PBR, cascaded shadows, SSAO, TAA, bloom and god rays. Gameplay has slippery ice, bouncy slime, birds, a full day/night cycle and saveable worlds.',
    tech: ['C++', 'OpenGL', 'GLSL', 'ImGui', 'CMake'],
    play: { label: 'Play Voxism ▶', href: '/play/voxism/v1/index.html' },
    screenshots: [
      '/games/voxism/1.jpg', '/games/voxism/2.jpg', '/games/voxism/3.jpg',
      '/games/voxism/4.jpg', '/games/voxism/5.jpg', '/games/voxism/6.jpg',
      '/games/voxism/7.jpg', '/games/voxism/8.jpg', '/games/voxism/9.jpg',
    ],
  },
  {
    title: 'Stratafall',
    kind: 'Godot 4 · action roguelite',
    year: '2026',
    blurb:
      'An original 3D third-person action roguelite. A seed-ark has crashed on Hollowmere, a planet built in layered strata. Descend, loot, charge the Beacon on each stratum, and reach the Core Spire. Data-driven items, skills, enemies and bosses, with seeded runs that reproduce exactly.',
    tech: ['Godot 4.7', 'typed GDScript', 'Jolt physics', 'GUT tests'],
    // TODO: add Stratafall screenshots to public/games/stratafall/ and list them here.
  },
  // TODO: add internships, research, class projects and other work here.
  {
    title: 'Your next project',
    kind: 'TODO',
    year: '—',
    blurb: 'A slot for internships, research, or class projects. Edit src/content.ts to fill it in.',
    tech: [],
    placeholder: true,
  },
]

/**
 * The workshop computer's screen. Any image in public/ works (PNG, JPG or SVG); it's cropped to fill the
 * 4:3 screen. Change the path and reload: no Blender needed. Give a list and they take turns, like the arcade.
 */
export const workshop = {
  screen: '/workshop/terminal.svg' as string | string[],
}

/** The chess table on the back-left hill (#/chess): a game against "Matthew", a bot of about 750-800 (task 41). */
export const chess = {
  blurb: 'Pull up a stump and play me. Well, a bot that plays like me: a casual game, about 750–800 Elo.',
  play: 'play Matthew ▶',
}

export const resume = {
  // TODO: drop a PDF at public/resume.pdf and set this to '/resume.pdf'.
  href: '',
}

/** An address put together when the page runs, so the joined address never sits in the HTML or the bundle as text. */
const address = (user: string, domain: string) => [user, domain].join('@')

export const contact = {
  note: "Say hi! Questions, collaborations, or just a photo of a nice sky. I'd love to hear from you.",
  // me@matthewsuban.com joins this list once its forwarding (ROADMAP O2) has passed a test email
  emails: [
    { label: 'personal', address: address('mattsuban', 'gmail.com') },
    { label: 'Cal Poly', address: address('msuban', 'calpoly.edu') },
  ] as { label: string; address: string }[],
  links: [
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/msuban05' },
    { label: 'Instagram', href: 'https://www.instagram.com/matthewsuban/' },
    { label: 'GitHub', href: 'https://github.com/matthewstar05' },
    { label: 'YouTube', href: 'https://youtube.com/@matthewsuban' },
  ] as Link[],
  /** shown in the contact panel only, after the main links */
  more: [
    { label: '@subanatorstories', href: 'https://www.instagram.com/subanatorstories/' },
  ] as Link[],
}

/* ---------------- The Creative Grove ---------------- */

export const creative = {
  selene: { title: 'Selene', hint: "shh, she's sleeping" },
  intro:
    'Everything I make for the joy of it hangs from this tree. Click a charm on the branches to open it.',

  photography: {
    blurb: 'Places worth remembering, mostly around the Central Coast.',
    // The first five from the legacy gallery (matthewsuban.com/photography, in its order), saved here as the local
    // seed: captions and notes are the gallery's own, the details its EXIF. One per polaroid on the tree.
    photos: [
      {
        src: '/photos/sequoia-1600.jpg', thumb: '/photos/sequoia-640.jpg', large: '/photos/sequoia-3200.jpg', w: 1600, h: 1067,
        caption: 'Sequoia National Park', note: 'Moro Rock! (not Morro Rock)',
        alt: 'The view from Moro Rock: a steep slope of conifers in early light, pale mountain peaks in the haze beyond.',
        details: { camera: 'Fujifilm X100VI', date: '2026-07-26', aperture: 'f/5.6', shutter: '1/550', iso: '500', ev: '+0.33' },
        source: '4Yy93liFNV2sKMujdqZk',
      },
      {
        src: '/photos/morro-rock-1600.jpg', thumb: '/photos/morro-rock-640.jpg', large: '/photos/morro-rock-2048.jpg', w: 1600, h: 1066,
        caption: 'Morro Rock', note: 'PC: Caden Upson',
        alt: 'Seen from behind, a man in a long green coat walks across the sand toward Morro Rock in soft evening light.',
        details: { camera: 'Fujifilm X100VI', date: '2026-06-19', aperture: 'f/2.0', shutter: '1/75', iso: '500', ev: '+0.33' },
        source: 'PjTBjt7hZs7KGkpnnE7U',
      },
      {
        src: '/photos/big-sur-1600.jpg', thumb: '/photos/big-sur-640.jpg', large: '/photos/big-sur-3200.jpg', w: 1067, h: 1600,
        caption: 'Big Sur', note: 'PC: Will Toll',
        alt: 'A young man in a black shirt on a coastal trail looks back over his shoulder, green hills and the rocky Big Sur coast behind him.',
        source: 'iiOb5Jkrkzxy9kR4uIPV',
      },
      {
        src: '/photos/joshua-tree-1600.jpg', thumb: '/photos/joshua-tree-640.jpg', large: '/photos/joshua-tree-3200.jpg', w: 1600, h: 1067,
        caption: 'Joshua Tree National Park', note: 'Theta Tau Winter 2026 Retreat :>',
        alt: 'A rider in a cowboy hat and plaid shirt on a brown horse, on a sandy trail among Joshua trees and desert scrub.',
        details: { camera: 'Fujifilm X100VI', date: '2026-02-27', aperture: 'f/5.6', shutter: '1/1800', iso: '500', ev: '+0' },
        source: '1lt6KFdOSMCJA39pzgjD',
      },
      {
        src: '/photos/montana-de-oro-1600.jpg', thumb: '/photos/montana-de-oro-640.jpg', large: '/photos/montana-de-oro-3200.jpg', w: 1067, h: 1600,
        caption: 'Montaña De Oro', note: 'Shafiq Amat',
        alt: 'A person in a black Honda racing jacket stands on dark coastal rocks, looking out over the sea at sunset.',
        source: 'p0xvEt6nV6Robv23r3jT',
      },
    ] as Photo[],
    links: [
      { label: '@mattypops_fuji', href: 'https://www.instagram.com/mattypops_fuji/' },
    ] as Link[],
    wall: {
      open: 'all photos',
      openLabel: 'open all photos on a full-screen wall',
      title: 'all photos',
      close: 'close the photo wall',
      loading: 'loading photos…',
      count: (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`,
      empty: 'No photos yet.',
      openPhoto: (title: string, i: number, total: number) => `${title}. Photo ${i + 1} of ${total}. Open photo`,
      swipeHint: 'swipe down to close',
    },
  },

  // the arcade cabinet in the grove (task 78): a deck of minigames, each a 45-second blitz (src/arcade/)
  games: {
    blurb: 'A deck of little puzzle games. Each one is a 45-second blitz: clear as many as you can, and every one gets a bit harder.',
    play: 'open the arcade',
    wip: 'WIP',
    adminOnly: 'Admin only',
    /** what everyone but the admin sees for now, in place of the deck */
    soon: 'Coming soon',
  },

  video: {
    blurb: 'Vlogs and little films from my YouTube channel.',
    channel: 'https://youtube.com/@matthewsuban',
    // Every video on the channel, newest first (the panel shows them in this order). Add new ones at the top:
    // the id is the part after watch?v=, the date is when it went up.
    videos: [
      { id: 'w0fUkg5Epq4', title: 'winter retreat: the vlog!', date: '2025-05-16' },
      { id: 'sb1yGPRHJck', title: '11 scholars create the highest gpa lake trip of all time', date: '2023-07-23' },
      { id: '1UBZ5P_kqFk', title: '11 grads infiltrate the happiest place on earth', date: '2023-06-17' },
      { id: 'LKpsnT4swZ8', title: '5 menaces invade budget japan', date: '2023-05-24' },
    ] as Video[],
  },

  studio: {
    blurb: 'Music and words. The quieter corner of the grove.',
    // The music box plays the `song` entries in this order, one per click. Your own recordings can join as `src`
    // (a file in public/music/); give any track a `spotify` link and its "now playing" note offers it.
    music: [
      { title: 'Grove Lullaby', note: 'the island’s own tune', song: 'grove' },
      { title: 'Tide Pools', note: 'slow, with a music box', song: 'tide' },
      { title: 'Golden Hour', note: 'a guitar in the late sun', song: 'golden' },
      { title: 'Lantern Light', note: 'a viola after dark', song: 'lantern' },
    ] as Track[],
    musicNote: 'Generated live in your browser, nothing recorded. Click the music box for the next one.',
    spotify: 'https://open.spotify.com/user/4ho7qw36fpg2aljhuogt1j1a0',
    // the writing tab lists the diary's entries (content/diary/*.md, task 44)
    diaryNote: 'Pages from the journal on the table. They open on their own page.',
  },
}

export const fragranceProfileUrl = 'https://www.fragrantica.com/@starlyfe'

/** Links to off-island pages & cottage secrets (task 26). */
export const elsewhere = {
  blurb: 'Corners tucked inside the cottage and out on the web.',
  links: [
    { label: 'inside the cottage →', href: '/cottage/' },
    { label: 'my Hevy lifting log ↗', href: 'https://hevy.com/user/matthesu' },
    { label: '90s forum & blog →', href: '/forum/' },
    { label: 'my Fragrantica shelf ↗', href: fragranceProfileUrl },
  ] as Link[],
}

/** The lifting journal (the cottage's lifting card and the simple page's lifting log; task 54). */
export const liftingJournal = {
  eyebrow: 'Training journal',
  title: 'Matthew on Hevy',
  line: 'my personal lifting diary! updates with every workout I do in real time!',
  /** The card's accessible name, now that it has no visible title of its own. */
  label: "Matthew's lifting journal",
  /** Hevy's own PR flags as a list under the big three. Off for now; `true` brings the list back. */
  showHevyFlaggedPrs: false,
}

/** The island menu's own words (task 52). */
export const menuWords = {
  enterCottage: 'enter the cottage',
}

/** The island's expanding time-of-day selector (task 93). */
export const timePickerWords = {
  group: 'time of day',
  auto: 'auto',
  autoHint: 'following your clock',
  change: 'change time of day',
  bubble: (label: string, auto: boolean) =>
    auto ? `Time of day: ${label} (following clock)` : `Time of day: ${label}`,
  chipLabel: (label: string, auto: boolean) =>
    auto ? `${label}, following clock` : label,
  /** the first chip: follow the visitor's own clock */
  system: 'system',
  systemHint: 'follow your clock',
  systemLabel: (now: string) => `system: follow your clock (${now} now)`,
  phases: {
    sunrise: 'sunrise',
    day: 'daytime',
    sunset: 'sunset',
    night: 'night',
  },
}

/** The little music player's words on the island (task 58; the cottage's radio brings its own). Shown lowercase. */
export const musicDockWords = {
  label: 'music player',
  controls: 'music controls',
  previous: 'previous song',
  play: 'play',
  pause: 'pause',
  next: 'next song',
  volume: 'music volume',
  empty: 'no songs yet',
  waiting: 'tap anywhere to start',
  muted: 'sound is off',
  progress: {
    label: 'song position',
    value: (elapsed: string, total: string) => `${elapsed} of ${total}`,
  },
}

/** The 90s forum is open to the admin account only while it's being built (task 52). */
export const forumGate = {
  wipTag: 'WIP',
  wipNote: 'The 90s forum is still being built. Check back soon!',
  gateTitle: 'UNDER CONSTRUCTION',
  gateBody: 'This board is a work in progress. Only the sysop can come in for now.',
  gateSignIn: 'Are you the sysop? Sign in with Google above.',
  checking: 'checking your pass…',
  back: '← back to the island',
}

export const chatModerationWords = {
  pictureAlt: 'Reported fireside chat picture',
  deleteMessage: 'Delete message',
  deletePicture: 'Delete message & picture',
  deleteFailed: 'Could not delete chat message.',
  deleted: 'Deleted reported chat message.',
}

export type SectionId = 'about' | 'projects' | 'contact' | 'creative' | 'chess'
export type CreativeId = 'photography' | 'games' | 'video' | 'studio'

export const labels: Record<SectionId | CreativeId, { title: string; hint: string }> = {
  about: { title: 'About me', hint: 'the cottage' },
  projects: { title: 'Projects', hint: 'the workshop' },
  contact: { title: 'Contact', hint: 'the mailbox' },
  creative: { title: 'The Creative Grove', hint: 'the wishing tree' },
  photography: { title: 'Photography', hint: 'polaroids' },
  games: { title: 'The Arcade', hint: 'play minigames' },
  video: { title: 'Video', hint: 'the film lantern' },
  studio: { title: 'Music & words', hint: 'the music box' },
  chess: { title: 'Chess Board', hint: 'play me' },
}

/** Hover labels for interactive island objects outside the main sections. */
export const extraLabels = {
  windmill: { title: 'the windmill', hint: 'give it a spin' },
  guitar: { title: 'my guitar', hint: 'I play this!' },
  viola: { title: 'my viola', hint: 'I play this too!' },
  map: { title: 'the island map', hint: 'where to?' },
  writing: { title: 'my journal', hint: 'read the diary' },
  fishing: { title: 'the pond', hint: 'go fishing' },
  door: { title: 'come on in', hint: 'step inside' },
}

/** Labels on the painted island map (#/map). */
export const mapLabels = {
  title: "Matthew's Island",
  forumLink: '90s bulletin board & forum →',
  places: {
    about: { name: 'Cottage' },
    creative: { name: 'Wishing Tree' },
    games: { name: 'The Arcade' },
    chess: { name: 'Chess Table', sub: 'play a game' },
    projects: { name: 'Workshop' },
    contact: { name: 'Mailbox' },
  },
}

/** Panel leads, buttons, hover hints, and headings shared between panels and the simple page. */
export const panelWords = {
  brandName: 'matthew suban',
  brandHint: 'click for island overview',
  hintDesktop: 'drag to look around · click anything that glows when you hover',
  hintTouch: 'drag to look around · tap a place to visit it',
  photoHoverHint: 'take a closer look',
  musicBoxHoverTitle: 'the music box',
  musicBoxHoverHint: 'play the next song',
  aboutEnterCottage: 'step inside the cottage →',
  aboutResumeLink: 'résumé',
  projectsLead: "Things I've built: engines, games and the web.",
  projectsResumeLink: 'download my résumé',
  contactForumLink: 'leave me a note on the forum',
  contactSocialsHeading: 'Socials:',
  simple: {
    back: '← back to the island',
    about: 'About',
    projects: 'Projects',
    photography: 'Photography',
    video: 'Video',
    fishingTitle: 'Fishing at the pond',
    fishingLead: 'On the island, the pond has a little fishing game: click the water, wait for the bite, then reel it in. What you catch goes into your fish journal, kept in this browser.',
    elsewhereTitle: 'Elsewhere',
    liftingSummary: 'Public lifting log',
    contact: 'Contact',
  },
}

/**
 * Copy and metadata for the redesigned professional site (`#/simple`, `?site=prodev`, `?site=portfolio`,
 * and the no-WebGL fallback). Shared with the admin copy-override registry so edits stay in one place.
 */
export const professional = {
  role: 'Computer Science & Quantitative Economics',
  kicker: 'CS & Quantitative Economics · Cal Poly SLO',
  pitch:
    'I build graphics systems, games, and web software — drawn to the moment a pile of code turns into a place you want to explore.',
  availability: 'San Luis Obispo, CA',
  ctaEmail: 'Email me',
  ctaWork: 'Selected work',
  aboutTitle: 'About',
  aboutNote: 'Background, interests, and academic focus.',
  projectsTitle: 'Projects',
  projectsNote: 'Systems, graphics engines, games, and interactive web work.',
  experienceTitle: 'Experience & Education',
  experienceNote: 'Academic focus and selected systems work at Cal Poly San Luis Obispo.',
  experience: [
    {
      role: 'Your next role or internship',
      org: 'Company or lab',
      period: 'Year',
      summary: 'Add internships, research, or engineering roles in src/content.ts.',
      placeholder: true,
    },
  ] as { role: string; org: string; period: string; summary: string; placeholder?: boolean }[],
  coursework: [
    {
      role: 'Advanced Computer Graphics (CSC 476)',
      org: 'Cal Poly SLO',
      period: '2026',
      summary:
        'Built Voxism with Paul Motter and Owen McManus: a C++ and OpenGL deferred PBR micro-voxel engine and playable game compiled to WebAssembly.',
    },
  ] as { role: string; org: string; period: string; summary: string }[],
  /** Existing repository assets matched to project titles (keeps the island's panel cards untouched). */
  projectMedia: {
    "Matthew's Island": {
      image: '/og.jpg',
      alt: 'Overhead render of Matthew’s floating island with cottage, wishing tree, pond, and windmill among soft clouds.',
      width: 1200,
      height: 630,
    },
    Voxism: {
      image: '/games/voxism/1.jpg',
      alt: 'Voxism voxel engine screenshot showing terrain, a cottage, trees, shadows, and HUD.',
      width: 1600,
      height: 938,
    },
  } as Record<string, { image: string; alt: string; width: number; height: number }>,
  photographyTitle: 'Photography',
  photographyNote: 'Central Coast & national parks on Fujifilm X100VI.',
  writingTitle: 'Writing',
  writingNote: 'Notes, essays, and pages from the diary.',
  diaryEmpty: 'No published diary entries yet. Check back soon.',
  openDiary: 'Open the diary →',
  videoTitle: 'Films & Vlogs',
  videoNote: 'Short films and trips from YouTube.',
  contactTitle: 'Contact',
  contactNote: 'Reach out directly about engineering roles, collaborations, or photography.',
  /** Optional phone number for the portfolio page's "text me" `sms:` link. Leave empty to hide the link. */
  contactPhone: '',
  smsLabel: 'Text me',
  islandTitle: 'From the island',
  islandNote: 'Interactive corners and logs from matthewsuban.com.',
  islandButton: {
    label: 'visit the island',
    noWebglTitle: 'The 3D island needs WebGL',
    noWebglBody:
      'Your browser or device does not have WebGL 2 available right now, so you are viewing the fast, no-3D site instead. Every project, photo, diary link, and way to reach me is right here.',
    noWebglClose: 'Close',
  },
  portfolio: {
    kicker: 'Contact & Links',
    pitch: 'Software, graphics, and photography. Reach out directly by email or through any link below.',
    emailHeading: 'Direct email',
    linksHeading: 'Elsewhere',
    fullSiteLabel: 'View full site →',
  },
  seo: {
    title: 'Matthew Suban · CS & Quantitative Economics',
    description:
      'Matthew Suban is a Computer Science and Quantitative Economics student at Cal Poly SLO building graphics systems, games, web software, and photography.',
    prodevTitle: 'Matthew Suban · Engineering & Research',
    prodevDescription:
      'Projects, education, photography, writing, and contact details for Matthew Suban (M.S. Quantitative Economics, B.S. Computer Science at Cal Poly SLO).',
    portfolioTitle: 'Matthew Suban · Contact & Links',
    portfolioDescription: 'Direct email and links to reach Matthew Suban for engineering roles, collaborations, and photography.',
  },
  meta: [
    { label: 'Degrees', value: 'M.S. Quant Econ · B.S. CS' },
    { label: 'Institution', value: 'Cal Poly SLO' },
    { label: 'Focus', value: 'Graphics · Games · Web · AI' },
  ],
}

export const arcadeHint = (admin: boolean) => admin ? labels.games.hint : creative.games.soon.toLowerCase()

export const signInNudgeWords = {
  welcome: 'sign in with Google to keep your progress on every device',
  fish: 'you caught your first fish! sign in to keep it',
  signIn: 'sign in',
  notNow: 'not now',
  error: 'sign-in couldn’t finish. try again when you’re ready.',
}

/** Save choice shown only when both the browser and account contain progress. */
export const saveChoiceWords = {
  title: 'choose your progress',
  intro: 'Pick the progress you want to use. We’ll keep the other save for 30 days.',
  browser: 'this browser',
  account: 'your account',
  played: (time: string) => `last played ${time}`,
  justNow: 'just now',
  minutesAgo: (minutes: number) => `${minutes} min ago`,
  hoursAgo: (hours: number) => `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`,
  daysAgo: (days: number) => `${days} ${days === 1 ? 'day' : 'days'} ago`,
  pearls: 'pearls',
  starlights: 'starlights',
  fish: 'fish caught',
  species: 'journal species',
  bestFish: 'best fish',
  noFish: 'no fish yet',
  fishSize: (name: string, size: string) => `${name} · ${size} cm`,
  browserEffect: 'your account will use this browser’s progress',
  accountEffect: 'your account keeps its current progress',
  keep: 'keep this one',
  later: 'decide later',
  error: 'That save could not be kept just now. Please try again.',
  saving: 'saving your choice…',
  imported: 'your progress is saved to your account ✨',
}

/** Backup controls on /account/. */
export const saveBackupWords = {
  title: 'your other save',
  duration: (days: number) => `A copy of your island progress is kept here for ${days} ${days === 1 ? 'day' : 'days'}.`,
  switch: 'switch back to the other save',
  confirm: 'switch saves',
  cancel: 'cancel',
  explanation: 'Your current progress will become the backup for 30 days.',
  switched: 'Switched to your other save.',
  error: 'Could not switch saves. Please try again.',
}

/** Shared settings, account, and admin overlay (task 109). */
export const accountOverlayWords = {
  kicker: 'the island',
  kickerCottage: 'the cottage',
  close: 'Close',
  tabsLabel: 'Settings and account sections',
  tabs: {
    settings: 'Settings',
    account: 'Account',
    admin: 'Admin',
    words: 'Words',
  },
  titles: {
    settings: 'Settings',
    account: 'Island Account',
    admin: 'Admin Tools',
    words: 'Site Words',
  },
  accountLede: 'Sign in once with Google for the 90s forum, the cottage laptop chat and your island game records.',
  authPrompt: 'Sign in with Google to post on the forum, chat in the cottage and set your profile.',
  pageSettingsNote: 'Saved in this browser, for your next visit too. Graphics quality and island visuals apply when you return to the island or cottage.',
  saveInfo: {
    title: 'Your save',
    guestLead: 'Progress is stored in this browser until you sign in with Google.',
    signedInLead: 'Synced through your Google account so it follows you across devices.',
    statusLabel: 'Sync status',
    status: {
      guest: 'Saved in this browser',
      syncing: 'Syncing with your account…',
      saved: 'Synced to your account',
      offline: 'Offline — saved in this browser',
    },
    starlights: 'Starlights',
    secrets: 'Secrets found',
    chess: 'Chess',
    fish: 'Fish journal',
    updated: 'Last updated',
    notYet: 'Not saved yet',
    chessSummary: (won: number, lost: number, drawn: number) => `${won} won · ${lost} lost · ${drawn} drawn`,
    fishSummary: (species: number, catches: number) => `${species} species · ${catches} catches`,
  },
  avatar: {
    legend: 'Profile picture',
    upload: 'upload a picture',
    dropHint: 'jpg, png, webp, or heic up to 10 MB · drop or paste here',
    useGooglePhoto: 'use my Google photo',
    removePicture: 'remove picture',
    googleDraftNote: 'Using your Google photo. Save profile to keep it.',
    removeDraftNote: 'Picture removed in preview. Save profile to keep it.',
    opening: 'Opening picture…',
    editorTitle: 'fit your picture',
    cropLabel: 'Profile picture crop area. Drag or use arrow keys to move, plus or minus to zoom, zero to reset.',
    cropHint: 'drag or arrow keys to move · scroll, pinch, or +/− to zoom',
    zoomLabel: 'Zoom picture',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    reset: 'reset',
    previewLabel: 'preview',
    previewSizes: {
      profile: 'profile',
      island: 'island',
      chat: 'chat',
    },
    chooseAnother: 'choose another',
    cancel: 'cancel',
    save: 'save picture',
    saving: 'saving picture…',
    saved: 'Picture saved.',
    close: 'Close',
  },
}

/** Currency counter at the top right of the island and cottage (tasks 104 & 105). */
export const currencyWords = {
  pearls: 'pearls',
  starlights: 'starlights',
  signedInTitle: (title: string) => `your ${title}`,
  panelKicker: 'your wallet',
  panelTitle: 'starlights',
  pondTitle: 'pearls & starlights',
  guestPrompt: {
    title: 'save your progress',
    body: 'Sign in with Google to start collecting starlights and keep your progress on every device.',
    signIn: 'sign in with Google',
    notNow: 'not now',
  },
  sourcesHeading: 'where they come from',
  pearlsSource: 'Pearls come from selling fish at the pond.',
  starlightsHeading: 'where starlights come from',
  starlightSources: {
    daily: (amount: number, delaySec: number) => `+${amount} daily visit (after ${delaySec} s)`,
    cottage: (amount: number, cap: number) => `+${amount} each active minute in the cottage (up to ${cap}/day)`,
    stars: (amount: number, count: number) => `+${amount} each hidden star on the island (${count}/day)`,
    starbits: (amount: number) => `+${amount} daily sky starbits cluster`,
    presents: (amount: number, count: number) => `+${amount} each present under the cottage tree (${count}/day)`,
    chess: (won: number, drawn: number, lost: number) => `+${won} / +${drawn} / +${lost} chess vs Matthew (win / draw / play)`,
    fishing: (min: number, max: number, daily: number) => `+${min}–${max} first catch of each species (2★–6★), plus +${daily} daily`,
    exchange: (rate: number) => `+1 per ${rate} spare pearls (tackle shack, once one-time items are owned)`,
  },
  celebrations: {
    dailyStarlights: 'daily starlights',
    cottageMinute: 'cottage minute',
    islandStar: 'island starlight',
    skyStarbits: 'sky starbits',
    treePresent: 'tree present',
    chessWin: 'chess win',
    chessDraw: 'chess draw',
    chessPlayed: 'chess game',
    firstCatch: 'first catch',
    dailyFirstCatch: 'daily first catch',
    firstAndDailyCatch: 'first catch + daily bonus',
    announcement: (amount: number, reason: string) =>
      `plus ${amount} ${amount === 1 ? 'starlight' : 'starlights'}: ${reason}`,
  },
  collectibleLabels: {
    group: 'collectible starlights',
    star: { title: 'a starlight', hint: 'click to collect' },
    numberedStar: (index: number) => `collect island starlight ${index}`,
    starbits: { title: 'sky starbits', hint: 'click to burst' },
    present: 'unwrap the present',
    presentsGroup: 'presents under the tree',
    presentButtons: {
      'box-coral': 'unwrap the coral present',
      'box-sage': 'unwrap the sage present',
      'box-indigo': 'unwrap the indigo present',
      'box-plum': 'unwrap the plum present',
    },
  },
  leaderboards: 'see leaderboards',
  walletLabel: (starlights: string, pearls: string | null, signedIn: boolean) =>
    `${pearls === null ? '' : `${pearls} pearls, `}${starlights} starlights. ${signedIn ? 'View details' : 'Sign in to save your progress'}`,
  signInUnavailable: 'Sign-in is unavailable here. Guest balances stay in this browser.',
  signInError: 'Sign-in could not finish. Try again when you’re ready.',
  noTopUp: 'Earned by playing — never sold.',
}

export const fishingWords = {
  journal: 'Fish journal',
  closeJournal: 'Close the journal',
  unknown: 'Unknown fish',
  caught: 'Caught',
  newCatch: 'new to your journal!',
  bestCatch: 'your biggest yet!',
  again: 'cast again',
  journalButton: 'fish journal',
  tackleButton: 'tackle shack',
  tackleKicker: 'by the pond',
  tackleTitle: 'tackle shack',
  closeShack: 'Close the tackle shack',
  tabs: { inventory: 'inventory', shop: 'shop', journal: 'journal', stats: 'stats' },
  pearls: 'pearls',
  pearlCount: (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'pearl' : 'pearls'}`,
  marketBanner: (time: 'day' | 'night', season: string) =>
    `${time === 'night' ? 'night market' : 'day market'} · ${season} (UTC)`,
  marketHint: 'Day fish sell +25% at night, night fish +25% by day, and out-of-season fish +50%.',
  sort: 'sort',
  sortOptions: {
    newest: 'newest',
    oldest: 'oldest',
    highPrice: 'highest price',
    lowPrice: 'lowest price',
    biggest: 'biggest size',
    stars: 'rarity',
    name: 'name',
  },
  filterStars: 'rarity',
  filterSpecies: 'species',
  filterState: 'lock',
  filterAll: 'all',
  filterUnlocked: 'unlocked',
  filterLocked: 'locked',
  filterBonus: 'bonus price',
  priceBreakdownLabel: 'price breakdown',
  sizeBonus: (mult: number) => {
    const pct = Math.round((mult - 1) * 100)
    return pct === 0 ? 'average size' : `${pct > 0 ? '+' : ''}${pct}% size`
  },
  timeBonus: (time: 'day' | 'night') => `+25% ${time === 'night' ? 'night' : 'day'} market`,
  seasonBonus: '+50% out of season',
  bulkSpecies: 'sell species',
  bulkUnder: 'sell under',
  sellSpeciesAction: (count: number, pearls: number) => `sell ${count} (${pearls})`,
  sellUnderOption: (stars: number) => `under ${stars}★`,
  confirmRareTitle: 'sell rare catch?',
  confirmRareSingle: (name: string, stars: number, pearls: number) =>
    `Sell your ${stars}★ ${name} for ${pearls} ${pearls === 1 ? 'pearl' : 'pearls'}?`,
  confirmRareMany: (count: number, pearls: number) =>
    `This includes 5★ or rarer fish. Sell ${count} ${count === 1 ? 'fish' : 'fish'} for ${pearls} ${pearls === 1 ? 'pearl' : 'pearls'}?`,
  overflowTitle: 'your bag is full',
  overflowNote: 'Sell or release this waiting catch before casting again.',
  sellNow: 'sell now',
  release: 'release',
  sell: 'sell',
  cancel: 'cancel',
  lock: 'lock',
  unlock: 'unlock',
  lockedBadge: 'locked',
  bagCount: (count: number, cap: number) => `${count} / ${cap} kept`,
  emptyInventory: 'No fish yet. Cast a line and keep your catch here.',
  emptyFiltered: 'No fish match these filters.',
  shopSections: { bait: 'bait & lures', rod: 'fishing rods', cosmetic: 'cosmetics', exchange: 'exchange' },
  exchange: {
    title: 'pearls → starlights',
    lockedBadge: 'locked',
    unlockedBadge: 'unlocked',
    ratePill: (rate: number) => `${rate.toLocaleString('en-US')} pearls → 1 starlight`,
    lockedDesc: 'Buy every one-time item in the shop to turn spare pearls into starlights.',
    guestDesc: 'Sign in with Google to turn spare pearls into starlights.',
    unlockedDesc: (rate: number) =>
      `Trade leftover pearls at ${rate.toLocaleString('en-US')} per starlight. Converted starlights count toward lifetime earned and the leaderboard.`,
    progressRods: (owned: number, total: number) => `${owned} / ${total} rods owned`,
    progressItems: (owned: number, total: number) => `${owned} / ${total} one-time items owned`,
    amountLabel: 'starlights to get',
    decrease: 'decrease starlights',
    increase: 'increase starlights',
    max: 'max',
    needMore: (rate: number) => `Need at least ${rate.toLocaleString('en-US')} pearls to make an exchange.`,
    previewSpend: (pearls: number) => `${pearls.toLocaleString('en-US')} ${pearls === 1 ? 'pearl' : 'pearls'}`,
    previewGet: (starlights: number) => `${starlights.toLocaleString('en-US')} ${starlights === 1 ? 'starlight' : 'starlights'}`,
    previewAfter: (pearlsAfter: number, starlightsAfter: number) =>
      `after: ${pearlsAfter.toLocaleString('en-US')} ${pearlsAfter === 1 ? 'pearl' : 'pearls'} · ${starlightsAfter.toLocaleString('en-US')} ${starlightsAfter === 1 ? 'starlight' : 'starlights'}`,
    action: (starlights: number) =>
      starlights > 0 ? `exchange for ${starlights.toLocaleString('en-US')} ${starlights === 1 ? 'starlight' : 'starlights'}` : 'exchange',
    confirmTitle: 'exchange pearls?',
    confirmBody: (pearls: number, starlights: number) =>
      `Spend ${pearls.toLocaleString('en-US')} ${pearls === 1 ? 'pearl' : 'pearls'} for ${starlights.toLocaleString('en-US')} ${starlights === 1 ? 'starlight' : 'starlights'}? This can't be undone.`,
    confirmAction: 'exchange',
    done: (pearls: number, starlights: number) =>
      `Traded ${pearls.toLocaleString('en-US')} ${pearls === 1 ? 'pearl' : 'pearls'} for ${starlights.toLocaleString('en-US')} ${starlights === 1 ? 'starlight' : 'starlights'}.`,
  },
  plainBaitName: 'Plain bait',
  plainBaitDesc: 'Free and unlimited. Attracts whatever is swimming this season and hour.',
  starterRodName: 'Cloud Catcher',
  starterRodDesc: 'Split-cane rod with cork grip, sky-blue whipping and a cloud puff bobber.',
  rodNames: {
    starter: 'Cloud Catcher',
    'rod:reed': 'Reed Whisper',
    'rod:lantern': 'Lantern Line',
    'rod:aurora': 'Aurora Spinner',
    'rod:starfall': 'Starfall',
  } as Readonly<Record<string, string>>,
  bobberNames: {
    starter: 'cloud puff',
    'rod:reed': 'acorn',
    'rod:lantern': 'lantern',
    'rod:aurora': 'crystal',
    'rod:starfall': 'star',
  } as Readonly<Record<string, string>>,
  rodGearTitle: 'equipped rod',
  rodHeaderHint: (name: string) => `rod: ${name}`,
  rodMoreInShop: 'More rods are waiting in the shop.',
  bobberBadge: (name: string) => `${name} bobber`,
  rodBought: (name: string) => `Bought ${name}! Equip it whenever you're ready to cast.`,
  rodEquipped: (name: string) => `Equipped ${name}.`,
  rodWaitStat: (wait: number) => `-${Math.round((1 - wait) * 100)}% bite wait`,
  rodBandStat: (bonus: number) => `+${(bonus * 100).toFixed(1).replace(/\.0$/, '')}% band`,
  rodReelStat: (gain: number) => `+${Math.round((gain - 1) * 100)}% reel`,
  rodOddsStat: (rarity: Partial<Record<number, number>>) =>
    Object.entries(rarity).map(([star, mult]) => `${star}★ ×${Number(mult!.toFixed(2))}`).join(' · '),
  freeUnlimited: 'free · unlimited',
  owned: 'owned',
  equipped: 'equipped',
  equip: 'equip',
  unequip: 'use plain',
  inBag: (n: number) => `${n} in bag`,
  limitedBadge: 'one-time',
  comingSoon: 'coming soon',
  rodSoon: 'Looks and effects arrive in a future update.',
  buy: 'buy',
  buyQty: (qty: number, total: number) => qty === 1 ? `buy (${total})` : `×${qty} (${total})`,
  pondHint: 'pond',
  statsLabels: {
    caught: 'fish caught',
    species: 'species found',
    casts: 'casts',
    pearlsEarned: 'pearls earned',
    pearlsSpent: 'pearls spent',
    firstCatch: 'first catch',
    byStar: 'catches by rarity',
    biggestOverall: 'biggest catch overall',
    biggestSpecies: 'biggest by species',
    noneYet: '—',
    emptyStats: 'Cast a line to start filling in your record book.',
    starSpecies: (found: number, total: number) => `${found} / ${total} species`,
  },
  shopItems: {
    'bait:sunrise': { name: 'Sunrise grub', desc: 'Favours sunrise and daytime fish, even after dusk. 20% faster bites.' },
    'bait:moon': { name: 'Moon moth', desc: 'Draws out night-only fish at any hour. 20% faster bites.' },
    'bait:winter': { name: 'Frostberry bait', desc: 'Lets winter fish bite in any season. 12% faster bites.' },
    'bait:spring': { name: 'Blossom crumb', desc: 'Lets spring fish bite in any season. 12% faster bites.' },
    'bait:summer': { name: 'Sunpetal flake', desc: 'Lets summer fish bite in any season. 12% faster bites.' },
    'bait:autumn': { name: 'Maple biscuit', desc: 'Lets autumn fish bite in any season. 12% faster bites.' },
    'bait:glitter': { name: 'Glitter lure', desc: 'Boosts 4★ (2×) and 5★ (3×) bite odds. 25% faster bites.' },
    'bait:basic': { name: 'Pond pellets', desc: 'Classic island bait favourites only. 15% faster bites.' },
    'bait:golden': { name: 'Golden bait', desc: 'Rare bait: big boost to 4★ (3×), 5★ (5×) and 6★ (12×). 40% faster bites.' },
    'rod:reed': { name: 'Reed Whisper', desc: 'Jade reed rod with braided linen grip, copper reel and an acorn bobber.' },
    'rod:lantern': { name: 'Lantern Line', desc: 'Lacquered cedar rod with a hanging shrine charm and a glowing lantern bobber.' },
    'rod:aurora': { name: 'Aurora Spinner', desc: 'Frosted teal spinning rod with shimmering guides and a crystal bobber.' },
    'rod:starfall': { name: 'Starfall', desc: 'Midnight-indigo rod inlaid with gold and topped with a star bobber.' },
  } as Readonly<Record<string, { name: string; desc: string }>>,
  equipHint: (label: string) => `bait: ${label}`,
  baitShort: {
    none: 'plain',
    basic: 'pellets',
    sunrise: 'sunrise grub',
    moon: 'moon moth',
    winter: 'frostberry',
    spring: 'blossom',
    summer: 'sunpetal',
    autumn: 'maple',
    glitter: 'glitter',
    golden: 'golden',
  } as Readonly<Record<string, string>>,
  stars: 'stars',
  season: 'season',
  time: 'time of day',
  all: 'all',
  allSeasons: 'year-round',
  allTimes: 'any time',
  noMatches: 'No fish match these filters.',
  count: (caught: number, total: number) => `${caught} / ${total} species caught`,
  results: (count: number) => `${count} species shown`,
  starLabel: (count: number) => `${count} stars`,
  size: (size: number) => `${size} cm`,
  best: (size: number, count: number) => `best ${size} cm · ${count} caught`,
  first: (date: string) => `first on ${date}`,
}

export const leaderboardsWords = {
  title: 'leaderboards',
  close: 'close leaderboards',
  tabs: 'leaderboard currency',
  lifetime: 'ranked by lifetime earnings',
  loading: 'loading scores…',
  updated: 'updated just now',
  empty: 'no scores yet',
  error: 'the leaderboard couldn’t load.',
  retry: 'try again',
  signIn: 'sign in to join',
  self: 'you',
  place: (rank: number) => `place ${rank}`,
  unranked: 'you don’t have a place on this board yet.',
  hide: 'hide',
  hideLabel: (name: string) => `hide ${name} from both leaderboards`,
  hideError: 'the entry couldn’t be hidden.',
  visibilityLabel: 'show me on the leaderboards',
  visibilityHint: 'Your display name, picture and lifetime earnings appear on both boards. Public lists can take up to a minute to refresh.',
  visibilitySaved: 'preference saved',
  visibilityError: 'couldn’t save or load your preference. Check your connection and try again.',
  visibilityLoading: 'syncing your preference…',
}

/** Account overview popover anchored to the top-right profile bubble (task 111). */
export const islandProfileWords = {
  kicker: 'your island account',
  guestKicker: 'guest passport',
  guestHeading: 'keep your island journey',
  guestLede: 'sign in with google to tie the island, cottage and forum to one account.',
  guestPerks: [
    { title: 'keep your progress', desc: 'starlights, fish journal, chess & secrets synced everywhere.' },
    { title: 'join the leaderboards', desc: 'see your place in lifetime starlights.' },
    { title: 'fireside chat', desc: 'talk in the cottage and pick your own name & picture.' },
  ],
  guestPreview: 'saved on this device so far',
  hereSince: (monthYear: string) => `here since ${monthYear}`,
  panelLabel: 'Island account',
  defaultName: 'Island visitor',
  stats: {
    starlights: 'starlights',
    species: 'species',
    wins: 'wins',
    secrets: 'secrets',
    starlightsLabel: (exact: string) => `${exact} starlights`,
    speciesLabel: (caught: number, total: number) => `${caught} of ${total} fish species caught`,
    chessLabel: (won: number, lost: number, drawn: number) => `${won} chess ${won === 1 ? 'win' : 'wins'} (${won} won, ${lost} lost, ${drawn} drawn)`,
    secretsLabel: (count: number, total: number) => `${count} of ${total} secrets found`,
  },
  shortcuts: {
    leaderboards: 'leaderboards',
    tackleShack: 'tackle shack',
    settingsAccount: 'settings & account',
    changePicture: 'change picture',
    forum: 'forum',
    signOut: 'sign out',
    signIn: 'sign in with Google',
    working: 'please wait…',
  },
  status: {
    checking: 'Checking your Google account…',
    unavailable: 'Sign-in is unavailable here. Guest play is saved in this browser when storage is available.',
    guest: 'Guest records stay in this browser until your next sign-in.',
    saved: 'synced',
    offline: 'Saved in this browser. Waiting to sync with your account.',
    syncing: 'syncing…',
  },
  bubbleLabel: (name: string) => `Account for ${name}`,
  bubbleGuestLabel: 'Sign in with Google',
  bubbleCloseLabel: 'Close account overview',
  errorFallback: 'Account action could not finish.',
}

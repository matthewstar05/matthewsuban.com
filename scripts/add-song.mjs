#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const manifestPath = join(root, 'src/music/playlist.json')
const musicDir = join(root, 'public/music/island')
const args = process.argv.slice(2)
const value = name => {
  const index = args.indexOf(name)
  if (index < 0) return undefined
  if (!args[index + 1] || args[index + 1].startsWith('--')) throw new Error(`Missing value for ${name}`)
  return args[index + 1]
}
const summary = manifest => {
  const opening = manifest.tracks.find(track => track.id === manifest.opening)
  const minutes = Math.round(manifest.tracks.reduce((sum, track) => sum + (track.seconds || 0), 0) / 60)
  console.log(`The island's playlist: ${manifest.tracks.length} song${manifest.tracks.length === 1 ? '' : 's'}, about ${minutes} min`
    + `${opening ? `; it opens with ${opening.title}` : ''}.`)
}
try {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  if (args[0] === '--remove') {
    const id = args[1]
    const track = manifest.tracks.find(item => item.id === id)
    if (!track) throw new Error('Track ID not found')
    manifest.tracks = manifest.tracks.filter(item => item.id !== id)
    if (manifest.opening === id) delete manifest.opening
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
    if (!manifest.tracks.some(item => item.file === track.file) && /^\/music\/island\/[a-z0-9-]+\.mp3$/.test(track.file)) {
      await rm(join(musicDir, basename(track.file)), { force: true })
    }
    console.log(`Removed ${track.title} (${id})`)
  } else {
    const input = args[0]
    if (!input || input.startsWith('--') || extname(input).toLowerCase() !== '.mp3') throw new Error('Provide a .mp3 file')
    const bytes = await readFile(input)
    if (bytes.length > 15 * 1024 * 1024) throw new Error('MP3 must be 15 MB or smaller')
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:format_tags=title,artist:stream=codec_name', '-of', 'json', input], { encoding: 'utf8' })
    if (probe.error) throw new Error('ffprobe is required to validate MP3 files and read metadata')
    let meta
    try { meta = JSON.parse(probe.stdout) } catch { throw new Error('Could not read MP3 metadata') }
    if (probe.status !== 0 || !meta.streams?.some(stream => stream.codec_name === 'mp3')) throw new Error('File does not contain valid MP3 audio')
    const title = value('--title') || meta.format?.tags?.title || basename(input, extname(input))
    const artist = value('--artist') || meta.format?.tags?.artist || ''
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'track'
    const id = `${slug}-${hash}`
    if (manifest.tracks.some(track => track.id === id)) throw new Error('This song is already in the playlist')
    const file = `/music/island/${id}.mp3`
    await mkdir(musicDir, { recursive: true })
    await copyFile(input, join(musicDir, `${id}.mp3`))
    manifest.tracks.push({ id, title, artist, file, seconds: Math.round(Number(meta.format?.duration) || 0) })
    if (args.includes('--opening')) manifest.opening = id
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
    console.log(`Added ${title}${artist ? ` by ${artist}` : ''} (${id})${args.includes('--opening') ? ' as opening track' : ''}`)
  }
  summary(manifest)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}

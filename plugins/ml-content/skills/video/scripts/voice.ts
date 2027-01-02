#!/usr/bin/env bun
// Speaks a filmed video. `studio render --voice` hands this script the recording's timeline as JSON
// on stdin; it answers with sound for each line, and the timeline held long enough to hear it.
// `voice.ts sample <folder>` makes one clip to judge the voice by. The voice comes from agent-config
// (content-video, declared in ../agent-config.json), and the provider's key arrives on fd 3.

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { ffmpeg } from './toolchain.mjs'

const NAME = 'content-video'
const SKILL_DIR = resolve(import.meta.dir, '..')
export const RATE = 48_000 // samples a second of the decoded clips: 16-bit mono

const LEAD = 0.25 // the caption is up before its line starts
const TAIL = 0.35 // and stays a moment after it ends
const CARD_FADE = 0.5 // stage.html fades a card for this long

// ---------------------------------------------------------------- the timeline

type Timed = { t: number }
type Caption = Timed & { text: string; chapter?: string }
export type Timeline = {
  duration: number
  captions: Caption[]
  scenes: Timed[]
  frames: Timed[]
  moves: Timed[]
  focus: Timed[]
  cuts: number[]
  clicks: number[]
}

/**
 * The timeline with each caption up for at least `needs[i]` seconds. The picture a caption ends on is
 * held and everything after it moves later, so a longer line never needs another filming.
 */
export function hold<T extends Timeline>(log: T, needs: number[]): { log: T; held: number[] } {
  // A scene starts a moment before its first caption, so the held picture ends at the scene.
  const ends = log.captions.map((cap, i) => {
    const next = log.captions[i + 1]
    if (!next) return log.duration
    return log.scenes.find(scene => scene.t > cap.t && scene.t <= next.t)?.t ?? next.t
  })
  const held = log.captions.map((cap, i) => Math.max(0, (needs[i] ?? 0) - (ends[i]! - cap.t)))
  const later = (t: number) => t + held.reduce((sum, extra, i) => (t >= ends[i]! ? sum + extra : sum), 0)
  const shift = <E extends Timed>(list: E[]) => list.map(one => ({ ...one, t: later(one.t) }))
  return {
    held,
    log: {
      ...log,
      duration: later(log.duration),
      captions: shift(log.captions),
      scenes: shift(log.scenes),
      frames: shift(log.frames),
      moves: shift(log.moves),
      focus: shift(log.focus),
      cuts: log.cuts.map(later),
      clicks: log.clicks.map(later),
    },
  }
}

type Spoken = string | false | undefined
type Card = { title: string; seconds?: number; spoken?: Spoken } | undefined
type Asked = { log: Timeline; intro?: Card; outro?: Card; spoken?: Record<string, Spoken>; dir: string }
type Clip = { pcm: string; seconds: number }
type Cue = { part: 'intro' | 'film' | 'outro'; t: number; pcm: string }

/** What is said over a caption or card: the storyboard's own words for it, else what it shows. */
const words = (spoken: Spoken, shown: string) => (spoken === false ? '' : (spoken ?? shown).trim())

async function narrate(asked: Asked) {
  const { intro, outro, spoken = {} } = asked
  const notes = Object.keys(spoken)
    .filter(text => !asked.log.captions.some(cap => cap.text === text))
    .map(text => `"spoken" has words for "${text}", which is not a caption in this recording.`)
  const lines = asked.log.captions.map(cap => words(spoken[cap.text], cap.text))
  const opening = intro ? words(intro.spoken, intro.title) : ''
  const closing = outro ? words(outro.spoken, outro.title) : ''

  const clips = await speak([opening, ...lines, closing], asked.dir)
  const clipOf = (line: string) => clips.get(line)
  const { log, held } = hold(asked.log, lines.map(line => (clipOf(line) ? LEAD + clipOf(line)!.seconds + TAIL : 0)))
  held.forEach((extra, i) => {
    if (extra > 2) notes.push(`"${log.captions[i]!.text}" holds a still picture for ${extra.toFixed(1)} s while its line is spoken: shorten the line.`)
  })

  const cues: Cue[] = []
  const cue = (part: Cue['part'], t: number, line: string) => {
    const clip = clipOf(line)
    if (clip) cues.push({ part, t, pcm: clip.pcm })
  }
  cue('intro', LEAD, opening)
  log.captions.forEach((cap, i) => cue('film', cap.t + LEAD, lines[i]!))
  cue('outro', LEAD, closing)
  const seconds = (card: Card, line: string) => Math.max(card?.seconds ?? 3.5, clipOf(line) ? LEAD + clipOf(line)!.seconds + TAIL + CARD_FADE : 0)
  return { log, cues, notes, introSeconds: seconds(intro, opening), outroSeconds: seconds(outro, closing) }
}

// ---------------------------------------------------------------- the voice

type Endpoint = { url?: string; model?: string; voice?: string }
type Config = {
  voice?: { provider?: string }
  fishAudio?: Endpoint
  openrouter?: Endpoint
  kokoro?: Endpoint
  selfHosted?: Endpoint
  say?: { voice?: string }
}
type Request = { url: string; headers: Record<string, string>; body: Record<string, string>; textField: string }
type Voice = { name: string; secret?: string; request?: Request; sayVoice?: string }

const openAiShaped = (url: string, at: Endpoint): Request => ({
  url,
  headers: {},
  body: { model: at.model ?? '', response_format: 'mp3', ...(at.voice ? { voice: at.voice } : {}) },
  textField: 'input',
})

export function voiceOf(config: Config): Voice {
  const { fishAudio = {}, openrouter = {}, kokoro = {}, selfHosted = {}, say = {} } = config
  switch (config.voice?.provider) {
    case 'fish-audio':
      return {
        name: `Fish Audio ${fishAudio.model}`,
        secret: 'credentials.fishAudioKey',
        request: {
          url: 'https://api.fish.audio/v1/tts',
          headers: { model: fishAudio.model ?? '' },
          body: { format: 'mp3', latency: 'normal', ...(fishAudio.voice ? { reference_id: fishAudio.voice } : {}) },
          textField: 'text',
        },
      }
    case 'openrouter':
      return { name: `OpenRouter ${openrouter.model}`, secret: 'credentials.openrouterKey', request: openAiShaped('https://openrouter.ai/api/v1/audio/speech', openrouter) }
    case 'kokoro':
      return { name: 'Kokoro', request: openAiShaped(kokoro.url ?? '', { model: 'kokoro', voice: kokoro.voice }) }
    case 'self-hosted':
      return { name: `${selfHosted.model} (self-hosted)`, request: openAiShaped(selfHosted.url ?? '', selfHosted) }
    case 'say':
      return { name: 'macOS say', sayVoice: say.voice ?? '' }
    default:
      throw new Error(`No voice is set up: voice.provider is "${config.voice?.provider ?? 'unset'}". Choose one with /ml-agent-config:setup ${NAME}, or render without --voice.`)
  }
}

/** A decoded clip for each different line, made once and kept in `dir` for the next render. */
async function speak(lines: string[], dir: string): Promise<Map<string, Clip>> {
  const wanted = [...new Set(lines.filter(Boolean))]
  const clips = new Map<string, Clip>()
  if (!wanted.length) return clips
  const voice = voiceOf((await load()).config)
  mkdirSync(dir, { recursive: true })

  const files = new Map(wanted.map(line => [line, join(dir, `${new Bun.CryptoHasher('sha256').update(JSON.stringify([voice, line])).digest('hex').slice(0, 24)}.${voice.request ? 'mp3' : 'aiff'}`)]))
  const missing = wanted.filter(line => !existsSync(files.get(line)!))
  if (missing.length) {
    const key = voice.secret ? (await load(voice.secret)).secret : undefined
    for (const line of missing) await synthesize(voice, line, files.get(line)!, key)
  }
  console.error(`Voice: ${voice.name}, ${missing.length} new lines (${missing.join('').length} characters), ${wanted.length - missing.length} kept from before`)
  for (const line of wanted) clips.set(line, decode(files.get(line)!, line))
  return clips
}

async function synthesize(voice: Voice, line: string, file: string, key?: string) {
  const part = `${file}.part`
  if (voice.request) {
    const { url, headers, body, textField } = voice.request
    const answer = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers, ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ ...body, [textField]: line }),
      signal: AbortSignal.timeout(120_000),
    }).catch((error: Error) => {
      throw new Error(`${voice.name} is not answering at ${url}: ${error.message}`)
    })
    if (!answer.ok) throw new Error(`${voice.name} answered ${answer.status}: ${(await answer.text()).slice(0, 300)}`)
    writeFileSync(part, Buffer.from(await answer.arrayBuffer()))
  } else {
    if (process.platform !== 'darwin') throw new Error('voice.provider is "say", which only macOS has. Choose another provider.')
    const ran = spawnSync('say', [...(voice.sayVoice ? ['-v', voice.sayVoice] : []), '--file-format=AIFF', '-o', part, '-f', '-'], { input: line, encoding: 'utf8' })
    if (ran.status !== 0) throw new Error(`say failed: ${ran.stderr?.trim() || ran.error?.message}`)
  }
  renameSync(part, file)
}

// Silence at either end would hold the picture for nothing.
const TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB'

function decode(file: string, line: string): Clip {
  const pcm = file.replace(/\.\w+$/, '.pcm')
  const ran = spawnSync(ffmpeg(), ['-y', '-loglevel', 'error', '-i', file, '-af', `${TRIM},areverse,${TRIM},areverse`, '-f', 's16le', '-ac', '1', '-ar', String(RATE), pcm], { encoding: 'utf8' })
  const bytes = ran.status === 0 ? readFileSync(pcm).length : 0
  if (!bytes) {
    rmSync(file, { force: true }) // so the next render asks again
    throw new Error(`The voice answered "${line}" with no usable sound. ${ran.stderr?.trim() ?? ''}`)
  }
  return { pcm, seconds: bytes / 2 / RATE }
}

// ---------------------------------------------------------------- agent-config

/** The CLI, found as working-actions.md says: AGENT_CONFIG_ROOT, PATH, then the plugin caches. */
function agentConfig(): string {
  if (process.env.AGENT_CONFIG_ROOT) return join(process.env.AGENT_CONFIG_ROOT, 'bin', 'agent-config')
  const onPath = Bun.which('agent-config')
  if (onPath) return onPath
  for (const home of [process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), process.env.CODEX_HOME || join(homedir(), '.codex')]) {
    const cache = join(home, 'plugins', 'cache')
    if (!existsSync(cache)) continue
    const found = [...new Bun.Glob('*/ml-agent-config/*/bin/agent-config').scanSync({ cwd: cache, onlyFiles: false })]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .pop()
    if (found) return join(cache, found)
  }
  throw new Error('The voice is set through agent-config, which is not installed: /plugin install ml-agent-config@max-skills')
}

async function load(secret?: string): Promise<{ config: Config; secret?: string }> {
  const args = ['load', NAME, '--from', SKILL_DIR, ...(secret ? ['--secrets', secret] : [])]
  const child = spawn(agentConfig(), args, { stdio: ['ignore', 'pipe', 'pipe', 'pipe'] })
  const read = async (stream: unknown) => {
    let text = ''
    for await (const piece of stream as AsyncIterable<Buffer>) text += piece
    return text
  }
  const [out, said, secrets, code] = await Promise.all([
    read(child.stdout),
    read(child.stderr),
    read(child.stdio[3]),
    new Promise<number>((done, fail) => child.on('error', fail).on('close', exit => done(exit ?? 1))),
  ])
  if (code !== 0) throw new Error(said.trim() || `agent-config load exited ${code}`)
  return { config: JSON.parse(out).config, secret: secret && JSON.parse(secrets)[secret] }
}

if (import.meta.main) {
  try {
    const [command, folder] = process.argv.slice(2)
    if (command === 'sample') {
      if (!folder) throw new Error('voice.ts sample <folder>')
      const [clip] = (await speak(['Hello. This is how I will sound in your next video.'], resolve(folder))).values()
      console.log(clip!.pcm.replace(/\.pcm$/, existsSync(clip!.pcm.replace(/\.pcm$/, '.mp3')) ? '.mp3' : '.aiff'))
    } else console.log(JSON.stringify(await narrate(JSON.parse(await Bun.stdin.text()))))
  } catch (error) {
    console.error((error as Error).message)
    process.exit(1)
  }
}

// Films a small page, then renders it spoken by a fake speech server, through the real agent-config.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { execFile, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { ffmpeg } from './toolchain.mjs'
import { hold, type Timeline } from './voice'

const PLUGINS = resolve(import.meta.dir, '../../../..')
const STUDIO = join(import.meta.dir, 'studio.mjs')
const CLIP = 3 // seconds of tone the fake voice answers every line with
let dir = '', asked: { input: string; voice?: string }[] = [], server: ReturnType<typeof Bun.serve>
let broken = false

const cards = `intro: { title: "Counter", seconds: 1.5 }, outro: { title: "Try it", sub: "acme.com", seconds: 1.5, spoken: false }`
const board = (extra = '') => `export default {
  name: "demo", brand: { name: "Demo", colors: { bg: "#101014", fg: "#fff", muted: "#aaa", accent: "#e11d48" } },
  ${cards}, ${extra}
  async run(s) {
    await s.page.goto("data:text/html,<button style='margin:80px;padding:20px' onclick='this.textContent=++n'>0</button><script>n=0</script>");
    await s.scene("Count", "Click to count.", async () => { await s.click(s.page.getByRole("button")); });
    await s.scene("Again", "Count again.", async () => { await s.click(s.page.getByRole("button")); });
  } };`

const env = () => ({
  ...process.env, HOME: dir, CLAUDE_CONFIG_DIR: join(dir, '.claude'), AGENT_CONFIG_ROOT: join(PLUGINS, 'ml-agent-config'),
  ML_CONTENT_CACHE: process.env.ML_CONTENT_CACHE || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'ml-content'),
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), process.platform === 'darwin' ? 'Library/Caches' : '.cache', 'ms-playwright'),
})
const studio = (...args: string[]) => promisify(execFile)('node', [STUDIO, ...args], { cwd: dir, env: env() })
const video = () => join(dir, 'demo-landscape.mp4')
const sound = (from: number, length: number) => {
  const said = spawnSync(ffmpeg(), ['-ss', String(from), '-t', String(length), '-i', video(), '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  return Number(/mean_volume: (-?[\d.]+|-inf) dB/.exec(said)?.[1]?.replace('-inf', '-Infinity'))
}
const length = () => {
  const [, m, s] = /Duration: \d+:(\d+):([\d.]+)/.exec(spawnSync(ffmpeg(), ['-i', video()], { encoding: 'utf8' }).stderr)!
  return Number(m) * 60 + Number(s)
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ml-content-voice-'))
  const tone = join(dir, 'tone.mp3')
  spawnSync(ffmpeg(), ['-f', 'lavfi', '-i', `sine=frequency=300:duration=${CLIP}`, tone])
  spawnSync(ffmpeg(), ['-f', 'lavfi', '-i', 'sine=frequency=900:duration=3', join(dir, 'music.mp3')])
  server = Bun.serve({
    port: 0,
    async fetch(request) {
      asked.push((await request.json()) as { input: string })
      return broken ? new Response('out of credit', { status: 402 }) : new Response(readFileSync(tone))
    },
  })
  const config = join(dir, '.agents/config/content-video')
  mkdirSync(config, { recursive: true })
  writeFileSync(join(config, 'config.json'), JSON.stringify({
    schemaVersion: 1, voice: { provider: 'self-hosted' }, selfHosted: { url: `http://127.0.0.1:${server.port}/v1/audio/speech`, model: 'fake', voice: 'ann' },
  }))
  writeFileSync(join(dir, 'storyboard.mjs'), board())
  await studio('record', 'storyboard.mjs')
}, 60_000)
afterAll(() => {
  server?.stop(true)
  rmSync(dir, { recursive: true, force: true })
})

test('render --voice speaks captions and cards, and keeps the clips for the next render', async () => {
  const { stderr } = await studio('render', 'storyboard.mjs', '--voice')
  expect(stderr).toContain('3 new lines')
  expect(asked.map(one => one.input)).toEqual(['Counter', 'Click to count.', 'Count again.'])
  expect(asked[0]!.voice).toBe('ann')
  // The intro stretches to its line, each caption to its own, and the unspoken outro keeps its 1.5 s.
  const need = 0.25 + CLIP + 0.35, intro = need + 0.5
  const filmed = JSON.parse(readFileSync(join(dir, 'out/landscape/timeline.json'), 'utf8')) as Timeline
  const film = hold(filmed, [need, need]).log.duration
  expect(film).toBeGreaterThanOrEqual(2 * need - 0.01)
  expect(Math.abs(length() - (intro - 0.5 + film + 1.5 - 0.5))).toBeLessThan(0.4)
  expect(sound(1, 2)).toBeGreaterThan(-30)
  expect(sound(length() - 0.8, 0.7)).toBeLessThan(-60)

  asked = []
  writeFileSync(join(dir, 'storyboard.mjs'), board(`spoken: { "Count again.": "And once more.", "Gone.": "x" },`))
  const { stdout } = await studio('render', 'storyboard.mjs', '--voice', '--music', 'music.mp3')
  expect(asked.map(one => one.input)).toEqual(['And once more.'])
  expect(stdout).toContain('"Gone.", which is not a caption')
  expect(sound(length() - 1.2, 0.5)).toBeGreaterThan(-60) // music plays on where nobody speaks
}, 120_000)

test('without --voice nothing is asked of the voice', async () => {
  asked = []
  await studio('render', 'storyboard.mjs')
  expect(asked).toEqual([])
  expect(sound(0, 3)).toBeLessThan(-80)
}, 60_000)

test('a refused request stops the render and says why', async () => {
  broken = true
  writeFileSync(join(dir, 'storyboard.mjs'), board(`spoken: { "Count again.": "New words." },`))
  const failed = await studio('render', 'storyboard.mjs', '--voice').then(() => undefined, error => error as { stderr: string })
  broken = false
  expect(failed?.stderr).toContain('answered 402: out of credit')
}, 60_000)

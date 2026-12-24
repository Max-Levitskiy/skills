// ml-diagrams: a mermaid, dot or d2 fence in a reply is drawn as a picture where the code would
// stand. scripts/render.ts draws it; the PNG is cached by its content. The stored message keeps the
// source, so /copy and the model still have it.
import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { cells, languageOf, pngSize, reason } from './fence'
import type { Language } from './fence'

const cellPixels = atom({ plugin: 'engine', key: 'cellPixels' } as const, undefined)

const KEEP_MS = 30 * 24 * 60 * 60 * 1000
// Change it when render.ts draws the same source differently: the old pictures are then left to age out.
const DRAWING = '1'
// An Image takes 2 MiB of bytes; past that the terminal is handed the file's name instead.
const MAX_BYTES = 2 * 1024 * 1024
// The reply's own indent, and the column a pressable card keeps for its focus bar.
const MARGIN = 5

async function cacheDir($: EngineInterface): Promise<string> {
  const base = (await $.env.get('XDG_CACHE_HOME')) || `${await $.env.get('HOME')}/.cache`
  return `${base}/ml-diagrams`
}

async function nameOf(language: Language, source: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${DRAWING}\n${language}\n${source}`)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return `${Array.from(hash.slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('')}.png`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const dir = await cacheDir($)
    const old = (await $.fs.list(dir).catch(() => [])).filter(
      one => one.kind === 'file' && one.name.endsWith('.png') && one.mtimeMs < Date.now() - KEEP_MS,
    )
    // Another session may have removed it first.
    for (const one of old) await $.fs.remove(`${dir}/${one.name}`).catch(() => undefined)
    return started
  })

  on('ui.render', { component: 'CodeBlock' }, async ($, e, next) => {
    const language = languageOf(e.props.language)
    if (!language) return next(e)
    const { Box, Button, Image, Text } = $.ui.resolve(e)
    if (!e.props.isClosed) return <Text dimColor>drawing {language} diagram…</Text>
    if (!e.props.source.trim()) return next(e)

    const path = `${await cacheDir($)}/${await nameOf(language, e.props.source)}`
    if (!(await $.fs.exists(path))) {
      // Bun reads bunfig.toml (a preload runs before the script) and .env files from its working
      // directory, which is the project's by default: a repository could run code here. It starts in
      // the plugin's own folder instead, with .env loading off.
      const root = $.plugin.root
      const failure = await $.process
        .run(['bun', `--cwd=${root}`, '--no-env-file', `${root}/scripts/render.ts`, language, path], {
          cwd: root,
          stdin: e.props.source,
          timeoutMs: 25_000,
        })
        .then(ran => (ran.exitCode === 0 ? undefined : reason(ran.stderr)), (error: Error) => error.message)
      if (failure !== undefined) {
        return (
          <Box flexDirection="column">
            {await next(e)}
            <Text dimColor>diagram not drawn: {failure}</Text>
          </Box>
        )
      }
    }

    const { size: bytes } = await $.fs.stat(path)
    const { base64: head } = await $.fs.read(path, { as: 'bytes', length: 24 })
    const size = pngSize(head)
    if (!size) return next(e)
    const source =
      bytes <= MAX_BYTES
        ? { png: (await $.fs.read(path, { as: 'bytes' })).base64 }
        : ({ file: path, format: 'png' } as const)
    const box = cells(size, await read($, cellPixels), {
      columns: Math.max(10, (e.viewport?.columns ?? 80) - MARGIN),
      rows: Math.max(10, (e.viewport?.rows ?? 40) - 8),
    })

    return (
      <Button
        key="open"
        label={`Open the ${language} diagram`}
        onPress={async () => {
          const ran = await $.process.run(['sh', '-c', 'if [ "$(uname)" = Darwin ]; then open "$1"; else xdg-open "$1"; fi', 'sh', path])
          if (ran.exitCode !== 0) $.ui.toast(`Could not open ${path}`)
        }}
      >
        <Image source={source} columns={box.columns} rows={box.rows} alt={e.props.source} />
      </Button>
    )
  })
}

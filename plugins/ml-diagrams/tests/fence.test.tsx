import { expect, mock, test } from 'claude-code/testing'

import { cells, languageOf, reason } from '../hooks/fence'

// A blank PNG, 720 by 360.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAtAAAAFoAQAAAABWXfG0AAAAi0lEQVR42u3MMQ0AAAwDoPo33apYsgMEkJ6JWq1Wq9VqtVqtVqvVarVarVar1Wq1Wq1Wq9VqtVqtVqvVarVarVar1Wq1Wq1Wq9VqtVqtVqvVarVarVar1Wq1Wq1Wq9VqtVqtVqvVarVarVar1Wq1Wq1Wq9VqtVqtVqvVarVarVar1Wq1Wq1Wq9Xf6wH5vBjTGS7ZmQAAAABJRU5ErkJggg=='

type On = Parameters<typeof mock.env>[0]

// A disk holding what render.ts drew, and the engine's own code block beneath the mod.
function machine(on: On, options: { stderr?: string; size?: number } = {}) {
  mock.env(on, { HOME: '/Users/test' })
  const drawn = new Set<string>()
  const runs: { argv: readonly string[]; cwd?: string }[] = []
  on('fs.exists', ($, e) => ({ value: drawn.has(e.path) }))
  on('fs.stat', () => ({ value: { kind: 'file', size: options.size ?? 24, mtimeMs: 0, isLink: false, version: 1 } }) as never)
  on('fs.read', () => ({ value: { base64: PNG } }) as never)
  on('process.run', ($, e) => {
    runs.push({ argv: e.argv, cwd: e.init?.cwd } as never)
    if (options.stderr !== undefined) return { value: { exitCode: 1, stdout: '', stderr: options.stderr } } as never
    if (e.argv[0] === 'bun') drawn.add(e.argv.at(-1)!)
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  on('ui.render', { component: 'CodeBlock' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>code: {e.props.source}</Text>
  })
  return runs
}

const block = (language: string, source = 'a->b', isClosed = true) =>
  ({ plugin: 'ml-diagrams', surface: 'terminal', component: 'CodeBlock', requestId: 'one', viewport: { columns: 100, rows: 50 }, props: { language, source, isClosed } }) as never

test('a diagram fence is drawn as a picture, once, and a press opens it', async ($, on) => {
  const runs = machine(on)
  const ui = await $.ui.mount(block('dot'))
  const image = await ui.find({ type: 'Image' })
  expect(image?.props).toMatchObject({ rows: 10, columns: 40, alt: 'a->b', source: { png: PNG } })
  expect(runs).toHaveLength(1)
  expect(runs[0]!.argv.at(-2)).toBe('dot')

  await ui.press({ key: 'open' })
  expect(runs[1]!.argv.at(-1)).toBe(runs[0]!.argv.at(-1))
  await ui.unmount()

  const again = await $.ui.mount(block('dot'))
  expect(await again.find({ type: 'Image' })).toBeDefined()
  expect(runs).toHaveLength(2)
})

test("bun starts in the plugin's folder with .env loading off, never in the project's", async ($, on) => {
  const runs = machine(on)
  await (await $.ui.mount(block('d2'))).find({ type: 'Image' })
  const root = runs[0]!.cwd!
  expect(root).toMatch(/ml-diagrams$/)
  expect(runs[0]!.argv.slice(0, 4)).toEqual(['bun', `--cwd=${root}`, '--no-env-file', `${root}/scripts/render.ts`])
})

test('a picture past what an Image holds is handed over by its name', async ($, on) => {
  const runs = machine(on, { size: 3 * 1024 * 1024 })
  const ui = await $.ui.mount(block('mermaid'))
  expect((await ui.find({ type: 'Image' }))?.props).toMatchObject({ source: { file: runs[0]!.argv.at(-1), format: 'png' } })
})

test('a diagram that does not parse keeps its source, with the reason under it', async ($, on) => {
  machine(on, { stderr: '\nError: syntax error in line 2\n    at stack (file.js:1)\n' })
  const ui = await $.ui.mount(block('dot', 'digraph{'))
  expect(await ui.find({ type: 'Text', text: /code: digraph/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /not drawn: Error: syntax error in line 2$/ })).toBeDefined()
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
})

test('any other fence is left to Claude Code, and an open one runs nothing', async ($, on) => {
  const runs = machine(on)
  const other = await $.ui.mount(block('ts'))
  expect(await other.find({ type: 'Text', text: /code: a->b/ })).toBeDefined()
  await other.unmount()
  const open = await $.ui.mount(block('mermaid', '', false))
  expect(await open.find({ type: 'Text', text: /drawing mermaid/ })).toBeDefined()
  expect(runs).toHaveLength(0)
})

test('a picture keeps its shape and never outgrows the room', () => {
  const cell = { width: 10, height: 20 }
  expect(cells({ width: 720, height: 360 }, cell, { columns: 100, rows: 50 })).toEqual({ columns: 40, rows: 10 })
  expect(cells({ width: 7200, height: 3600 }, cell, { columns: 100, rows: 50 })).toEqual({ columns: 100, rows: 25 })
  expect(cells({ width: 360, height: 36000 }, undefined, { columns: 100, rows: 50 })).toEqual({ columns: 1, rows: 50 })
})

test('fence names and error lines', () => {
  expect(languageOf('gv')).toBe('dot')
  expect(languageOf('constructor')).toBeUndefined()
  expect(reason('mmdc is not installed (npm install)')).toBe('mmdc is not installed (npm install)')
  expect(reason('')).toBe('it drew nothing')
})

import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { hold, voiceOf } from './voice'

const PLUGINS = resolve(import.meta.dir, '../../../..')

test('a line longer than its caption holds the picture and moves the rest later', () => {
  const at = (...times: number[]) => times.map(t => ({ t }))
  const { log, held } = hold(
    {
      duration: 9,
      // The second scene starts just before its caption, as record.mjs logs it.
      captions: [{ t: 0, text: 'a' }, { t: 2, text: 'b' }, { t: 5.01, text: 'c' }],
      scenes: at(0, 5), frames: at(0, 1.9, 2.1, 5, 5.2), moves: at(4.9, 5), focus: at(0, 5), cuts: [0, 5], clicks: [1, 6],
    },
    [3, 1, 6],
  )
  expect(held[0]).toBeCloseTo(1)
  expect(held[1]).toBe(0)
  expect(held[2]).toBeCloseTo(2.01)
  expect(log.captions.map(cap => cap.t)).toEqual([0, 3, 6.01])
  expect(log.frames.map(one => one.t)).toEqual([0, 1.9, 3.1, 6, 6.2])
  expect(log.scenes.map(one => one.t)).toEqual([0, 6])
  expect(log.focus.map(one => one.t)).toEqual([0, 6])
  expect(log.cuts).toEqual([0, 6])
  expect(log.clicks).toEqual([1, 7])
  expect(log.duration).toBeCloseTo(12.01)
})

test('a held second-scene caption keeps the old picture until its line is done', () => {
  const { log } = hold(
    { duration: 6, captions: [{ t: 0, text: 'a' }, { t: 3.02, text: 'b' }], scenes: [{ t: 0 }, { t: 3 }], frames: [{ t: 0 }, { t: 3 }], moves: [], focus: [], cuts: [0, 3], clicks: [] },
    [5, 0],
  )
  expect(log.frames[1]!.t).toBeCloseTo(5)
  expect(log.captions[1]!.t).toBeCloseTo(5.02)
})

test('no provider is an error that says what to do', () => {
  expect(() => voiceOf({ voice: { provider: 'none' } })).toThrow(/ml-agent-config:setup content-video/)
})

test('the voice lists and provider keys are ml-voice’s own', async () => {
  for (const file of ['voices.ts', 'matching.ts'])
    expect(readFileSync(join(import.meta.dir, file), 'utf8')).toBe(readFileSync(join(PLUGINS, 'ml-voice/scripts', file), 'utf8'))
  const groups = async (path: string) => (await Bun.file(path).json()).schema.groups
  expect(await groups(join(import.meta.dir, '../agent-config.json'))).toEqual(await groups(join(PLUGINS, 'ml-voice/agent-config.json')))
})

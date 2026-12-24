// What a fence is drawn with, and how many cells its picture takes. Nothing here calls the engine.

export type Language = 'mermaid' | 'dot' | 'd2'

const NAMES: Record<string, Language> = { mermaid: 'mermaid', mmd: 'mermaid', dot: 'dot', graphviz: 'dot', gv: 'dot', d2: 'd2' }

export function languageOf(fence: string): Language | undefined {
  return Object.hasOwn(NAMES, fence) ? NAMES[fence] : undefined
}

export type Size = { width: number; height: number }

/** A PNG's size from its header: the IHDR chunk is always first. */
export function pngSize(base64: string): Size | undefined {
  const head = Uint8Array.from(atob(base64.slice(0, 32)), char => char.charCodeAt(0))
  if (head.length < 24 || head[1] !== 0x50 || head[2] !== 0x4e || head[3] !== 0x47) return undefined
  const view = new DataView(head.buffer)
  const size = { width: view.getUint32(16), height: view.getUint32(20) }
  return size.width > 0 && size.height > 0 ? size : undefined
}

// render.ts draws at twice the natural size, where a line of text is about 18 pixels: at this many
// pixels a row, a diagram's labels come out near the size of the words around it.
const PIXELS_PER_ROW = 36

/** The box of cells for a picture: labels at text size, shrunk to fit, never stretched. */
export function cells(picture: Size, cell: Size | undefined, room: { columns: number; rows: number }) {
  // A cell is about twice as tall as wide where the terminal does not say.
  const cellAspect = cell && cell.width > 0 && cell.height > 0 ? cell.height / cell.width : 2
  const rows = picture.height / PIXELS_PER_ROW
  const columns = (picture.width / PIXELS_PER_ROW) * cellAspect
  // 255 is the most an Image takes either way.
  const shrink = Math.min(1, Math.min(room.columns, 255) / columns, Math.min(room.rows, 255) / rows)
  return { columns: Math.max(1, Math.round(columns * shrink)), rows: Math.max(1, Math.round(rows * shrink)) }
}

/** The line of a renderer's stderr that says what is wrong, without a stack trace. */
export function reason(stderr: string): string {
  const lines = stderr.split('\n').map(line => line.trim()).filter(Boolean)
  return (lines.find(line => /error|err:|not installed/i.test(line)) ?? lines[0] ?? 'it drew nothing').slice(0, 160)
}

#!/usr/bin/env bun
// Draw one diagram, read from stdin, as a PNG at twice its natural size.
//
//   bun render.ts <mermaid|dot|d2> <out.png>
//
// A fence is drawn unasked, and its text can come from a page or file the agent read, so no
// renderer may fetch: an image URL in a diagram would send data out as it is drawn. mmdc's browser
// gets a dead proxy (puppeteer.json); d2 leaves links alone with --bundle=false, and rsvg-convert
// and dot load nothing remote.
//
// Exit 0 with the PNG written; 2 for an unknown language; 127 when a renderer is missing; otherwise
// the renderer's own code, its stderr passed on.

import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const INSTALL = {
  mmdc: "npm install -g @mermaid-js/mermaid-cli",
  dot: "brew install graphviz",
  d2: "brew install d2",
  "rsvg-convert": "brew install librsvg",
};
type Tool = keyof typeof INSTALL;

class Failure extends Error {
  constructor(message: string, readonly code: number) {
    super(message);
  }
}

function need(...tools: Tool[]) {
  for (const tool of tools) if (!Bun.which(tool)) throw new Failure(`${tool} is not installed (${INSTALL[tool]})`, 127);
}

function run(argv: string[], stdin?: Uint8Array) {
  const ran = Bun.spawnSync(argv, { stdin: stdin ?? "ignore", stdout: "pipe", stderr: "pipe" });
  if (ran.exitCode !== 0) throw new Failure(`${ran.stderr.toString()}${ran.stdout.toString()}`.trim(), ran.exitCode || 1);
}

function draw(language: string, source: Uint8Array, dir: string): string {
  const png = join(dir, "out.png");
  if (language === "mermaid") {
    need("mmdc");
    run(["mmdc", "-q", "-p", join(import.meta.dir, "puppeteer.json"), "-b", "white", "-s", "2", "-i", "-", "-o", png], source);
  } else if (language === "dot") {
    need("dot");
    const font = ["-Gfontname=Helvetica", "-Nfontname=Helvetica", "-Efontname=Helvetica"];
    run(["dot", "-Tpng", "-Gdpi=144", "-Gpad=0.15", ...font, "-o", png], source);
  } else {
    need("d2", "rsvg-convert");
    const svg = join(dir, "out.svg");
    run(["d2", "--bundle=false", "--pad", "16", "--timeout", "20", "-", svg], source);
    run(["rsvg-convert", "-z", "2", "-b", "white", "-o", png, svg]);
  }
  return png;
}

async function main(): Promise<number> {
  const [language, out] = process.argv.slice(2);
  if (!language || !out) throw new Failure("usage: render.ts <mermaid|dot|d2> <out.png>", 2);
  if (!["mermaid", "dot", "d2"].includes(language)) throw new Failure(`unknown diagram language: ${language}`, 2);
  const source = new Uint8Array(await Bun.stdin.arrayBuffer());

  mkdirSync(dirname(out), { recursive: true });
  // Beside the output, so the last step is a rename and a reader never sees half a file.
  const dir = mkdtempSync(join(dirname(out), ".draw-"));
  try {
    const png = draw(language, source, dir);
    if ((statSync(png, { throwIfNoEntry: false })?.size ?? 0) === 0) throw new Failure(`${language} drew nothing`, 1);
    renameSync(png, out);
    return 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  if (!(error instanceof Failure)) throw error;
  console.error(error.message);
  process.exitCode = error.code;
}

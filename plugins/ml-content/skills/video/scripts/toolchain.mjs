// Finds Playwright and ffmpeg: the current project or PATH first, then a private cache filled by `setup`.
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CACHE = process.env.ML_CONTENT_CACHE || join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "ml-content");

export function setup() {
  mkdirSync(CACHE, { recursive: true });
  const manifest = join(CACHE, "package.json");
  if (!existsSync(manifest)) writeFileSync(manifest, '{"private":true}');
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: CACHE, stdio: ["ignore", "ignore", "inherit"] });
  run("npm", ["install", "--no-audit", "--no-fund", "playwright", ...(systemFfmpeg() ? [] : ["@ffmpeg-installer/ffmpeg"])]);
  run("npx", ["playwright", "install", "chromium"]);
}

export function chromium() {
  const roots = [join(CACHE, "package.json"), join(process.cwd(), "package.json")];
  for (const root of roots) {
    for (const name of ["playwright", "@playwright/test"]) {
      try {
        const found = createRequire(root)(name).chromium;
        if (existsSync(found.executablePath())) return found;
      } catch {}
    }
  }
  throw new Error("Playwright with a Chromium build was not found. Run: node studio.mjs setup");
}

const systemFfmpeg = () => spawnSync("ffmpeg", ["-version"]).status === 0;

export function ffmpeg() {
  if (systemFfmpeg()) return "ffmpeg";
  try {
    const { path } = createRequire(join(CACHE, "package.json"))("@ffmpeg-installer/ffmpeg");
    if (existsSync(path)) return path;
  } catch {}
  throw new Error("ffmpeg was not found. Run: node studio.mjs setup");
}

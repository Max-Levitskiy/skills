#!/usr/bin/env node
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium, setup } from "./toolchain.mjs";
import { record } from "./record.mjs";
import { render } from "./render.mjs";

export const FORMATS = {
  landscape: { name: "landscape", size: [1920, 1080], viewport: [1280, 720], window: { x: 192, y: 40, width: 1536 } },
  square: { name: "square", size: [1080, 1080], viewport: [960, 720], window: { x: 50, y: 50, width: 980 } },
  vertical: { name: "vertical", size: [1080, 1920], viewport: [450, 580], touch: true, window: { x: 90, y: 470, width: 900 } },
};

const USAGE = `node studio.mjs <command>
  setup                              install Playwright, Chromium and ffmpeg into a private cache
  login <url> <state.json>           open a browser, sign in by hand, close it: the session is saved
  look <url> [folder]                screenshot a page as filmed, list its controls, fonts and colours
  rehearse <storyboard.mjs>          run every scene quickly, save review stills
  record <storyboard.mjs>            film it
  render <storyboard.mjs>            compose the last recording into <name>-<format>.mp4 and review stills
Options: --format landscape|square|vertical (default landscape)   --music <file> (render)   --voice (render: speak it, needs Bun)
         --state <state.json> (look)`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { format: { type: "string", default: "landscape" }, music: { type: "string" }, voice: { type: "boolean" }, state: { type: "string" }, help: { type: "boolean", short: "h" } },
});
const [command, file, target] = positionals;

async function main() {
  if (values.help || !command) return console.log(USAGE);
  if (command === "setup") { setup(); return console.log("Ready."); }
  if (command === "login") {
    if (!file || !target) throw new Error(USAGE);
    const browser = await chromium().launch({ headless: false });
    const context = await browser.newContext();
    const page = await context.newPage();
    mkdirSync(dirname(resolve(target)), { recursive: true });
    await page.goto(file);
    // The session is gone once the window closes, so keep the newest copy while it is open.
    while (!page.isClosed()) {
      await context.storageState({ path: target }).then(() => chmodSync(target, 0o600)).catch(() => {});
      await new Promise((done) => setTimeout(done, 1000));
    }
    await browser.close();
    return console.log(`Session saved to ${target}`);
  }
  const format = FORMATS[values.format];
  if (command === "look" && file && format) return look(file, format, resolve(target || "."));
  if (!["rehearse", "record", "render"].includes(command) || !file || !format) throw new Error(USAGE);
  const path = resolve(file);
  if (!existsSync(path)) throw new Error(`No storyboard at ${path}`);
  const root = dirname(path), cwd = process.cwd();
  process.chdir(root);
  const board = (await import(pathToFileURL(path))).default;
  const dir = join(root, "out", command === "rehearse" ? `rehearsal-${format.name}` : format.name);
  if (command === "render") return render(board, format, dir, { root, music: values.music, voice: values.voice, cwd });
  const log = await record(board, format, dir, { rehearse: command === "rehearse" });
  if (log.rehearsal) await render(board, format, dir, { root });
  console.log(`${command === "rehearse" ? "Rehearsed" : "Filmed"} ${log.scenes.length} scenes, ${log.captions.length} captions, ${log.duration.toFixed(1)} s in ${dir}`);
}

async function look(url, format, folder) {
  const [width, height] = format.viewport;
  const browser = await chromium().launch();
  try {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: !!format.touch, storageState: values.state });
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    mkdirSync(folder, { recursive: true });
    const base = join(folder, `look-${(new URL(url).pathname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home").slice(0, 60)}-${format.name}`);
    await page.screenshot({ path: `${base}.png` });
    writeFileSync(`${base}.yml`, await page.locator("body").ariaSnapshot());
    const brand = await page.evaluate(() => {
      const tally = (pick) => {
        const seen = new Map();
        for (const el of [...document.querySelectorAll("body, body *")].slice(0, 3000)) {
          const box = el.getBoundingClientRect(), value = box.width && box.height && pick(getComputedStyle(el), box);
          if (value && value !== "rgba(0, 0, 0, 0)") seen.set(value, (seen.get(value) || 0) + 1);
        }
        return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([value]) => value);
      };
      const logo = document.querySelector("header img, header svg, nav img, nav svg, [class*=logo i] img, [class*=logo i] svg");
      return {
        title: document.title, fonts: tally((s) => s.fontFamily), text: tally((s) => s.color), backgrounds: tally((s) => s.backgroundColor),
        fontCss: [...document.querySelectorAll('link[rel=stylesheet][href*="font"]')].map((l) => l.href),
        logo: logo && (logo.src || logo.outerHTML.slice(0, 1500)),
      };
    });
    console.log(`${base}.png\n${base}.yml\n${JSON.stringify(brand, null, 1)}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error.message); process.exit(1); });

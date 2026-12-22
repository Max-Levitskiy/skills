import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, test } from "node:test";
import { ffmpeg } from "./toolchain.mjs";

const STUDIO = fileURLToPath(new URL("./studio.mjs", import.meta.url));
const run = (...args) => promisify(execFile)(process.execPath, [STUDIO, ...args]);
function workspace(t, source) {
  const dir = mkdtempSync(join(tmpdir(), "ml-video-")), board = join(dir, "storyboard.mjs");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(board, source);
  return { dir, board };
}

const html = (body) => "data:text/html," + encodeURIComponent(`<body style="margin:0;background:#fff;font:20px sans-serif">${body}`);
const storyboard = (scene) => `export default {
  name: "demo", brand: { name: "Demo", colors: { bg: "#101014", fg: "#fff", muted: "#aaa", accent: "#e11d48" } },
  intro: { title: "Counter", seconds: 1.5 }, outro: { title: "Try it", seconds: 1.5 }, hide: ["#banner"],
  async run(s) {
    await s.page.goto(${JSON.stringify(html('<p>SETUP'))});
    await s.page.waitForTimeout(1500);
    await s.page.goto(${JSON.stringify(html('<div id=banner>cookies</div><button style="margin:80px;padding:20px" onclick="this.textContent=++n">0</button><script>n=0</script>'))});
    ${scene}
  } };`;

describe("studio", { concurrency: true }, () => {
const counting = storyboard(`
    await s.scene("Count", "Click to count.", async () => {
      const b = s.page.getByRole("button");
      await s.focus(b); await s.click(b);
      await s.offCamera(() => s.page.waitForTimeout(3000));
      await s.click(b); await b.filter({ hasText: "2" }).waitFor();
      if (await s.page.locator("#banner").isVisible()) throw new Error("banner not hidden");
    });`);
for (const [format, size] of [["landscape", "1920x1080"], ["square", "1080x1080"], ["vertical", "1080x1920"]]) {
  test(`films only what is on camera and renders ${format}`, { timeout: 90_000 }, async (t) => {
    const { dir, board } = workspace(t, counting);
    await run("record", board, "--format", format);
    const log = JSON.parse(readFileSync(join(dir, "out", format, "timeline.json"), "utf8"));
    assert.ok(log.duration < 6, `setup or off-camera time was filmed: ${log.duration}`);
    assert.equal(log.clicks.length, 2);
    assert.equal(log.cuts.length, 2);
    const { stdout } = await run("render", board, "--format", format);
    assert.match(stdout, new RegExp(size));
    const video = join(dir, `demo-${format}.mp4`);
    let probe = ""; try { execFileSync(ffmpeg(), ["-i", video], { stdio: "pipe" }); } catch (e) { probe = e.stderr.toString(); }
    assert.match(probe, new RegExp(`Video: h264 .*${size}`)); assert.match(probe, /Audio: aac/);
    const [, m, s] = probe.match(/Duration: \d+:(\d+):([\d.]+)/);
    assert.ok(Math.abs(+m * 60 + +s - (log.duration + 2)) < 0.2, "cards and scenes should add up");
    assert.ok(existsSync(join(dir, "out", format, "review", "sheet-1.png")));
  });
}

test("a failure names its scene and leaves a screenshot", { timeout: 60_000 }, async (t) => {
  const { dir, board } = workspace(t, storyboard(`await s.scene("Broken", "Never works.", () => s.page.locator("#nope").click({ timeout: 500 }));`));
  await assert.rejects(run("rehearse", board), (e) => /Scene "Broken" failed/.test(e.stderr));
  assert.ok(existsSync(join(dir, "out", "rehearsal-landscape", "failure.png")));
});
});

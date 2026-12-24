// Plays a recording through assets/stage.html frame by frame and pipes the pictures to ffmpeg.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { cpus } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, ffmpeg } from "./toolchain.mjs";
import { readingTime } from "./record.mjs";

const FPS = 30;
const STAGE = fileURLToPath(new URL("../assets/stage.html", import.meta.url));

export async function render(board, format, dir, { root, music }) {
  const source = join(dir, "timeline.json");
  if (!existsSync(source)) throw new Error(`Nothing filmed for ${format.name}. Run: node studio.mjs record <storyboard> --format ${format.name}`);
  const log = JSON.parse(readFileSync(source, "utf8"));
  const asset = (path) => {
    if (!path || /^(https?|data|file):/.test(path)) return path;
    const full = resolve(root, path);
    if (!existsSync(full)) throw new Error(`Missing file: ${full}`);
    return pathToFileURL(full).href;
  };
  const card = (copy) => copy && { ...copy, art: asset(copy.artFor?.[format.name] ?? copy.art) };
  const starts = new Set(log.scenes.map((s) => s.t));
  const data = {
    ...log, format: format.name, size: format.size, window: format.window, base: pathToFileURL(dir + "/").href,
    focus: log.focus.map((f) => ({ ...f, hard: !f.box && starts.has(f.t) })),
    cutList: log.cuts.map((t) => ({ t })), clickList: log.clicks.map((t) => ({ t })),
    intro: card(board.intro), outro: card(board.outro),
    brand: { ...board.brand, logo: asset(board.brand.logo), fontCss: (board.brand.fontCss || []).map(asset) },
  };

  const browser = await chromium().launch({ args: ["--allow-file-access-from-files"] });
  try {
    const [width, height] = format.size;
    const open = async () => {
      const page = await browser.newPage({ viewport: { width, height } });
      await page.goto(pathToFileURL(STAGE).href);
      return { page, info: await page.evaluate((d) => window.init(d), data), sig: null, shot: null };
    };
    const stages = await Promise.all(Array.from({ length: log.rehearsal ? 1 : Math.min(4, Math.max(1, cpus().length >> 1)) }, open));
    const { start, total, notes } = stages[0].info;
    const count = Math.round(total * FPS);
    const picture = async (stage, time) => {
      const sig = await stage.page.evaluate((t) => window.seek(t), time);
      if (sig !== stage.sig) { stage.shot = await stage.page.screenshot({ type: "jpeg", quality: 94 }); stage.sig = sig; }
      return stage.shot;
    };

    const reviewed = () => review(browser, stages[0], picture, data, { start, total, dir, width, height });
    if (log.rehearsal) {
      console.log(`Review: ${(await reviewed()).join("  ")}`);
      for (const note of notes) console.log(`WARNING ${note}`);
      return;
    }

    const name = `${board.name}-${format.name}.mp4`, output = join(root, name);
    const sound = music
      ? ["-stream_loop", "-1", "-i", resolve(root, music), "-af", `afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, total - 1.5)}:d=1.5`]
      : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]; // some networks reject a file with no audio track
    const encoder = spawn(ffmpeg(), ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", FPS, "-i", "-", ...sound,
      "-map", "0:v", "-map", "1:a", "-t", total.toFixed(3), "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-profile:v", "high", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", output].map(String), { stdio: ["pipe", "inherit", "inherit"] });
    const closed = once(encoder, "close");
    encoder.stdin.on("error", () => {}); // a dead encoder is reported by its exit code

    // Each stage draws a contiguous run so unchanged pictures are reused, and runs are written in order.
    const RUN = 45;
    for (let first = 0; first < count; first += RUN * stages.length) {
      const runs = await Promise.all(stages.map(async (stage, s) => {
        const shots = [];
        for (let i = first + s * RUN; i < Math.min(count, first + (s + 1) * RUN); i++) shots.push(await picture(stage, i / FPS));
        return shots;
      }));
      for (const shot of runs.flat()) if (!encoder.stdin.write(shot)) await Promise.race([once(encoder.stdin, "drain"), closed]);
    }
    encoder.stdin.end();
    const [code] = await closed;
    if (code) throw new Error(`ffmpeg exited with ${code}`);

    const sheets = await reviewed();
    for (const [i, cap] of log.captions.entries()) {
      const length = (log.captions[i + 1]?.t ?? log.duration) - cap.t;
      if (length < readingTime(cap.text) - 0.3) notes.push(`Caption "${cap.text}" is up for ${length.toFixed(1)} s, too short to read.`);
    }
    for (const [i, scene] of log.scenes.entries()) {
      const end = log.scenes[i + 1]?.t ?? log.duration;
      const changed = log.frames.some((f) => f.t > scene.t + 0.3 && f.t < end) || log.focus.some((f) => f.box && f.t >= scene.t && f.t < end);
      if (!changed) notes.push(`Scene "${scene.chapter}" is a still picture: does it show what the caption claims?`);
      if (end - scene.t > 13) notes.push(`Scene "${scene.chapter}" runs ${Math.round(end - scene.t)} s: trim it, or move slow steps off camera.`);
    }
    if (total < 20) notes.push(`${Math.round(total)} s is short: is there another change worth a scene, or a result to linger on?`);
    if (total > 90) notes.push(`${Math.round(total)} s is long for a feed: aim for 30 to 60.`);
    console.log(`${output}\n${total.toFixed(1)} s, ${width}x${height}, ${(statSync(output).size / 1e6).toFixed(1)} MB`);
    console.log(`Review: ${sheets.join("  ")}`);
    for (const note of notes) console.log(`WARNING ${note}`);
  } finally {
    await browser.close();
  }
}

// Labelled stills: how each scene opens, a look every few seconds, and how each caption ends.
async function review(browser, stage, picture, data, { start, total, dir, width, height }) {
  const out = join(dir, "review");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  const stills = [];
  if (data.intro) stills.push({ T: 1, label: "intro" });
  data.captions.forEach((cap, i) => {
    const opens = data.scenes.some((s) => Math.abs(s.t - cap.t) < 0.05);
    if (opens && !data.rehearsal) stills.push({ T: start + cap.t + 0.55, label: `opens: ${cap.chapter}` });
    const ends = data.captions[i + 1]?.t ?? data.duration;
    if (!data.rehearsal) for (let t = cap.t + 2.5; t < ends - 2; t += 2.5) stills.push({ T: start + t, label: `during "${cap.text}"` });
    stills.push({ T: start + ends - (data.rehearsal ? 0.02 : 0.6), label: `${cap.chapter}: end of "${cap.text}"` });
  });
  if (data.outro) stills.push({ T: total - 0.5, label: "outro" });
  for (const still of stills) still.src = "data:image/jpeg;base64," + (await picture(stage, still.T)).toString("base64");

  const columns = width > height ? 2 : 4, tile = width > height ? 900 : 440, perSheet = columns * (width > height ? 3 : 2);
  const page = await browser.newPage({ viewport: { width: columns * (tile + 16) + 16, height: 400 } });
  const sheets = [];
  for (let i = 0; i < stills.length; i += perSheet) {
    await page.setContent(`<style>body{margin:16px;background:#777;display:grid;grid-template-columns:repeat(${columns},${tile}px);gap:16px;font:16px system-ui}img{width:100%;display:block}p{background:#fff;margin:0;padding:6px}</style>`);
    await page.evaluate((group) => { for (const { src, label, T } of group) {
      const box = document.createElement("div"), text = document.createElement("p"), img = new Image();
      text.textContent = `${T.toFixed(1)} s  ${label}`; img.src = src; box.append(text, img); document.body.append(box);
    } return Promise.all([...document.images].map((im) => im.decode())); }, stills.slice(i, i + perSheet));
    const path = join(out, `sheet-${sheets.length + 1}.png`);
    await page.screenshot({ path, fullPage: true });
    sheets.push(path);
  }
  return sheets;
}

// Runs a storyboard in Chromium and films only what happens on camera.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "./toolchain.mjs";

const DENSITY = 2;
const seconds = () => Date.now() / 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const readingTime = (text) => Math.max(1.8, 0.7 + text.split(/\s+/).length / 3.2);

export async function record(board, format, dir, { rehearse = false } = {}) {
  const [width, height] = board.viewport?.[format.name] || format.viewport;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "frames"), { recursive: true });

  // Screencast frames ignore an emulated deviceScaleFactor; only the browser-wide flag yields dense pixels.
  const browser = await chromium().launch({ args: [`--force-device-scale-factor=${DENSITY}`, "--hide-scrollbars"] });
  const log = { format: format.name, viewport: [width, height], frames: [], captions: [], cuts: [], moves: [], clicks: [], focus: [], scenes: [] };
  const actors = new Map();
  let camera = null, elapsed = 0, since = null, scene = null, caption = null, stills = 0;

  const now = () => elapsed + (since === null ? 0 : seconds() - since);
  const pace = (ms) => sleep(rehearse ? Math.min(ms, 60) : ms);

  function keep(data, t) {
    const last = log.frames.at(-1);
    if (last && t <= last.t) { writeFileSync(join(dir, last.file), data); return; }
    const file = `frames/${String(log.frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(join(dir, file), data);
    log.frames.push({ t, file });
  }
  function roll() {
    if (since !== null) return;
    log.cuts.push(elapsed);
    since = seconds();
    if (camera.latest) keep(camera.latest, elapsed);
  }
  async function stop() {
    if (since === null) return;
    await sleep(80); // let the last paint reach us
    elapsed = now();
    since = null;
  }

  async function actor(name, options = {}) {
    const context = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: DENSITY, colorScheme: board.colorScheme || "no-preference",
      ...(format.touch ? { hasTouch: true } : {}), ...board.context, ...options,
    });
    context.setDefaultTimeout(30_000);
    if (board.hide?.length) {
      // adoptedStyleSheets survives hydration, which can replace injected <style> tags.
      await context.addInitScript((css) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      }, `${board.hide.join(",")}{display:none!important}`);
    }
    const found = await attach(await context.newPage());
    actors.set(name, found);
    return found.page;
  }
  async function attach(page) {
    const source = { page, latest: null, mouse: [width * 0.6, height * 0.7] };
    const cdp = await page.context().newCDPSession(page);
    cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      source.latest = Buffer.from(data, "base64");
      if (camera === source && since !== null) keep(source.latest, Math.max(elapsed, elapsed + metadata.timestamp - since));
      cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: width * DENSITY, maxHeight: height * DENSITY });
    return source;
  }

  async function finishCaption() {
    if (!caption) return;
    const left = readingTime(caption.text) - (now() - caption.t);
    if (left > 0) await pace(left * 1000);
    if (rehearse && camera.latest) {
      const file = `rehearsal-${String(++stills).padStart(2, "0")}.jpg`;
      writeFileSync(join(dir, file), camera.latest);
      console.log(`${file}  ${caption.chapter}: ${caption.text}`);
    }
    caption = null;
  }
  async function glide(x, y) {
    const [fromX, fromY] = camera.mouse;
    const steps = rehearse ? 1 : Math.round(Math.min(36, 12 + Math.hypot(x - fromX, y - fromY) / 25));
    for (let i = 1; i <= steps; i++) {
      const p = i / steps, e = p * p * (3 - 2 * p);
      const at = [fromX + (x - fromX) * e, fromY + (y - fromY) * e];
      await camera.page.mouse.move(...at);
      if (since !== null) log.moves.push({ t: now(), x: at[0], y: at[1] });
      if (!rehearse) await sleep(14);
    }
    camera.mouse = [x, y];
  }
  async function reach(target) {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) throw new Error(`Not visible: ${target}`);
    await glide(box.x + box.width / 2, box.y + box.height / 2);
  }

  const studio = {
    get page() { return camera.page; },
    format: format.name,
    actor,
    /** Point the camera at another actor or page (a popup, a second user). */
    async use(who) {
      const running = since !== null;
      await stop();
      if (typeof who === "string") camera = actors.get(who);
      else {
        camera = [...actors.values()].find((a) => a.page === who);
        if (!camera) { camera = await attach(who); actors.set(who, camera); }
      }
      if (!camera) throw new Error(`Unknown actor: ${who}`);
      await camera.page.bringToFront();
      await sleep(150);
      if (running) roll();
    },
    async scene(chapter, text, play) {
      scene = chapter;
      await sleep(200);
      log.scenes.push({ t: elapsed, chapter });
      log.focus.push({ t: elapsed, box: null });
      log.moves.push({ t: elapsed, x: camera.mouse[0], y: camera.mouse[1], jump: true });
      roll();
      await studio.say(text);
      await play(studio);
      await finishCaption();
      await pace(400);
      await stop();
    },
    async say(text) {
      await finishCaption();
      caption = { t: now(), chapter: scene, text };
      log.captions.push(caption);
    },
    /** Do something the viewer should not sit through: navigation, loading, a slow job. */
    async offCamera(work) {
      const running = since !== null;
      await stop();
      const result = await work(studio.page);
      await sleep(250);
      if (running) roll();
      return result;
    },
    async click(target) {
      await reach(target);
      await pace(180);
      if (since !== null) log.clicks.push(now());
      await target.click();
      await pace(350);
    },
    async hover(target) { await reach(target); await pace(400); },
    async type(target, text) {
      await studio.click(target);
      await target.fill("");
      await target.pressSequentially(text, { delay: rehearse ? 0 : Math.min(70, 1800 / text.length) });
      await pace(300);
    },
    async press(target, key, times = 1) {
      await reach(target);
      await target.focus();
      for (let i = 0; i < times; i++) { await target.press(key); await pace(200); }
    },
    async scroll(pixels) {
      const steps = rehearse ? 1 : Math.max(20, Math.round(Math.abs(pixels) / 16));
      for (let i = 0; i < steps; i++) { await camera.page.mouse.wheel(0, pixels / steps); await pace(16); }
      await pace(300);
    },
    /** Zoom to a locator or {x,y,width,height}; null returns to the whole page. */
    async focus(target) {
      const box = target && "boundingBox" in target ? await target.boundingBox() : target;
      log.focus.push({ t: now(), box: box || null });
      await pace(700);
    },
    hold: (ms) => pace(ms),
  };

  try {
    await actor("main");
    camera = actors.get("main");
    await board.run(studio);
    await stop();
    if (!log.captions.length) throw new Error("The storyboard filmed no scenes.");
  } catch (error) {
    const shot = join(dir, "failure.png");
    await camera?.page.screenshot({ path: shot }).catch(() => {});
    error.message = `Scene "${scene ?? "before the first scene"}" failed at ${camera?.page.url()}; see ${shot}\n${error.message}`;
    throw error;
  } finally {
    await browser.close();
  }
  log.duration = elapsed;
  writeFileSync(join(dir, "timeline.json"), JSON.stringify(log, null, 1));
  return log;
}

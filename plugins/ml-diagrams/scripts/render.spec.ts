import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = join(import.meta.dir, "render.sh");
const TOOLS = { mermaid: ["mmdc"], dot: ["dot"], d2: ["d2", "rsvg-convert"] };
type Language = keyof typeof TOOLS;

let dir: string;
let hits: string[];
let server: ReturnType<typeof Bun.serve>;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ml-diagrams-"));
  hits = [];
  server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(request) {
      hits.push(new URL(request.url).pathname);
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>', { headers: { "content-type": "image/svg+xml" } });
    },
  });
});
afterAll(() => {
  server.stop(true);
  rmSync(dir, { recursive: true, force: true });
});

async function draw(language: string, source: string, name: string) {
  const out = join(dir, name);
  const child = Bun.spawn(["bash", SCRIPT, language, out], { stdin: new Blob([source]), stdout: "pipe", stderr: "pipe" });
  const stderr = await new Response(child.stderr).text();
  return { out, code: await child.exited, stderr };
}
const on = (language: Language) => test.skipIf(TOOLS[language].some(tool => !Bun.which(tool)));

const GOOD: Record<Language, string> = { mermaid: "flowchart LR\n  A-->B", dot: "digraph{a->b}", d2: "a -> b" };
const BAD: Record<Language, string> = { mermaid: "flowchart LR\n  A--[[>B", dot: "digraph{a->", d2: "a: {" };

for (const language of Object.keys(TOOLS) as Language[]) {
  on(language)(`${language} draws a PNG, and a broken one leaves nothing behind`, async () => {
    const good = await draw(language, GOOD[language], `${language}.png`);
    expect(good.code).toBe(0);
    expect(Buffer.from(await Bun.file(good.out).arrayBuffer()).subarray(1, 4).toString()).toBe("PNG");

    const bad = await draw(language, BAD[language], `${language}-bad.png`);
    expect(bad.code).not.toBe(0);
    expect(bad.stderr).toMatch(/err/i);
    expect(existsSync(bad.out)).toBe(false);
    expect(readdirSync(dir).filter(name => name.startsWith(".draw-"))).toEqual([]);
  }, 30_000);
}

// Drawing happens unasked, so a URL in a diagram must never be fetched: it would carry data out.
on("mermaid")("mermaid fetches no image, shape or style URL", async () => {
  const at = server.url.origin;
  await draw("mermaid", `flowchart LR\n A["<img src='${at}/img'/> hi"] --> B@{ img: "${at}/shape", label: "x", w: 60, h: 60 }`, "n1.png");
  await draw("mermaid", `%%{init: {"themeCSS": ".node rect{fill:url(${at}/fill)}", "securityLevel":"loose"}}%%\nflowchart LR\n A-->B`, "n2.png");
  expect(hits).toEqual([]);
}, 30_000);
on("dot")("dot fetches no image URL", async () => {
  await draw("dot", `digraph{a[image="${server.url.origin}/dot"];a->b}`, "n3.png");
  expect(hits).toEqual([]);
});
on("d2")("d2 fetches no icon URL", async () => {
  await draw("d2", `a: {icon: ${server.url.origin}/icon}\na -> b`, "n4.png");
  expect(hits).toEqual([]);
});

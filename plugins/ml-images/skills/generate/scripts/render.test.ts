// Offline tests: a fake CLI stands in for codex and agy. Run with `bun test`.
import { afterEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePng, encodePng } from "./render";

const SCRIPT = join(import.meta.dir, "render.ts");
const FAKE = `
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodePng } from ${JSON.stringify(SCRIPT)};
const [name, ...args] = process.argv.slice(2);
const home = process.env.HOME;
const agy = name === "agy";
const calls = readdirSync(home).filter((file) => file.startsWith("call-")).length + 1;
writeFileSync(join(home, "call-" + calls), agy ? args.at(-1) : await Bun.stdin.text());
const session = "abc" + calls;
if (agy ? !args.includes("stream-json") || !existsSync("reference-0.png") : !args.includes("-i")) process.exit(9);
console.log(JSON.stringify(agy ? { event: "init", conversation_id: session } : { type: "thread.started", thread_id: session }));
const count = calls <= Number(process.env.EMPTY_CALLS) ? 0 : Number(process.env.COUNT);
if (!count) {
  console.log(JSON.stringify(agy ? { event: "result", result: { response: "HTTP 503 no capacity" } }
    : { type: "item.completed", item: { type: "agent_message", text: "HTTP 503 no capacity" } }));
}
const folder = join(home, agy ? ".gemini/antigravity-cli/brain" : ".codex/generated_images", session);
mkdirSync(folder, { recursive: true });
const data = new Uint8Array(12 * 8 * 4);
for (let i = 0; i < data.length; i += 4) data.set([255, 0, 0, 0], i);
for (let i = 0; i < count; i++) writeFileSync(join(folder, i + ".png"), encodePng({ width: 12, height: 8, data }));
`;

const homes: string[] = [];
afterEach(() => homes.splice(0).forEach((home) => rmSync(home, { recursive: true, force: true })));

type Setup = { name?: string; count?: number; emptyCalls?: number; existing?: boolean; installed?: string[] };

async function invoke(provider: string, flags: string[] = [], setup: Setup = {}) {
  const home = mkdtempSync(join(tmpdir(), "ml-images-test-"));
  homes.push(home);
  writeFileSync(join(home, "fake.ts"), FAKE);
  for (const cli of setup.installed ?? [provider]) {
    writeFileSync(join(home, cli), `#!/bin/sh\nexec ${process.execPath} ${join(home, "fake.ts")} ${cli} "$@"\n`);
    chmodSync(join(home, cli), 0o700);
  }
  const target = join(home, setup.name ?? "my image.png");
  if (setup.existing) writeFileSync(target, "keep");
  writeFileSync(join(home, "ref.png"), encodePng({ width: 6, height: 4, data: new Uint8Array(6 * 4 * 4).fill(255) }));
  const run = Bun.spawn([process.execPath, SCRIPT, provider, target, "--ref", "ref.png", "--retry-wait", "0", ...flags], {
    cwd: home, stdin: new Blob(["literal $HOME"]), stdout: "pipe", stderr: "pipe",
    env: { HOME: home, CODEX_HOME: join(home, ".codex"), PATH: home,
           COUNT: String(setup.count ?? 1), EMPTY_CALLS: String(setup.emptyCalls ?? 0) },
  });
  const [code, stdout, stderr] = await Promise.all([run.exited, new Response(run.stdout).text(), new Response(run.stderr).text()]);
  const prompts = readdirSync(home).filter((file) => file.startsWith("call-")).sort().map((file) => readFileSync(join(home, file), "utf8"));
  const leftovers = readdirSync(home).filter((file) => file.startsWith(".render-"));
  return { code, stderr, target, prompts, leftovers, report: code === 0 ? JSON.parse(stdout) : undefined };
}

test("png round trip", () => {
  const data = Uint8Array.from({ length: 5 * 3 * 4 }, (_, i) => (i * 37) % 256);
  expect(decodePng(encodePng({ width: 5, height: 3, data }))).toEqual({ width: 5, height: 3, data });
});

test("codex", async () => {
  const run = await invoke("codex");
  expect(run.stderr).toBe("");
  expect(await new Bun.Image(run.target).metadata()).toEqual({ width: 12, height: 8, format: "png" });
  expect(run.prompts[0]).toContain("literal $HOME");
  expect(run.prompts[0]).toContain("Aspect ratio 3:2."); // taken from the 6x4 reference
  expect(run.report).toMatchObject({ provider: "codex", attempts: 1, transparent: true, crop_loss: 0 });
  expect(run.leftovers).toEqual([]);
});

test("antigravity", async () => {
  const run = await invoke("agy");
  expect(run.code).toBe(0);
  expect(run.prompts[0]).toContain("reference-0.png");
});

test("auto takes the installed CLI", async () => {
  const run = await invoke("auto", [], { installed: ["agy"] });
  expect(run.report.provider).toBe("agy");
});

test("size and format", async () => {
  const run = await invoke("codex", ["--size", "4x4"], { name: "card.jpg" });
  expect(await new Bun.Image(run.target).metadata()).toEqual({ width: 4, height: 4, format: "jpeg" });
  const corner = decodePng(await new Bun.Image(run.target).png().bytes()).data.subarray(0, 3);
  expect(Math.min(...corner)).toBeGreaterThan(245); // transparency flattened onto white
  expect(run.prompts[0]).toContain("Aspect ratio 1:1.");
  expect(run.report).toMatchObject({ size: [4, 4], source_size: [12, 8], crop_loss: 0.333, transparent: false });
});

test("retry after an empty session", async () => {
  const run = await invoke("agy", [], { emptyCalls: 1 });
  expect(run.stderr).toContain("HTTP 503 no capacity");
  expect(run.report.attempts).toBe(2);
});

test.each(["codex", "agy"])("%s gives up with the provider's reason", async (provider) => {
  const run = await invoke(provider, ["--retries", "1"], { count: 0 });
  expect(run.code).toBe(1);
  expect(run.stderr).toContain("HTTP 503 no capacity");
  expect(run.prompts.length).toBe(2);
  expect(existsSync(run.target)).toBe(false);
  expect(run.leftovers).toEqual([]);
});

test("several images stop the run", async () => {
  const run = await invoke("codex", [], { count: 2 });
  expect(run.stderr).toContain("Expected one image");
  expect(run.prompts.length).toBe(1);
  expect(existsSync(run.target)).toBe(false);
});

test("an existing destination is kept", async () => {
  const run = await invoke("agy", [], { existing: true });
  expect(run.code).toBe(2);
  expect(readFileSync(run.target, "utf8")).toBe("keep");
  expect(run.prompts).toEqual([]);
});

test("--overwrite replaces it", async () => {
  const run = await invoke("agy", ["--overwrite"], { name: "hero.webp", existing: true });
  expect((await new Bun.Image(run.target).metadata()).format).toBe("webp");
});

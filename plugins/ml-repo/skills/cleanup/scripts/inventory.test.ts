import { afterEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Run the inventory on a one-commit repo, with `gh` replaced by the given shell script. */
function inventory(gh: string): string {
  const dir = mkdtempSync(join(tmpdir(), "inventory-test-"));
  dirs.push(dir);
  const repo = join(dir, "repo");
  for (const d of ["repo/src", "bin", "tmp"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(repo, "src/a.js"), "1;\n");
  writeFileSync(join(dir, "bin/gh"), `#!/bin/sh\n${gh}\n`);
  chmodSync(join(dir, "bin/gh"), 0o755);
  const id = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];
  for (const args of [["init", "-qb", "main"], ["add", "-A"], [...id, "commit", "-qm", "one"]]) {
    Bun.spawnSync(["git", "-C", repo, ...args]);
  }
  const r = Bun.spawnSync(["bash", join(import.meta.dir, "inventory.sh"), repo], {
    env: { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}`, TMPDIR: join(dir, "tmp") },
  });
  expect(r.stderr.toString()).toBe("");
  expect(r.exitCode).toBe(0);
  const out = r.stdout.toString();
  expect(out).toContain("## Infrastructure roots"); // the last section: nothing stopped the report
  return out;
}

test("lists the paths open PRs hold, and names a PR it could not read", () => {
  const out = inventory(`
case "$*" in
  "pr list"*) printf '7\\tAdd a cart\\n8\\tMove it\\n9\\tBroken\\n' ;;
  *pulls/7/files*) printf 'src/a.js\\nsrc/with space.js\\n' ;;
  *pulls/8/files*) printf 'src/a.js\\nold.js\\n' ;;
  *) echo half.js; exit 1 ;;
esac`);
  expect(out).toContain("- #7 Add a cart: 2 paths");
  expect(out).toContain("- #9 Broken: FILES NOT READ");
  const [, paths, byPr] = /3 paths held by open PRs: `(.*?)` \(which PR holds each: `(.*?)`\)/.exec(out)!;
  expect(readFileSync(paths!, "utf8").trim().split("\n").sort()).toEqual(["old.js", "src/a.js", "src/with space.js"]);
  expect(readFileSync(byPr!, "utf8")).toContain("src/a.js\t#8");
});

test("says why when gh cannot list them", () => {
  expect(inventory("echo 'no git remotes found' >&2; exit 1")).toContain("NOT LISTED: no git remotes found");
});

test("says none when there are none", () => {
  expect(inventory("exit 0")).toContain("## Open pull requests\n\nnone");
});

import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Artifact, type Facts, fromRange, judge, type Move, moves, type Packument, registries, report, type Resolved, resolved } from "./update-trust.ts";

const PUBLIC = "https://registry.npmjs.org/";
const versionsOf = (r: Resolved) => Object.fromEntries([...r.registry].map(([k, v]) => [k, [...v.keys()].sort()]));
const allPublic = new Map([["unscoped", PUBLIC], ["@s", PUBLIC]]);
const json = (packages: object) => JSON.stringify({ packages });

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A repo whose commits are the given file sets, on branches named by their keys, each from the one before. */
async function repo(commits: Record<string, Record<string, string | null>>): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "update-trust-"));
  dirs.push(dir);
  const git = (...args: string[]) => {
    const id = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];
    const r = Bun.spawnSync(["git", "-C", dir, ...id, ...args], { stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  };
  git("init", "-qb", "root");
  for (const [branch, files] of Object.entries(commits)) {
    if (branch !== "root") git("checkout", "-qb", branch);
    for (const [path, text] of Object.entries(files)) {
      if (text === null) rmSync(join(dir, path));
      else await Bun.write(join(dir, path), text);
    }
    git("add", "-A");
    git("commit", "-qm", branch, "--no-verify");
  }
  return dir;
}

const bunLock = (packages: Record<string, string>) => json(Object.fromEntries(Object.entries(packages).map(([n, v]) => [n, [`${n}@${v}`, "", {}, `sha512-${n}${v}`]])));

describe("reading lockfiles", () => {
  test("bun.lock: scoped, nested and trailing commas, without workspaces", () => {
    const text = `{ "packages": {
      "@s/a": ["@s/a@1.2.3", "", {}, "sha512-x"],
      "b": ["b@2.0.0", "", {}, "sha512-x"],
      "c/b": ["b@1.0.0", "", {}, "sha512-x"],
      "mine": ["mine@workspace:packages/mine"],
    } }`;
    expect(versionsOf(resolved("bun.lock", text))).toEqual({ "@s/a": ["1.2.3"], b: ["1.0.0", "2.0.0"] });
    expect(resolved("bun.lock", text).elsewhere.size).toBe(0);
  });

  test("package-lock.json: nested paths, without the root and links; version 1 is refused", () => {
    const at = (path: string) => ({ resolved: `${PUBLIC}${path}`, integrity: "sha512-x" });
    const text = json({
      "": { version: "1.0.0" },
      "packages/mine": { version: "0.0.1" },
      "node_modules/mine": { link: true },
      "node_modules/@s/a": { version: "1.2.3", ...at("@s/a/-/a-1.2.3.tgz") },
      "node_modules/@s/a/node_modules/b": { version: "1.0.0", ...at("b/-/b-1.0.0.tgz") },
    });
    expect(versionsOf(resolved("package-lock.json", text))).toEqual({ "@s/a": ["1.2.3"], b: ["1.0.0"] });
    expect(() => resolved("package-lock.json", '{"dependencies":{}}')).toThrow(/lockfileVersion 1/);
  });

  test("pnpm-lock.yaml: versions 6, 9 and 13, CRLF, peers dropped; version 5 is refused", () => {
    const lock = (version: string, keys: string[], entry = "resolution: {integrity: x}") =>
      `lockfileVersion: '${version}'\npackages:\n${keys.map((k) => `  '${k}':\n    ${entry}\n`).join("")}snapshots:\n  z@9.9.9: {}\n`;
    const both = { "@s/a": ["1.2.3"], b: ["2.0.0"] };
    const v9 = lock("9.0", ["@s/a@1.2.3", "b@2.0.0(c@1.0.0)"]);
    for (const text of [v9, v9.replaceAll("\n", "\r\n"), lock("6.0", ["/@s/a@1.2.3(b@1.0.0)", "/b@2.0.0"]), lock("13.0", ["@s/a@1.2.3", "b@2.0.0"], "integrity: x")]) {
      expect(versionsOf(resolved("pnpm-lock.yaml", text, allPublic))).toEqual(both);
    }
    expect(() => resolved("pnpm-lock.yaml", lock("5.4", ["/lodash/4.17.21"]))).toThrow(/5.4 is not supported/);
  });

  test("pnpm-lock.yaml: the second document, written when the package manager is pinned, is read too", () => {
    const doc = (pkg: string) => `---\nlockfileVersion: '9.0'\npackages:\n  ${pkg}:\n    resolution: {integrity: x}\n`;
    expect(versionsOf(resolved("pnpm-lock.yaml", doc("pnpm@11.0.0") + doc("b@2.0.0"), allPublic))).toEqual({ pnpm: ["11.0.0"], b: ["2.0.0"] });
  });

  test("git, tarball, file and other registries are set apart, never taken for the public package", () => {
    const bun = `{"packages": {"g": ["g@github:o/r#abc", {}, "x"], "t": ["t@https://e.com/@x/t.tgz", {}, "x"], "@s/p": ["@s/p@1.0.0", "https://npm.example.com/@s/p.tgz", {}, "sha512-x"]}}`;
    expect([...resolved("bun.lock", bun).elsewhere]).toEqual(["g@github:o/r#abc", "t@https://e.com/@x/t.tgz", "@s/p@1.0.0 from https://npm.example.com/@s/p.tgz (sha512-x)"]);
    const npm = json({ "node_modules/g": { version: "1.0.0", resolved: "git+ssh://git@github.com/o/g.git#abc" } });
    expect([...resolved("package-lock.json", npm).elsewhere]).toEqual(["g@1.0.0 from git+ssh://git@github.com/o/g.git#abc"]);
    const pnpm = "lockfileVersion: '9.0'\npackages:\n  local@file:release.tgz:\n    resolution: {tarball: file:release.tgz}\n";
    expect([...resolved("pnpm-lock.yaml", pnpm, allPublic).elsewhere]).toEqual(["local@file:release.tgz"]);
  });

  test("an alias is named, since a swap can look like one", () => {
    const npm = json({ "node_modules/is-odd": { name: "left-pad", version: "1.3.0", resolved: `${PUBLIC}left-pad/-/left-pad-1.3.0.tgz`, integrity: "x" } });
    expect([...resolved("package-lock.json", npm).elsewhere].join()).toContain("is-odd installs left-pad@1.3.0");
  });
});

describe("private names", () => {
  const lock = "lockfileVersion: '9.0'\npackages:\n  '@acme/billing@1.0.0':\n    resolution: {integrity: x}\n  plain@1.0.0:\n    resolution: {integrity: x}\n";

  test("a pnpm lockfile alone shows no name to be public", () => {
    const r = resolved("pnpm-lock.yaml", lock);
    expect(r.registry.size).toBe(0);
    expect([...r.undecided]).toEqual(["@acme/billing@1.0.0 (x)", "plain@1.0.0 (x)"]);
  });

  test("an npm lockfile written without its URLs shows none either", () => {
    const r = resolved("package-lock.json", json({ "node_modules/plain": { version: "1.0.0", integrity: "x" } }));
    expect([r.registry.size, r.undecided.size]).toEqual([0, 1]);
  });

  test("the repo's config settles what it names, and only that", () => {
    const r = resolved("pnpm-lock.yaml", lock, registries(`registry=${PUBLIC}\n`, null));
    expect([Object.keys(versionsOf(r)), [...r.undecided]]).toEqual([["plain"], ["@acme/billing@1.0.0 (x)"]]);
    const own = resolved("pnpm-lock.yaml", lock, registries(null, "registries:\n  default: https://npm.example.com\n  '@acme': https://npm.example.com/\n"));
    expect([own.registry.size, own.undecided.size, own.elsewhere.size]).toEqual([0, 0, 2]);
  });

  test("a stated public name counts, unless the repo's config says otherwise", async () => {
    const dir = await repo({ root: { ".npmrc": "@acme:registry=https://npm.example.com/\n" }, bump: { "pnpm-lock.yaml": lock } });
    expect(fromRange(dir, "root..bump").list).toEqual([]);
    const stated = fromRange(dir, "root..bump", ["unscoped", "@acme"]);
    expect(stated.list.map((m) => m.name)).toEqual(["plain"]);
    expect(stated.unexamined).toEqual(["@acme/billing@1.0.0 from https://npm.example.com/ (x)"]);
  });
});

describe("moves", () => {
  const m = (o: Record<string, string[]>, pin = "i") => new Map(Object.entries(o).map(([k, v]) => [k, new Map(v.map((x): [string, Artifact[]] => [x, [{ integrity: pin }]]))]));

  test("pairs a version with the one it replaces, and marks an addition", () => {
    const got = moves(m({ a: ["1.0.0"], b: ["1.0.0", "2.0.0"], same: ["1.0.0"], gone: ["1.0.0"] }), m({ a: ["1.1.0"], b: ["1.0.0", "2.1.0"], same: ["1.0.0"], fresh: ["0.1.0"] }));
    expect(got.map(({ name, from, to }) => [name, from, to])).toEqual([["a", "1.0.0", "1.1.0"], ["b", "2.0.0", "2.1.0"], ["fresh", null, "0.1.0"]]);
  });

  test("a new pin at an unchanged version is a move", () => {
    expect(moves(m({ a: ["1.0.0"] }), m({ a: ["1.0.0"] }, "other"))).toEqual([{ name: "a", from: "1.0.0", to: "1.0.0", artifacts: [{ integrity: "other" }] }]);
  });
});

describe("a range", () => {
  test("a branch behind its base reports only its own moves", async () => {
    const dir = await repo({ root: { "bun.lock": bunLock({ a: "1.0.0", b: "1.0.0" }) }, bump: { "bun.lock": bunLock({ a: "2.0.0", b: "1.0.0" }) } });
    Bun.spawnSync(["git", "-C", dir, "checkout", "-q", "root"]);
    await Bun.write(join(dir, "bun.lock"), bunLock({ a: "1.0.0", b: "1.5.0" }));
    Bun.spawnSync(["git", "-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-qam", "x", "--no-verify"]);
    const got = fromRange(dir, "root..bump");
    expect([got.list.map((m) => `${m.name} ${m.from} ${m.to}`), got.unexamined]).toEqual([["a 1.0.0 2.0.0"], []]);
    expect(fromRange(dir, "root...bump")).toEqual(got);
  });

  test("a lockfile under a path that is not ASCII is read", async () => {
    const dir = await repo({ root: { x: "" }, bump: { "café/bun.lock": bunLock({ a: "1.0.0" }), "bun.lock": bunLock({ b: "1.0.0" }) } });
    expect(fromRange(dir, "root..bump").list.map((m) => m.name).sort()).toEqual(["a", "b"]);
  });

  test("one unreadable lockfile is listed and does not hide the others", async () => {
    const dir = await repo({ root: { "fixtures/package-lock.json": "{}" }, bump: { "fixtures/package-lock.json": '{"lockfileVersion":1}', "bun.lock": bunLock({ b: "1.0.0" }) } });
    const got = fromRange(dir, "root..bump");
    expect(got.list.map((m) => m.name)).toEqual(["b"]);
    expect(got.unexamined).toEqual(["every package in fixtures/package-lock.json: lockfileVersion 1 is not supported"]);
  });

  test("an unsupported lockfile is listed while it exists, and not once deleted", async () => {
    const dir = await repo({ root: { x: "" }, yarn: { "yarn.lock": "x" }, away: { "yarn.lock": null, "bun.lock": bunLock({ b: "1.0.0" }) } });
    expect(fromRange(dir, "root..yarn").unexamined).toEqual(["every package in yarn.lock: format not supported"]);
    expect(fromRange(dir, "yarn..away").unexamined).toEqual([]);
  });

  test("a package from another host whose integrity changed at the same URL is listed", async () => {
    const lock = (integrity: string) => json({ "node_modules/p": { version: "1.0.0", resolved: "https://e.com/p.tgz", integrity } });
    const dir = await repo({ root: { "package-lock.json": lock("sha512-a") }, bump: { "package-lock.json": lock("sha512-b") } });
    expect(fromRange(dir, "root..bump").unexamined).toEqual(["p@1.0.0 from https://e.com/p.tgz (sha512-b)"]);
  });
});

describe("judging a package", () => {
  const at = Date.parse("2026-01-10T00:00:00Z");
  const by = (name: string, more = {}) => ({ license: "MIT", _npmUser: { name }, maintainers: [{ name }], dist: { tarball: `${PUBLIC}p/-/p-1.tgz`, integrity: "sha512-real" }, ...more });
  const doc: Packument = {
    time: { created: "2020-01-01T00:00:00Z", "1.0.0": "2025-01-01T00:00:00Z", "1.1.0": "2025-12-01T00:00:00Z", "1.2.0": "2026-01-09T00:00:00Z" },
    versions: { "1.0.0": by("ann"), "1.1.0": by("ann"), "1.2.0": by("eve", { license: "BUSL-1.1", scripts: { postinstall: "node x.js" } }) },
  };
  const run = (from: string | null, to: string, more: Partial<Move> = {}, facts: Partial<Facts> = {}) =>
    judge({ name: "p", from, to, ...more }, { doc, runsOnInstall: new Set(), advisories: { to: [], from: [] }, ...facts }, at, 3);

  test("an old release by the same people, locked as published, raises nothing", () => {
    expect(run("1.0.0", "1.1.0", { artifacts: [{ tarball: `${PUBLIC}p/-/p-1.tgz`, integrity: "sha512-real" }] })).toEqual({ flags: [], notes: [] });
  });

  test("another package's tarball, a foreign integrity and a missing one are flagged", () => {
    const swap = run("1.0.0", "1.0.0", { artifacts: [{ tarball: `${PUBLIC}left-pad/-/left-pad-1.3.0.tgz`, integrity: "sha512-other" }] }).flags.join("\n");
    expect(swap).toContain("ANOTHER TARBALL");
    expect(swap).toContain("INTEGRITY IS NOT THE REGISTRY'S");
    expect(run("1.0.0", "1.1.0", { artifacts: [{}] }).flags).toEqual(["the lockfile pins no integrity"]);
  });

  test("a fresh release by someone else raises each change", () => {
    const text = run("1.1.0", "1.2.0").flags.join("\n");
    for (const part of ["3 reached at 2026-01-12T00:00:00.000Z", "new or changed install script: postinstall: node x.js", "license MIT -> BUSL-1.1", "publisher ann -> eve", "maintainers +eve -ann"]) {
      expect(text).toContain(part);
    }
  });

  test("a native build with no script of its own, and an unchanged command, are still asked about", () => {
    expect(run("1.0.0", "1.1.0", {}, { runsOnInstall: new Set(["1.1.0"]) }).flags).toEqual(["new or changed install script: a native build"]);
    expect(run("1.0.0", "1.1.0", {}, { runsOnInstall: new Set(["1.0.0", "1.1.0"]) }).flags[0]).toContain("diff the files it runs");
  });

  test("a package new to the tree and a version the registry lacks are flagged", () => {
    expect(run(null, "1.1.0").flags[0]).toContain("new to the tree, by ann");
    expect(run("1.0.0", "9.9.9").flags[0]).toContain("not on the registry");
  });

  test("advisories: a new one is a flag, one in both versions or fixed is a note, by the dates at that time", () => {
    const old = { published: "2025-01-01T00:00:00Z", summary: "bad" };
    const got = run("1.0.0", "1.1.0", {}, {
      advisories: {
        from: [{ id: "BOTH", ...old }, { id: "FIXED", ...old }],
        to: [
          { id: "BOTH", ...old },
          { id: "NEW", ...old },
          { id: "LATER", published: "2026-02-01T00:00:00Z" },
          { id: "GONE", ...old, withdrawn: "2026-01-02T00:00:00Z" },
          { id: "STILL", ...old, withdrawn: "2026-02-01T00:00:00Z" },
        ],
      },
    });
    expect(got.flags).toEqual(["advisory NEW, not in 1.0.0: bad", "advisory STILL, not in 1.0.0: bad"]);
    expect(got.notes).toEqual(["fixes 1 advisories of 1.0.0: FIXED", "1 advisories in both versions: BOTH"]);
  });
});

test("a package named without its lockfile is never reported as clean", () => {
  const result = (artifacts?: Artifact[]) => ({ move: { name: "is-odd", from: "3.0.0", to: "3.0.1", artifacts }, flags: [], notes: [] });
  const named = report([result()], []);
  expect(named.code).toBe(1);
  expect(named.text).toContain("is-odd 3.0.0 -> 3.0.1: LOCKED ARTIFACT NOT COMPARED");
  expect(named.text).not.toContain("Nothing flagged");
  expect(report([result([{ integrity: "sha512-x" }])], []).code).toBe(0);
});

test("an empty minimum age is refused, not read as zero", () => {
  const r = Bun.spawnSync(["bun", join(import.meta.dir, "update-trust.ts"), "--min-age-days", "", "p@1.0.0"], { stderr: "pipe" });
  expect([r.exitCode, r.stderr.toString()]).toEqual([1, "update-trust: --min-age-days needs a value\n"]);
});

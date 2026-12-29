import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { flags, fromRange, moves, resolved, type Packument, type Resolved } from "./update-trust.ts";

const asObject = (r: Resolved) => Object.fromEntries([...r.registry].map(([k, v]) => [k, [...v].sort()]));

describe("resolved", () => {
  test("bun.lock: scoped, nested and trailing commas, without workspaces and git sources", () => {
    const text = `{
      "lockfileVersion": 1,
      "packages": {
        "@s/a": ["@s/a@1.2.3", "", {}, "sha512-x"],
        "b": ["b@2.0.0", "", {}, "sha512-x"],
        "c/b": ["b@1.0.0", "", {}, "sha512-x"],
        "mine": ["mine@workspace:packages/mine"],
        "g": ["g@github:o/r#abc", {}, "x"],
      },
    }`;
    expect(asObject(resolved("bun.lock", text))).toEqual({ "@s/a": ["1.2.3"], b: ["1.0.0", "2.0.0"] });
  });

  test("package-lock.json: nested paths and aliases, without the root and links", () => {
    const text = JSON.stringify({
      packages: {
        "": { version: "1.0.0" },
        "packages/mine": { version: "0.0.1" },
        "node_modules/mine": { link: true },
        "node_modules/@s/a": { version: "1.2.3" },
        "node_modules/@s/a/node_modules/b": { version: "1.0.0" },
        "node_modules/alias": { name: "real", version: "3.0.0" },
      },
    });
    expect(asObject(resolved("package-lock.json", text))).toEqual({ "@s/a": ["1.2.3"], b: ["1.0.0"], real: ["3.0.0"] });
  });

  test("package-lock.json version 1 is refused, not read as empty", () => {
    expect(() => resolved("package-lock.json", '{"dependencies":{}}')).toThrow(/lockfileVersion 1/);
  });

  test("pnpm-lock.yaml: only the packages section, peers dropped", () => {
    const text = `lockfileVersion: '9.0'

packages:

  '@s/a@1.2.3':
    resolution: {integrity: sha512-x}

  b@2.0.0(c@1.0.0):
    resolution: {integrity: sha512-x}

snapshots:

  z@9.9.9: {}
`;
    for (const t of [text, text.replaceAll("\n", "\r\n")]) {
      expect(asObject(resolved("pnpm-lock.yaml", t))).toEqual({ "@s/a": ["1.2.3"], b: ["2.0.0"] });
    }
  });

  test("pnpm-lock.yaml: version 6 keys are read, version 5 is refused", () => {
    const v6 = "lockfileVersion: '6.0'\npackages:\n  /@s/a@1.2.3(b@1.0.0):\n    resolution: {integrity: x}\n";
    expect(asObject(resolved("pnpm-lock.yaml", v6))).toEqual({ "@s/a": ["1.2.3"] });
    const v5 = "lockfileVersion: 5.4\npackages:\n  /lodash/4.17.21:\n    resolution: {integrity: x}\n";
    expect(() => resolved("pnpm-lock.yaml", v5)).toThrow(/5.4 is not supported/);
  });

  test("a package from git, a tarball or another registry is set apart, never taken for the public one", () => {
    const bun = `{"packages": {"g": ["g@github:o/r#abc", {}, "x"], "t": ["t@https://e.com/@x/t.tgz", {}, "x"], "p": ["@s/p@1.0.0", "https://npm.pkg.github.com/@s/p.tgz", {}, "x"], "w": ["w@workspace:w"]}}`;
    expect([...resolved("bun.lock", bun).elsewhere]).toEqual([
      "g@github:o/r#abc",
      "t@https://e.com/@x/t.tgz",
      "@s/p@1.0.0 from https://npm.pkg.github.com/@s/p.tgz",
    ]);
    const npm = JSON.stringify({
      packages: {
        "node_modules/g": { version: "1.0.0", resolved: "git+ssh://git@github.com/o/g.git#abc" },
        "node_modules/a": { version: "1.0.0", resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz" },
      },
    });
    expect(asObject(resolved("package-lock.json", npm))).toEqual({ a: ["1.0.0"] });
    expect([...resolved("package-lock.json", npm).elsewhere]).toEqual(["g@1.0.0 from git+ssh://git@github.com/o/g.git#abc"]);
    const pnpm = "lockfileVersion: '9.0'\npackages:\n  g@https://codeload.github.com/o/g/tar.gz/abc:\n    resolution: {tarball: https://codeload.github.com/o/g/tar.gz/abc}\n    version: 1.0.0\n";
    const file = "lockfileVersion: '9.0'\npackages:\n  local@file:release.tgz:\n    resolution: {tarball: file:release.tgz}\n";
    expect([...resolved("pnpm-lock.yaml", file).elsewhere]).toEqual(["local@file:release.tgz from file:release.tgz"]);
    expect(resolved("pnpm-lock.yaml", pnpm).registry.size).toBe(0);
    expect(resolved("pnpm-lock.yaml", pnpm).elsewhere.size).toBe(1);
  });
});

test("moves pairs a version with the one it replaces, and marks an addition", () => {
  const m = (o: Record<string, string[]>) => new Map(Object.entries(o).map(([k, v]) => [k, new Set(v)]));
  expect(
    moves(m({ a: ["1.0.0"], b: ["1.0.0", "2.0.0"], same: ["1.0.0"], gone: ["1.0.0"] }), m({ a: ["1.1.0"], b: ["1.0.0", "2.1.0"], same: ["1.0.0"], fresh: ["0.1.0"] })),
  ).toEqual([
    { name: "a", from: "1.0.0", to: "1.1.0" },
    { name: "b", from: "2.0.0", to: "2.1.0" },
    { name: "fresh", from: null, to: "0.1.0" },
  ]);
});

test("a branch behind its base reports only its own moves", () => {
  const dir = mkdtempSync(join(tmpdir(), "update-trust-"));
  const git = (...args: string[]) => {
    const id = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];
    const r = Bun.spawnSync(["git", "-C", dir, ...id, ...args], { stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  };
  const commit = async (a: string, b: string) => {
    await Bun.write(join(dir, "bun.lock"), JSON.stringify({ packages: { a: [`a@${a}`], b: [`b@${b}`] } }));
    git("add", ".");
    git("commit", "-qm", "x", "--no-verify");
  };
  return (async () => {
    git("init", "-qb", "main");
    await commit("1.0.0", "1.0.0");
    git("checkout", "-qb", "bump");
    await commit("2.0.0", "1.0.0");
    git("checkout", "-q", "main");
    await commit("1.0.0", "1.5.0");
    git("checkout", "-qb", "yarn");
    await Bun.write(join(dir, "yarn.lock"), "x");
    await commit("1.0.0", "1.6.0");
    expect(fromRange(dir, "main..yarn").unexamined).toEqual(["every package in yarn.lock: format not supported"]);
    git("rm", "-q", "yarn.lock");
    git("checkout", "-qb", "from-yarn");
    await commit("1.0.0", "1.7.0");
    expect(fromRange(dir, "yarn..from-yarn").unexamined).toEqual([]);
    git("checkout", "-q", "main");
    expect(fromRange(dir, "main..bump")).toEqual({ list: [{ name: "a", from: "1.0.0", to: "2.0.0" }], unexamined: [] });
  })().finally(() => rmSync(dir, { recursive: true, force: true }));
});

describe("flags", () => {
  const at = Date.parse("2026-01-10T00:00:00Z");
  const doc: Packument = {
    time: { created: "2020-01-01T00:00:00Z", "1.0.0": "2025-01-01T00:00:00Z", "1.1.0": "2025-12-01T00:00:00Z", "1.2.0": "2026-01-09T00:00:00Z" },
    versions: {
      "1.0.0": { license: "MIT", _npmUser: { name: "ann" }, maintainers: [{ name: "ann" }] },
      "1.1.0": { license: "MIT", _npmUser: { name: "ann" }, maintainers: [{ name: "ann" }] },
      "1.2.0": { license: "BUSL-1.1", _npmUser: { name: "eve" }, maintainers: [{ name: "eve" }], scripts: { postinstall: "node x.js" } },
    },
  };
  const move = (from: string | null, to: string) => ({ name: "p", from, to });

  test("an old release by the same people raises nothing", () => {
    expect(flags(move("1.0.0", "1.1.0"), doc, [], at, 3)).toEqual([]);
  });

  test("a fresh release by someone else raises each change", () => {
    const text = flags(move("1.1.0", "1.2.0"), doc, [], at, 3).join("\n");
    expect(text).toContain("3 reached at 2026-01-12T00:00:00.000Z");
    expect(text).toContain("postinstall: node x.js");
    expect(text).toContain("license MIT -> BUSL-1.1");
    expect(text).toContain("publisher ann -> eve");
    expect(text).toContain("maintainers +eve -ann");
  });

  test("a package new to the tree and a version the registry lacks are flagged", () => {
    expect(flags(move(null, "1.1.0"), doc, [], at, 3)[0]).toContain("new to the tree, by ann");
    expect(flags(move("1.0.0", "9.9.9"), doc, [], at, 3)[0]).toContain("not on the registry");
  });

  test("an advisory counts only once published, and not when withdrawn", () => {
    const seen = flags(
      move("1.0.0", "1.1.0"),
      doc,
      [
        { id: "GHSA-now", published: "2026-01-01T00:00:00Z", summary: "bad" },
        { id: "GHSA-later", published: "2026-02-01T00:00:00Z" },
        { id: "GHSA-gone", published: "2026-01-01T00:00:00Z", withdrawn: "2026-01-02T00:00:00Z" },
        { id: "GHSA-still", published: "2026-01-01T00:00:00Z", withdrawn: "2026-02-01T00:00:00Z", summary: "bad then" },
      ],
      at,
      3,
    );
    expect(seen).toEqual(["advisory GHSA-now: bad", "advisory GHSA-still: bad then"]);
  });
});

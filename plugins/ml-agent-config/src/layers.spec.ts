// One layer's own value for a key, as `describe` reports it per level.

import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ConfigError, contextLayers, layerOrder, layerPath, ownValueAt, parseLayer, writeFileAtomic, type Layer } from "./layers";
import { mintedIdentity, normaliseRemote, type RepoContext } from "./repo";

describe("a layer's own value for a key", () => {
  test("a parent that is null or a plain value blocks the key, as the merge does", () => {
    expect(ownValueAt({ foo: null }, "foo.bar")).toBeNull();
    expect(ownValueAt({ foo: "x" }, "foo.bar")).toBeNull();
    expect(ownValueAt({ foo: [1] }, "foo.bar")).toBeNull();
  });

  test("a value, a null on the key, and nothing at all read as they are", () => {
    expect(ownValueAt({ foo: { bar: 1 } }, "foo.bar")).toBe(1);
    expect(ownValueAt({ foo: { bar: null } }, "foo.bar")).toBeNull();
    expect(ownValueAt({ foo: {} }, "foo.bar")).toBeUndefined();
    expect(ownValueAt({}, "foo.bar")).toBeUndefined();

  });
});

describe("context layers", () => {
  const chain = [{ name: "acme", via: "remote" as const }, { name: "acme-web", via: "parent" as const }];
  test("team then me, outer then inner, between global and repo", () => {
    expect(layerOrder(chain)).toEqual(["global", "context:acme", "context:acme:me", "context:acme-web", "context:acme-web:me", "repo", "user-repo", "local"]);
  });
  test("paths sit under ~/.agents/contexts/<ctx>/<component>/", () => {
    const repo = { checkout: null, root: null, identity: null, identitySource: null, registered: false, alias: null };
    expect(layerPath("atlassian", "context:acme", repo, "/h")).toBe("/h/.agents/contexts/acme/atlassian/config.json");
    expect(layerPath("atlassian", "context:acme:me", repo, "/h")).toBe("/h/.agents/contexts/acme/atlassian/config.me.json");
  });
  test("parseLayer accepts the fixed four and context:<name>[:me], nothing else", () => {
    expect(parseLayer("context:acme:me")).toBe("context:acme:me");
    expect(() => parseLayer("context:")).toThrow();
    expect(() => parseLayer("team")).toThrow();
  });
  test("a malformed context layer is an error, never another layer", () => {
    const repo = { checkout: "/r", root: "/r", identity: null, identitySource: null, registered: false, alias: null };
    for (const layer of ["context:a:b", "context:..", "context:foo:me:me", "context:", "context::me"]) {
      expect(() => layerPath("x", layer as Layer, repo, "/h")).toThrow(ConfigError);
    }
    expect(layerPath("x", "context:me", repo, "/h")).toBe("/h/.agents/contexts/me/x/config.json");
    expect(layerPath("x", "context:me:me", repo, "/h")).toBe("/h/.agents/contexts/me/x/config.me.json");
  });
  test("an atomic write leaves no temp file behind", () => {
    const dir = mkdtempSync(join(tmpdir(), "acs-atomic-"));
    writeFileAtomic(join(dir, "a.json"), "{}\n");
    expect(readdirSync(dir)).toEqual(["a.json"]);
  });
});

describe("the user-repo layer stays under its folder", () => {
  const withIdentity = (identity: string | null): RepoContext => ({
    checkout: null,
    root: null,
    identity,
    identitySource: identity ? "origin" : null,
    registered: false,
    alias: null,
  });
  /** A checkout whose committed agent-config file sets `repo.id`. */
  function committing(id: unknown): string {
    const dir = mkdtempSync(join(tmpdir(), "acs-minted-"));
    mkdirSync(join(dir, ".agents", "config", "agent-config"), { recursive: true });
    writeFileSync(join(dir, ".agents", "config", "agent-config", "config.json"), JSON.stringify({ repo: { id } }));
    return dir;
  }

  test("an origin and a minted id nest as directories", () => {
    expect(normaliseRemote("git@github.com:Owner/Name.git")).toBe("github.com/Owner/Name");
    expect(layerPath("fellow", "user-repo", withIdentity("github.com/Owner/Name"), "/home/u")).toBe(
      "/home/u/.agents/config/fellow/user-repo/github.com/Owner/Name/config.json",
    );
    expect(mintedIdentity(committing("mint/0123456789ab"))).toBe("mint/0123456789ab");
    expect(layerPath("fellow", "user-repo", withIdentity("mint/0123456789ab"), "/home/u")).toBe(
      "/home/u/.agents/config/fellow/user-repo/mint/0123456789ab/config.json",
    );
  });

  test("a committed id that is not one registerRepo mints is no identity", () => {
    for (const id of ["../../../../../w/r/.agents/config/fellow", "mint/../../x", "mint/0123456789AB", "mint/0123", "github.com/Owner/Name", 7]) {
      expect(mintedIdentity(committing(id))).toBeNull();
    }
  });

  test("a remote with a dot, empty or traversing segment, a backslash or a NUL is no identity", () => {
    for (const url of ["git@evil:../../../../../tmp/x", "https://evil/a/../../b", "git@evil:a//b", "git@evil:./a", "git@evil:a\\..\\b", "git@evil:a\0b", "/srv/../etc"]) {
      expect(normaliseRemote(url)).toBeNull();
    }
    // A local-path origin keeps its absolute path, which nests under the folder like any other.
    expect(normaliseRemote("/srv/git/app.git")).toBe("/srv/git/app");
    expect(layerPath("fellow", "user-repo", withIdentity("/srv/git/app"), "/home/u")).toBe(
      "/home/u/.agents/config/fellow/user-repo/srv/git/app/config.json",
    );
  });

  test("an identity that would leave the folder has no path, whatever produced it", () => {
    for (const identity of ["../../../../../w/r/.agents/config/fellow", "evil/../../../../../tmp/x", ".."]) {
      expect(layerPath("fellow", "user-repo", withIdentity(identity), "/home/u")).toBeNull();
    }
  });
});

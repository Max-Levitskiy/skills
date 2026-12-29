#!/usr/bin/env bun
// What changed about who publishes an npm dependency and what it brings, for every package an
// update adds or moves. Read-only: it asks the public registry and OSV, and installs nothing.
//
//   bun update-trust.ts --range <base>..<head> [--repo <dir>]   # from the lockfile diff
//   bun update-trust.ts <pkg>@<old>..<new> <pkg>@<new>...       # named, the second form is an addition
//   options: --min-age-days <n> (default 3), --at <ISO time> (judge as of then, default now)
//
// Needs a Bun that has Bun.JSONC and Bun.YAML.
// Exit 0: nothing flagged. 10: at least one flag. 1: something was not looked up, so the answer is incomplete.

export type Move = { name: string; from: string | null; to: string };
type Version = {
  license?: unknown;
  scripts?: Record<string, string>;
  hasInstallScript?: boolean;
  maintainers?: { name: string }[];
  _npmUser?: { name: string };
  deprecated?: string;
};
export type Packument = { time: Record<string, string>; versions: Record<string, Version> };
export type Advisory = { id: string; published?: string; withdrawn?: string; summary?: string };

type NpmEntry = { name?: string; version?: string; resolved?: string; link?: boolean };
type PnpmResolution = { tarball?: string; repo?: string };

const LOCKFILES = /(^|\/)(bun\.lock|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml)$/;
const UNREAD_LOCKFILES = /(^|\/)(yarn\.lock|bun\.lockb)$/;
const PUBLIC = "https://registry.npmjs.org/";
const DAY = 86_400_000;

/** Split `name@version` at its first `@` past the first character: past the scope's own, and before any in a URL. */
function splitSpec(spec: string): [string, string] | null {
  const at = spec.indexOf("@", 1);
  return at > 0 ? [spec.slice(0, at), spec.slice(at + 1)] : null;
}

const isRegistryVersion = (v: string) => /^\d+\.\d+\.\d+[-+.\w]*$/.test(v);

/** What a lockfile resolves: versions from the public registry, and whatever comes from elsewhere. */
export type Resolved = { registry: Map<string, Set<string>>; elsewhere: Set<string> };

/** Throws on a format it cannot read: an unread lockfile must never look like an unchanged one. */
export function resolved(path: string, text: string): Resolved {
  const registry = new Map<string, Set<string>>();
  const elsewhere = new Set<string>();
  const add = (name: string, version: string, source: string | undefined) => {
    if (/^(workspace|link|file|root):/.test(version)) return;
    if (source || !isRegistryVersion(version)) elsewhere.add(`${name}@${version}${source ? ` from ${source}` : ""}`);
    else registry.set(name, (registry.get(name) ?? new Set()).add(version));
  };
  const foreign = (url: unknown) => (typeof url === "string" && url !== "" && !url.startsWith(PUBLIC) ? url : undefined);

  if (path.endsWith("bun.lock")) {
    const lock = Bun.JSONC.parse(text) as { packages?: Record<string, [string, ...unknown[]]> };
    if (!lock.packages) throw new Error(`${path}: no "packages" section`);
    for (const [spec, source] of Object.values(lock.packages)) {
      // The second item is the registry's URL, empty for the default one.
      const parts = splitSpec(spec);
      if (parts) add(...parts, foreign(source));
    }
  } else if (path.endsWith(".json")) {
    const lock = JSON.parse(text) as { packages?: Record<string, NpmEntry> };
    if (!lock.packages) throw new Error(`${path}: lockfileVersion 1 is not supported`);
    for (const [key, entry] of Object.entries(lock.packages)) {
      const name = entry.name ?? key.split("node_modules/").at(-1);
      if (key.includes("node_modules/") && name && entry.version && !entry.link) add(name, entry.version, foreign(entry.resolved));
    }
  } else {
    const lock = Bun.YAML.parse(text) as { lockfileVersion?: unknown; packages?: Record<string, { resolution?: PnpmResolution }> };
    if (!(Number.parseFloat(String(lock?.lockfileVersion)) >= 6)) {
      throw new Error(`${path}: lockfileVersion ${lock?.lockfileVersion} is not supported, 6 and later are`);
    }
    for (const [key, entry] of Object.entries(lock.packages ?? {})) {
      const parts = splitSpec(key.replace(/^\//, "").replace(/\(.*$/, ""));
      if (!parts) throw new Error(`${path}: cannot read the package "${key}"`);
      add(...parts, foreign(entry.resolution?.tarball ?? entry.resolution?.repo));
    }
  }
  return { registry, elsewhere };
}

const newest = (versions: string[]) => versions.sort(Bun.semver.order).at(-1) ?? null;

/** Versions the new lockfile has and the old one lacks, each against the nearest version it replaces. */
export function moves(before: Map<string, Set<string>>, after: Map<string, Set<string>>): Move[] {
  const out: Move[] = [];
  for (const [name, versions] of after) {
    const old = [...(before.get(name) ?? [])];
    for (const to of versions) {
      if (old.includes(to)) continue;
      const gone = old.filter((v) => !versions.has(v));
      const pool = gone.length > 0 ? gone : old;
      const below = pool.filter((v) => Bun.semver.order(v, to) < 0);
      out.push({ name, from: newest(below) ?? newest(pool), to });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

const installScripts = (v: Version) =>
  ["preinstall", "install", "postinstall"].flatMap((k) => (v.scripts?.[k] ? [`${k}: ${v.scripts[k]}`] : []));
const licenseOf = (v: Version) =>
  typeof v.license === "string" ? v.license : ((v.license as { type?: string } | undefined)?.type ?? "none stated");
const names = (v: Version) => (v.maintainers ?? []).map((m) => m.name).sort();

/** The flags for one move. An empty list means nothing to ask about. */
export function flags(move: Move, doc: Packument, advisories: Advisory[], at: number, minAgeDays: number): string[] {
  const next = doc.versions[move.to];
  const publishedAt = Date.parse(doc.time[move.to] ?? "");
  if (!next || Number.isNaN(publishedAt)) return ["not on the registry: unpublished, or never there"];
  const prev = move.from ? doc.versions[move.from] : undefined;
  const out: string[] = [];

  const age = (at - publishedAt) / DAY;
  if (age < minAgeDays) {
    out.push(`released ${age.toFixed(1)} days ago, ${minAgeDays} reached at ${new Date(publishedAt + minAgeDays * DAY).toISOString()}`);
  }
  if (next.deprecated) out.push(`deprecated: ${next.deprecated}`);

  const scripts = installScripts(next);
  if (scripts.length === 0 && next.hasInstallScript) scripts.push("a native build (binding.gyp)");
  if (!move.from) {
    const first = Date.parse(doc.time.created ?? "");
    out.push(`new to the tree, by ${next._npmUser?.name ?? "an unknown publisher"}, first published ${new Date(first).toISOString().slice(0, 10)}, ${licenseOf(next)}`);
    if (scripts.length > 0) out.push(`install script: ${scripts.join("; ")}`);
  } else if (!prev) {
    out.push(`${move.from} is no longer on the registry, so nothing could be compared`);
    if (scripts.length > 0) out.push(`install script: ${scripts.join("; ")}`);
  } else {
    const before = installScripts(prev);
    if (before.length === 0 && prev.hasInstallScript) before.push("a native build (binding.gyp)");
    const added = scripts.filter((s) => !before.includes(s));
    if (added.length > 0) out.push(`new or changed install script: ${added.join("; ")}`);
    if (licenseOf(prev) !== licenseOf(next)) out.push(`license ${licenseOf(prev)} -> ${licenseOf(next)}`);
    if (prev._npmUser?.name !== next._npmUser?.name) {
      out.push(`publisher ${prev._npmUser?.name ?? "unknown"} -> ${next._npmUser?.name ?? "unknown"}`);
    }
    const [was, is] = [names(prev), names(next)];
    const joined = is.filter((n) => !was.includes(n));
    const left = was.filter((n) => !is.includes(n));
    if (joined.length + left.length > 0) {
      out.push(`maintainers ${[...joined.map((n) => `+${n}`), ...left.map((n) => `-${n}`)].join(" ")}`);
    }
  }
  for (const a of advisories) {
    if (Date.parse(a.withdrawn ?? "") <= at || Date.parse(a.published ?? "") > at) continue;
    out.push(`advisory ${a.id}: ${a.summary ?? "no summary"}`);
  }
  return out;
}

async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function check(move: Move, at: number, minAgeDays: number): Promise<{ move: Move; flags: string[]; failed?: string }> {
  try {
    const doc = (await getJson(`https://registry.npmjs.org/${move.name.replace("/", "%2f")}`)) as Packument;
    const osv = (await getJson("https://api.osv.dev/v1/query", {
      method: "POST",
      body: JSON.stringify({ version: move.to, package: { name: move.name, ecosystem: "npm" } }),
    })) as { vulns?: Advisory[] };
    return { move, flags: flags(move, doc, osv.vulns ?? [], at, minAgeDays) };
  } catch (error) {
    return { move, flags: [], failed: error instanceof Error ? error.message : String(error) };
  }
}

function git(repo: string, ...args: string[]): string | null {
  const r = Bun.spawnSync(["git", "-C", repo, ...args], { stdout: "pipe", stderr: "pipe" });
  return r.exitCode === 0 ? r.stdout.toString() : null;
}

function die(message: string): never {
  console.error(`update-trust: ${message}`);
  process.exit(1);
}

export function fromRange(repo: string, range: string): { list: Move[]; unexamined: string[] } {
  const [tip, head] = range.split("..");
  if (!tip || !head) die(`--range takes <base>..<head>, not "${range}"`);
  // A branch behind its base would otherwise seem to downgrade whatever the base has since moved.
  const base = git(repo, "merge-base", tip, head)?.trim() ?? die(`no merge base of ${tip} and ${head} in ${repo}`);
  const changed = git(repo, "diff", "--name-only", base, head) ?? die(`git diff ${base} ${head} failed in ${repo}`);
  const paths = changed.split("\n");
  const locks = paths.filter((p) => LOCKFILES.test(p));
  const unexamined = paths
    .filter((p) => UNREAD_LOCKFILES.test(p) && git(repo, "cat-file", "-e", `${head}:${p}`) !== null)
    .map((p) => `every package in ${p}: format not supported`);
  if (locks.length + unexamined.length === 0) die("no lockfile this script reads changed in the range: name the packages instead");
  const list = locks.flatMap((path) => {
    const read = (ref: string): Resolved => {
      const text = git(repo, "show", `${ref}:${path}`);
      return text === null ? { registry: new Map(), elsewhere: new Set() } : resolved(path, text);
    };
    const [before, after] = [read(base), read(head)];
    unexamined.push(...[...after.elsewhere].filter((e) => !before.elsewhere.has(e)));
    return moves(before.registry, after.registry);
  });
  return { list, unexamined };
}

async function main(argv: string[]): Promise<number> {
  if (!Bun.JSONC || !Bun.YAML) die(`needs a Bun with Bun.JSONC and Bun.YAML, and this is ${Bun.version}: run bun upgrade`);
  const opts: Record<string, string> = { repo: ".", "min-age-days": "3" };
  const specs: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) {
      specs.push(arg);
      continue;
    }
    const key = arg.slice(2);
    if (!["range", "repo", "min-age-days", "at"].includes(key)) die(`unknown option ${arg}`);
    opts[key] = argv[++i] ?? die(`${arg} needs a value`);
  }
  const at = opts.at ? Date.parse(opts.at) : Date.now();
  const minAge = Number(opts["min-age-days"]);
  if (Number.isNaN(at) || Number.isNaN(minAge)) die("--at takes an ISO time and --min-age-days a number");

  const list = specs.map((spec): Move => {
    const [name, versions] = splitSpec(spec) ?? die(`"${spec}" is not <pkg>@<old>..<new>`);
    const [first, second] = versions.split("..");
    return second ? { name, from: first!, to: second } : { name, from: null, to: first! };
  });
  const unexamined: string[] = [];
  if (opts.range) {
    const found = fromRange(opts.repo!, opts.range);
    list.push(...found.list);
    unexamined.push(...found.unexamined);
  }
  if (list.length + unexamined.length === 0) {
    if (!opts.range) die("give --range <base>..<head>, or <pkg>@<old>..<new>");
    console.log("The lockfile diff adds or moves no registry package.");
    return 0;
  }

  const results: Awaited<ReturnType<typeof check>>[] = [];
  const queue = [...list];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let m = queue.shift(); m; m = queue.shift()) results.push(await check(m, at, minAge));
    }),
  );
  results.sort((a, b) => a.move.name.localeCompare(b.move.name));

  const label = (m: Move) => `${m.name} ${m.from ?? "(new)"} -> ${m.to}`;
  const flagged = results.filter((r) => r.flags.length > 0);
  const failed = results.filter((r) => r.failed);
  console.log(`${results.length} packages added or moved, ${flagged.length} flagged, ${failed.length} not looked up`);
  for (const r of flagged) console.log(`\n${label(r.move)}\n${r.flags.map((f) => `  - ${f}`).join("\n")}`);
  if (failed.length > 0) console.log(`\nNOT LOOKED UP (private, or the lookup failed):`);
  for (const r of failed) console.log(`  ${label(r.move)}: ${r.failed}`);
  if (unexamined.length > 0) console.log(`\nNOT EXAMINED (not from the public npm registry, check the source by hand):`);
  for (const u of unexamined) console.log(`  ${u}`);
  const clean = results.filter((r) => r.flags.length === 0 && !r.failed);
  if (clean.length > 0) console.log(`\nNothing flagged: ${clean.map((r) => label(r.move)).join(", ")}`);
  return failed.length + unexamined.length > 0 ? 1 : flagged.length > 0 ? 10 : 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));

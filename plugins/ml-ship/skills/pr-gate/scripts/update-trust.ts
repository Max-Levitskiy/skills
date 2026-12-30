#!/usr/bin/env bun
// What changed about who publishes an npm dependency and what it brings, for every package an
// update adds or moves. Read-only: it asks the public registry and OSV, and installs nothing.
//
//   bun update-trust.ts --range <base>..<head> [--repo <dir>]   # from the lockfile diff
//   bun update-trust.ts <pkg>@<old>..<new> <pkg>@<new>...       # named, the second form is an addition;
//                                                               # reads no lockfile, so never exits 0
//   options: --min-age-days <n> (default 3), --at <ISO time> (judge as of then, default now),
//            --public <item>,... (names you know are public: a scope, a package, or `unscoped`)
//
// A name leaves this machine only when the lockfile or the repo's own config shows it is on the
// public registry, or you gave it here. Whatever else changed is listed as not examined.
// Needs a Bun that has Bun.JSONC and Bun.YAML.
// Exit 0: nothing flagged. 10: at least one flag. 1: something was not examined, so the answer is incomplete.

/** One locked copy of a package. Several can share a version. */
export type Artifact = { tarball?: string; integrity?: string };
/** `from` equals `to` when only the locked artifact changed. */
export type Move = { name: string; from: string | null; to: string; artifacts?: Artifact[] };
type Version = {
  license?: unknown;
  scripts?: Record<string, string>;
  maintainers?: { name: string }[];
  _npmUser?: { name: string };
  deprecated?: string;
  dist?: { tarball?: string; integrity?: string; shasum?: string };
};
export type Packument = { time: Record<string, string>; versions: Record<string, Version> };
export type Advisory = { id: string; published?: string; withdrawn?: string; summary?: string };

type NpmEntry = { name?: string; version?: string; resolved?: string; integrity?: string; link?: boolean; inBundle?: boolean };
type PnpmSource = { tarball?: string; repo?: string; integrity?: string };
type PnpmLock = { lockfileVersion?: unknown; packages?: Record<string, PnpmSource & { resolution?: PnpmSource }> };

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
const scopeOf = (name: string) => (name.startsWith("@") ? name.split("/")[0]! : "unscoped");

/** Where names with no registry in the lockfile come from: a scope, a package or `unscoped`, to its registry's URL. */
export type Registries = Map<string, string>;

/** What a repo's own config states. Silence settles nothing: a user's or CI's config can still redirect a name. */
export function registries(npmrc: string | null, pnpmWorkspace: string | null): Registries {
  const found: Registries = new Map();
  const set = (key: string, url: unknown) => {
    if (typeof url === "string") found.set(key === "default" ? "unscoped" : key, `${url.replace(/\/+$/, "")}/`);
  };
  const yaml = (pnpmWorkspace ? Bun.YAML.parse(pnpmWorkspace) : null) as { registry?: unknown; registries?: Record<string, unknown> } | null;
  for (const [key, url] of Object.entries({ default: yaml?.registry, ...yaml?.registries })) set(key, url);
  for (const m of (npmrc ?? "").matchAll(/^\s*(?:(@[^:\s]+):)?registry\s*=\s*"?([^"\s]+)"?/gm)) set(m[1] ?? "default", m[2]);
  return found;
}

/** What a lockfile resolves: artifacts shown to be on the public registry, and a line for each of the rest. */
export type Resolved = { registry: Map<string, Map<string, Artifact[]>>; elsewhere: Set<string>; undecided: Set<string> };

/** Throws on a format it cannot read: an unread lockfile must never look like an unchanged one. */
export function resolved(path: string, text: string, known: Registries = new Map()): Resolved {
  const out: Resolved = { registry: new Map(), elsewhere: new Set(), undecided: new Set() };
  /** `source` is the URL the lockfile gives, PUBLIC when its format implies that, or undefined when it says nothing. */
  const add = (name: string, version: string, source: string | undefined, integrity: string | undefined) => {
    if (/^(workspace|link|root):/.test(version)) return;
    const pin = integrity ? ` (${integrity})` : "";
    if (!isRegistryVersion(version)) {
      out.elsewhere.add(`${name}@${version}${source && !version.includes(source) ? ` from ${source}` : ""}${pin}`);
      return;
    }
    const from = source ?? known.get(name) ?? known.get(scopeOf(name));
    if (from === undefined) out.undecided.add(`${name}@${version}${pin}`);
    else if (!from.startsWith(PUBLIC)) out.elsewhere.add(`${name}@${version} from ${from}${pin}`);
    else {
      const versions = out.registry.get(name) ?? new Map<string, Artifact[]>();
      const tarball = source && source !== PUBLIC ? source : undefined;
      versions.set(version, [...(versions.get(version) ?? []), { tarball, integrity }]);
      out.registry.set(name, versions);
    }
  };
  /** A folder name that installs another package is how an alias looks, and a swap. */
  const alias = (installedAs: string, name: string, version: string) => {
    if (installedAs !== name) out.elsewhere.add(`${installedAs} installs ${name}@${version}: an alias, check it is meant`);
  };

  if (path.endsWith("bun.lock")) {
    const lock = Bun.JSONC.parse(text) as { packages?: Record<string, [string, ...unknown[]]> };
    if (!lock.packages) throw new Error('no "packages" section');
    for (const [key, [spec, source, , integrity]] of Object.entries(lock.packages)) {
      const parts = splitSpec(spec);
      if (!parts) throw new Error(`cannot read the package "${spec}"`);
      // A registry package is [spec, URL, info, integrity], with an empty URL for the public registry.
      const fromRegistry = typeof source === "string" && typeof integrity === "string";
      if (isRegistryVersion(parts[1]) && !fromRegistry) throw new Error(`cannot read the source of "${spec}"`);
      add(...parts, fromRegistry ? source || PUBLIC : undefined, fromRegistry ? integrity : undefined);
      if (fromRegistry) alias(/(?:@[^/]+\/)?[^/]+$/.exec(key)?.[0] ?? key, ...parts);
    }
  } else if (path.endsWith(".json")) {
    const lock = JSON.parse(text) as { packages?: Record<string, NpmEntry> };
    if (!lock.packages) throw new Error("lockfileVersion 1 is not supported");
    for (const [key, entry] of Object.entries(lock.packages)) {
      if (!key.includes("node_modules/") || entry.link || !entry.version) continue;
      const installedAs = key.split("node_modules/").at(-1)!;
      const name = entry.name ?? installedAs;
      if (entry.inBundle && !entry.resolved) out.elsewhere.add(`${name}@${entry.version} bundled inside ${key.split("/node_modules/")[0]}`);
      else add(name, entry.version, entry.resolved, entry.integrity);
      alias(installedAs, name, entry.version);
    }
  } else {
    // pnpm writes one document, or two when the repo pins its package manager.
    const parsed = Bun.YAML.parse(text) as PnpmLock | PnpmLock[];
    for (const lock of Array.isArray(parsed) ? parsed : [parsed]) {
      if (!(Number.parseFloat(String(lock?.lockfileVersion)) >= 6)) {
        throw new Error(`lockfileVersion ${lock?.lockfileVersion} is not supported, 6 and later are`);
      }
      for (const [key, entry] of Object.entries(lock.packages ?? {})) {
        const parts = splitSpec(key.replace(/^\//, "").replace(/\(.*$/, ""));
        if (!parts) throw new Error(`cannot read the package "${key}"`);
        const source = entry.resolution ?? entry;
        add(...parts, source.tarball ?? source.repo, source.integrity);
      }
    }
  }
  return out;
}

const newest = (versions: string[]) => versions.sort(Bun.semver.order).at(-1) ?? null;
const pinOf = (a: Artifact) => `${a.tarball ?? ""} ${a.integrity ?? ""}`;

/** Versions the new lockfile adds, each against the nearest it replaces, and versions whose locked artifact changed. */
export function moves(before: Resolved["registry"], after: Resolved["registry"]): Move[] {
  const out: Move[] = [];
  for (const [name, versions] of after) {
    const old = before.get(name) ?? new Map<string, Artifact[]>();
    for (const [to, artifacts] of versions) {
      const was = old.get(to);
      if (was) {
        const pins = new Set(was.map(pinOf));
        if (artifacts.some((a) => !pins.has(pinOf(a)))) out.push({ name, from: to, to, artifacts });
        continue;
      }
      const gone = [...old.keys()].filter((v) => !versions.has(v));
      const pool = gone.length > 0 ? gone : [...old.keys()];
      const below = pool.filter((v) => Bun.semver.order(v, to) < 0);
      out.push({ name, from: newest(below) ?? newest(pool), to, artifacts });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** What the lockfile installs that is not the artifact the registry has for that name and version. */
function swapped(artifacts: Artifact[], dist: Version["dist"]): string[] {
  const published = new Set((dist?.integrity ?? "").split(/\s+/).filter(Boolean));
  if (dist?.shasum) published.add(`sha1-${Buffer.from(dist.shasum, "hex").toString("base64")}`);
  const out = artifacts.flatMap(({ tarball, integrity }) => [
    ...(tarball && tarball !== dist?.tarball ? [`THE LOCKFILE INSTALLS ANOTHER TARBALL: ${tarball}, the registry has ${dist?.tarball}`] : []),
    ...(!integrity ? ["the lockfile pins no integrity"] : []),
    ...(integrity && !integrity.split(/\s+/).every((i) => published.has(i)) ? [`THE LOCKED INTEGRITY IS NOT THE REGISTRY'S: ${integrity}`] : []),
  ]);
  return [...new Set(out)];
}

const installScripts = (v: Version) =>
  ["preinstall", "install", "postinstall"].flatMap((k) => (v.scripts?.[k] ? [`${k}: ${v.scripts[k]}`] : []));
const licenseOf = (v: Version) =>
  typeof v.license === "string" ? v.license : ((v.license as { type?: string } | undefined)?.type ?? "none stated");
const names = (v: Version) => (v.maintainers ?? []).map((m) => m.name).sort();

export type Facts = {
  doc: Packument;
  /** Versions npm says run something on install, a native build with no script of its own included. */
  runsOnInstall: Set<string>;
  /** Advisories for the version moved to, and for the one moved from. */
  advisories: { to: Advisory[]; from: Advisory[] };
};

/** `flags` are questions to answer. `notes` are facts that raise none. */
export function judge(move: Move, facts: Facts, at: number, minAgeDays: number): { flags: string[]; notes: string[] } {
  const { doc, runsOnInstall } = facts;
  const next = doc.versions[move.to];
  const publishedAt = Date.parse(doc.time[move.to] ?? "");
  if (!next || Number.isNaN(publishedAt)) return { flags: ["not on the registry: unpublished, or never there"], notes: [] };
  const prev = move.from ? doc.versions[move.from] : undefined;
  const flags = swapped(move.artifacts ?? [], next.dist);
  const notes: string[] = [];

  const age = (at - publishedAt) / DAY;
  if (age < minAgeDays) {
    flags.push(`released ${age.toFixed(1)} days ago, ${minAgeDays} reached at ${new Date(publishedAt + minAgeDays * DAY).toISOString()}`);
  }
  if (next.deprecated) flags.push(`deprecated: ${next.deprecated}`);

  const scriptsOf = (version: string, v: Version) => {
    const scripts = installScripts(v);
    return scripts.length === 0 && runsOnInstall.has(version) ? ["a native build"] : scripts;
  };
  const scripts = scriptsOf(move.to, next).join("; ");
  if (scripts) {
    const same = move.from !== null && prev !== undefined && scriptsOf(move.from, prev).join("; ") === scripts;
    flags.push(same ? `runs on install, by the same command as before (${scripts}): diff the files it runs` : `new or changed install script: ${scripts}`);
  }
  if (!move.from) {
    const first = new Date(Date.parse(doc.time.created ?? "")).toISOString().slice(0, 10);
    flags.push(`new to the tree, by ${next._npmUser?.name ?? "an unknown publisher"}, first published ${first}, ${licenseOf(next)}`);
  } else if (!prev) {
    flags.push(`${move.from} is no longer on the registry, so nothing could be compared`);
  } else {
    if (licenseOf(prev) !== licenseOf(next)) flags.push(`license ${licenseOf(prev)} -> ${licenseOf(next)}`);
    if (prev._npmUser?.name !== next._npmUser?.name) {
      flags.push(`publisher ${prev._npmUser?.name ?? "unknown"} -> ${next._npmUser?.name ?? "unknown"}`);
    }
    const [was, is] = [names(prev), names(next)];
    const changes = [...is.filter((n) => !was.includes(n)).map((n) => `+${n}`), ...was.filter((n) => !is.includes(n)).map((n) => `-${n}`)];
    if (changes.length > 0) flags.push(`maintainers ${changes.join(" ")}`);
  }

  const active = (list: Advisory[]) => list.filter((a) => !(Date.parse(a.withdrawn ?? "") <= at) && !(Date.parse(a.published ?? "") > at));
  const [now, then] = [active(facts.advisories.to), active(facts.advisories.from)];
  const has = (list: Advisory[], a: Advisory) => list.some((b) => b.id === a.id);
  for (const a of now.filter((a) => !has(then, a))) flags.push(`advisory ${a.id}, not in ${move.from ?? "the tree before"}: ${a.summary ?? "no summary"}`);
  const kept = now.filter((a) => has(then, a)).map((a) => a.id);
  const fixed = then.filter((a) => !has(now, a)).map((a) => a.id);
  if (fixed.length > 0) notes.push(`fixes ${fixed.length} advisories of ${move.from}: ${fixed.join(", ")}`);
  if (kept.length > 0) notes.push(`${kept.length} advisories in both versions: ${kept.join(", ")}`);
  return { flags, notes };
}

async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function advisories(name: string, version: string): Promise<Advisory[]> {
  const found: Advisory[] = [];
  for (let page: string | undefined = ""; page !== undefined; ) {
    const body = { version, package: { name, ecosystem: "npm" }, ...(page ? { page_token: page } : {}) };
    const osv = (await getJson("https://api.osv.dev/v1/query", { method: "POST", body: JSON.stringify(body) })) as {
      vulns?: Advisory[];
      next_page_token?: string;
    };
    found.push(...(osv.vulns ?? []));
    page = osv.next_page_token || undefined;
  }
  return found;
}

export type Result = { move: Move; flags: string[]; notes: string[]; failed?: string };

async function check(move: Move, at: number, minAgeDays: number): Promise<Result> {
  const url = `${PUBLIC}${move.name.replace("/", "%2f")}`;
  try {
    // Only the abbreviated document says which versions run something on install.
    const [doc, short, to, from] = await Promise.all([
      getJson(url) as Promise<Packument>,
      getJson(url, { headers: { Accept: "application/vnd.npm.install-v1+json" } }) as Promise<{ versions: Record<string, { hasInstallScript?: boolean }> }>,
      advisories(move.name, move.to),
      move.from && move.from !== move.to ? advisories(move.name, move.from) : [],
    ]);
    const runsOnInstall = new Set(Object.entries(short.versions).flatMap(([v, d]) => (d.hasInstallScript ? [v] : [])));
    return { move, ...judge(move, { doc, runsOnInstall, advisories: { to, from: move.from === move.to ? to : from } }, at, minAgeDays) };
  } catch (error) {
    return { move, flags: [], notes: [], failed: messageOf(error) };
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function git(repo: string, ...args: string[]): string | null {
  const r = Bun.spawnSync(["git", "-C", repo, ...args], { stdout: "pipe", stderr: "pipe" });
  return r.exitCode === 0 ? r.stdout.toString() : null;
}

function die(message: string): never {
  console.error(`update-trust: ${message}`);
  process.exit(1);
}

export function fromRange(repo: string, range: string, stated: string[] = []): { list: Move[]; unexamined: string[] } {
  // Three dots mean the same here: the merge base is taken either way.
  const [tip, head, extra] = range.split(/\.{2,3}/);
  if (!tip || !head || extra !== undefined) die(`--range takes <base>..<head>, not "${range}"`);
  // A branch behind its base would otherwise seem to downgrade whatever the base has since moved.
  const base = git(repo, "merge-base", tip, head)?.trim() ?? die(`no merge base of ${tip} and ${head} in ${repo}`);
  // -z, or git quotes a path that is not ASCII and no pattern matches it.
  const changed = git(repo, "diff", "-z", "--name-only", base, head) ?? die(`git diff ${base} ${head} failed in ${repo}`);
  const paths = changed.split("\0");
  const show = (ref: string, path: string) => git(repo, "show", `${ref}:${path}`);
  const locks = paths.filter((p) => LOCKFILES.test(p));
  const unexamined = paths
    .filter((p) => UNREAD_LOCKFILES.test(p) && git(repo, "cat-file", "-e", `${head}:${p}`) !== null)
    .map((p) => `every package in ${p}: format not supported`);
  if (locks.length + unexamined.length === 0) die("no lockfile this script reads changed in the range: name the packages instead");

  const list = locks.flatMap((path) => {
    const read = (ref: string): Resolved => {
      const text = show(ref, path);
      if (text === null) return { registry: new Map(), elsewhere: new Set(), undecided: new Set() };
      const dir = path.slice(0, path.lastIndexOf("/") + 1);
      const config = (file: string) => show(ref, `${dir}${file}`) ?? show(ref, file);
      const known = registries(config(".npmrc"), config("pnpm-workspace.yaml"));
      for (const item of stated) if (!known.has(item)) known.set(item, PUBLIC);
      return resolved(path, text, known);
    };
    try {
      const [before, after] = [read(base), read(head)];
      unexamined.push(...[...after.elsewhere].filter((e) => !before.elsewhere.has(e)));
      const open = [...after.undecided].filter((e) => !before.undecided.has(e));
      unexamined.push(...open.map((e) => `${e}: ${path} does not say which registry it is from, so its name was not sent`));
      return moves(before.registry, after.registry);
    } catch (error) {
      unexamined.push(`every package in ${path}: ${messageOf(error)}`);
      return [];
    }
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
    if (!["range", "repo", "min-age-days", "at", "public"].includes(key)) die(`unknown option ${arg}`);
    opts[key] = argv[++i] || die(`${arg} needs a value`);
  }
  const at = opts.at ? Date.parse(opts.at) : Date.now();
  const minAge = Number(opts["min-age-days"]!.trim() || "none");
  if (Number.isNaN(at) || !(minAge >= 0)) die("--at takes an ISO time and --min-age-days a number");

  const list = specs.map((spec): Move => {
    const [name, versions] = splitSpec(spec) ?? die(`"${spec}" is not <pkg>@<old>..<new>`);
    const [first, second] = versions.split("..");
    return second ? { name, from: first!, to: second } : { name, from: null, to: first! };
  });
  const unexamined: string[] = [];
  if (opts.range) {
    const found = fromRange(opts.repo!, opts.range, opts.public?.split(",").map((s) => s.trim()));
    list.push(...found.list);
    unexamined.push(...found.unexamined);
  }
  if (list.length + unexamined.length === 0) {
    if (!opts.range) die("give --range <base>..<head>, or <pkg>@<old>..<new>");
    console.log("The lockfile diff adds, moves or re-pins no package.");
    return 0;
  }

  const results: Result[] = [];
  const queue = [...list];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let m = queue.shift(); m; m = queue.shift()) results.push(await check(m, at, minAge));
    }),
  );
  results.sort((a, b) => a.move.name.localeCompare(b.move.name));

  const { text, code } = report(results, unexamined);
  console.log(text);
  return code;
}

/** What to print, and the exit code. A package named on the command line came with no lockfile to compare. */
export function report(results: Result[], unexamined: string[]): { text: string; code: number } {
  const label = (m: Move) => (m.from === m.to ? `${m.name} ${m.to} (same version, locked artifact changed)` : `${m.name} ${m.from ?? "(new)"} -> ${m.to}`);
  const lines = (items: string[]) => items.map((i) => `  - ${i}`).join("\n");
  const flagged = results.filter((r) => r.flags.length > 0);
  const failed = results.filter((r) => r.failed);
  const clean = results.filter((r) => r.flags.length === 0 && !r.failed && r.move.artifacts);
  const open = [
    ...failed.map((r) => `${label(r.move)}: lookup failed, ${r.failed}`),
    ...results.filter((r) => !r.failed && !r.move.artifacts).map((r) => `${label(r.move)}: LOCKED ARTIFACT NOT COMPARED, only --range reads the lockfile${r.flags.length === 0 ? ". The registry side raised nothing" : ""}`),
    ...unexamined,
  ];
  const out = [`${results.length} packages added, moved or re-pinned, ${flagged.length} flagged, ${open.length} not examined or only in part`];
  for (const r of flagged) out.push(`\n${label(r.move)}\n${lines(r.flags)}`);
  if (open.length > 0) out.push(`\nNOT EXAMINED, check each by hand:\n${lines(open)}`);
  const notes = results.filter((r) => r.notes.length > 0);
  if (notes.length > 0) out.push(`\nFor information:\n${lines(notes.flatMap((r) => r.notes.map((n) => `${r.move.name} ${r.move.to} ${n}`)))}`);
  if (clean.length > 0) out.push(`\nNothing flagged: ${clean.map((r) => label(r.move)).join(", ")}`);
  return { text: out.join("\n"), code: open.length > 0 ? 1 : flagged.length > 0 ? 10 : 0 };
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));

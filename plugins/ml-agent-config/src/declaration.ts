// Reading and validating a component's declaration.
//
// D2: `agent-config.json` at the plugin root, or at `skills/<skill>/` for a plugin that holds
// several tools, one per ACS `<name>`, required for `start`. It holds
// the author's questions; config holds the user's answers, and the difference between them is the
// list of what is not yet set up. Absence meaning "nothing is required" was rejected, because it
// makes a typo'd name indistinguishable from a legitimately empty declaration.
//
// D4: the declaration is found by scanning the plugin registry for a matching `name`. Two matches
// is an ambiguity error, never a guess.

import { dirname, isAbsolute, join, normalize } from "path";
import { existsSync, readFileSync, readdirSync } from "fs";
import { ConfigError, ownValueAt, type ConfigObject, type ConfigValue, type Layer } from "./layers";
import { personalSkillRoots, pluginInstalls, type DependencyKind, type Harness } from "./harness";
import { pathKind, resolveFileKey, type PathKind } from "./file-keys";
import { check, keySchema, keySchemaProblems, type Defs, type ValueSchema } from "./key-schema";

export const DECLARATION_FILE = "agent-config.json";
export const DECLARATION_VERSION = 2;
export const DEFAULT_ONBOARD_ACTION = "onboard";

export type Scalar = string | number | boolean;
/** A bare string is a dot-path meaning "truthy". An object is AND across its entries. */
export type WhenMatcher = string | Record<string, Scalar | Scalar[]>;

/** A key: what it means, where it is expected, and, as JSON Schema, what it holds (key-schema.ts). */
export interface KeyEntry extends ValueSchema {
  description: string;
  /** Advisory only: onboarding recommends it with a reason, writing elsewhere is permitted. */
  layer?: Layer | "context";
  /** The person's own answer, never the team's: a context team file refuses it. */
  personal?: boolean;
  /** Holds a path to a file: `load` answers it absolute, and refuses one that does not resolve (file-keys.ts). */
  file?: boolean;
  /** Holds a path to a folder, under the same rules as `file`. */
  folder?: boolean;
  default?: ConfigValue;
  /** Where the values it can take are listed: a script the component ships (`agent-config choices`). */
  choices?: Choices;
}

/**
 * A script beside the declaration that lists the values a key can take, for an editor to offer:
 * voices a speech API serves, models, anything a fixed enum cannot hold. `local`: the script lists
 * them all and the editor searches; `server`: the script is handed the search and answers it.
 */
export interface Choices {
  script: string;
  search?: "local" | "server";
}

/** The person's own answer, which a context keeps in its me file: a credential, or a key declared `personal`. */
export function isPersonalKey(path: string, entry: KeyEntry | undefined): boolean {
  return path.startsWith("credentials.") || entry?.personal === true;
}

export interface KeyGroup {
  when: WhenMatcher;
  action?: string;
  keys: Record<string, KeyEntry>;
}

export interface MarketplaceInstall {
  marketplace: string;
  url: string;
  plugin: string;
}

export interface ActionInstall {
  action: string;
}

export interface Dependency {
  kind: DependencyKind;
  install: MarketplaceInstall | ActionInstall;
}

export interface Declaration {
  version: number;
  name: string;
  schema?: {
    version?: number;
    keys?: Record<string, KeyEntry>;
    groups?: KeyGroup[];
    /** Schemas a key reaches with `"$ref": "#/$defs/<name>"`. */
    $defs?: Defs;
  };
  dependencies?: Record<string, Dependency>;
  registry?: { dirtyCheckout?: "refuse" | "allow" };
}

export interface FoundDeclaration {
  declaration: Declaration;
  /** The plugin root — `actions/` sits beside the declaration (D2). */
  dir: string;
  path: string;
  /** The component's config-shape version, defaulted for a declaration that omits it. */
  schemaVersion: number;
}

export function isMarketplaceInstall(install: Dependency["install"]): install is MarketplaceInstall {
  return "marketplace" in install;
}

export interface DeclaredKey {
  path: string;
  entry: KeyEntry;
  /** The conditional group it belongs to, or null when it is unconditional. */
  group: KeyGroup | null;
}

/** Every key the declaration mentions, unconditional ones first. */
export function declaredKeys(declaration: Declaration): DeclaredKey[] {
  const out: DeclaredKey[] = Object.entries(declaration.schema?.keys ?? {}).map(([path, entry]) => ({
    path,
    entry,
    group: null,
  }));
  for (const group of declaration.schema?.groups ?? []) {
    for (const [path, entry] of Object.entries(group.keys ?? {})) out.push({ path, entry, group });
  }
  return out;
}

/**
 * Where a config breaks the schemas its keys declare, one line each. A layer is `partial`: it may
 * leave out what another layer gives, and hold null where it blocks the ones under it.
 */
export function valueProblems(declaration: Declaration, config: ConfigObject, partial: boolean): { path: string; problems: string[] }[] {
  const defs = declaration.schema?.$defs ?? {};
  const out: { path: string; problems: string[] }[] = [];
  for (const { path, entry } of declaredKeys(declaration)) {
    const schema = keySchema(entry);
    const value = schema ? ownValueAt(config, path) : undefined;
    if (!schema || value === undefined) continue;
    const problems = check(value, schema, defs, path, partial);
    if (problems.length > 0) out.push({ path, problems });
  }
  return out;
}

/** Why a key's `choices` cannot be run, or null. The script stays inside the component's folder. */
function choicesProblem(choices: Choices): string | null {
  if (typeof choices !== "object" || choices === null) return "choices needs a script";
  if (typeof choices.script !== "string" || !choices.script) return "choices needs a script";
  if (isAbsolute(choices.script) || normalize(choices.script).split(/[\\/]/)[0] === "..") {
    return `script ${choices.script} is outside the declaration's folder`;
  }
  if (choices.search !== undefined && choices.search !== "local" && choices.search !== "server") {
    return `search is ${JSON.stringify(choices.search)}; it takes "local" or "server"`;
  }
  return null;
}

/** A file key holds one string, and its default ships inside the component. */
function fileKeyProblem(entry: KeyEntry, kind: PathKind, dir: string): string | null {
  if (entry.file === true && entry.folder === true) return "it is declared both `file` and `folder`";
  if (entry.type !== undefined && entry.type !== "string") return `its type is ${JSON.stringify(entry.type)}, and a path is a string`;
  if (entry.default === undefined) return null;
  const resolved = resolveFileKey("default", entry.default, { base: dir, trusted: false }, undefined, kind);
  return "problem" in resolved ? resolved.problem : null;
}

function validate(declaration: Declaration, expectedName: string, path: string): void {
  const fail = (message: string): never => {
    throw new ConfigError(`${path}: ${message}`);
  };

  if (declaration.version !== DECLARATION_VERSION) {
    fail(`declaration version is ${JSON.stringify(declaration.version)}; this CLI reads version ${DECLARATION_VERSION}`);
  }
  if (declaration.name !== expectedName) {
    fail(`declares name "${declaration.name}", but "${expectedName}" was asked for`);
  }

  const topLevel = declaration.schema?.keys ?? {};
  const defs = declaration.schema?.$defs ?? {};
  for (const { path: keyPath, entry } of declaredKeys(declaration)) {
    if (!entry || typeof entry.description !== "string" || !entry.description) {
      fail(`key "${keyPath}" needs a description — onboarding has nothing to ask without one`);
    }
    if (entry.choices !== undefined) {
      const problem = choicesProblem(entry.choices);
      if (problem) fail(`key "${keyPath}" has choices it cannot run: ${problem}`);
    }
    const kind = pathKind(entry);
    if (kind) {
      const problem = fileKeyProblem(entry, kind, dirname(path));
      if (problem) fail(`key "${keyPath}" is a ${kind} key it cannot resolve: ${problem}`);
    }
    const schema = keySchema(entry);
    if (!schema) continue;
    const problems = keySchemaProblems(schema, defs, keyPath);
    if (problems.length > 0) fail(`key "${keyPath}" has a schema it cannot read: ${problems.join("; ")}`);
    // A default is the whole value when no layer sets the key, so it is checked whole.
    if (entry.default !== undefined) {
      const wrong = check(entry.default, schema, defs, keyPath);
      if (wrong.length > 0) fail(`key "${keyPath}" has a default its schema refuses: ${wrong.join("; ")}`);
    }
  }

  for (const group of declaration.schema?.groups ?? []) {
    if (!group.when) fail("every group needs a `when`");
    const read = typeof group.when === "string" ? [group.when] : Object.keys(group.when);
    for (const dependencyPath of read) {
      // D2's one checkable rule against cycles: a `when` may only read an unconditional key.
      if (!(dependencyPath in topLevel)) {
        fail(`group condition reads "${dependencyPath}", which is not declared in schema.keys`);
      }
    }
  }

  for (const [name, dependency] of Object.entries(declaration.dependencies ?? {})) {
    if (dependency?.kind !== "skill" && dependency?.kind !== "agent") {
      fail(`dependency "${name}" needs kind "skill" or "agent"`);
    }
    const install = dependency.install;
    if (!install) fail(`dependency "${name}" needs an install source — it cannot be inferred (R1)`);
    if (isMarketplaceInstall(install)) {
      if (!install.marketplace || !install.url || !install.plugin) {
        fail(`dependency "${name}" needs marketplace, url and plugin in its install source`);
      }
    } else if (!install.action) {
      fail(`dependency "${name}" needs either a marketplace install source or an authored action`);
    }
    if ("version" in dependency) {
      fail(`dependency "${name}" carries a version. Skill dependencies are name-only, by design (R1)`);
    }
  }
}

function read(path: string, expectedName: string): FoundDeclaration {
  let declaration: Declaration;
  try {
    declaration = JSON.parse(readFileSync(path, "utf8")) as Declaration;
  } catch (error) {
    throw new ConfigError(`${path} is not valid JSON: ${(error as Error).message}`);
  }
  validate(declaration, expectedName, path);
  return {
    declaration,
    dir: dirname(path),
    path,
    schemaVersion: declaration.schema?.version ?? 1,
  };
}

/** Walk up from a directory the way `package.json` is found, for a checkout in no registry. */
function findUpwards(from: string): string | null {
  let cursor = from;
  for (;;) {
    const candidate = join(cursor, DECLARATION_FILE);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
}

/**
 * Where a plugin's declarations sit: its root, for a plugin that is one tool, and each
 * `skills/<skill>/`, for a plugin that holds several (`ml-workplace` holds fellow and atlassian).
 * Actions sit beside each one, so two tools in one plugin never share an `actions/`.
 */
export function declarationFiles(installPath: string): string[] {
  const found = [join(installPath, DECLARATION_FILE)].filter((path) => existsSync(path));
  let skills: string[] = [];
  try {
    skills = readdirSync(join(installPath, "skills")).sort();
  } catch {
    return found;
  }
  for (const skill of skills) {
    const candidate = join(installPath, "skills", skill, DECLARATION_FILE);
    if (existsSync(candidate)) found.push(candidate);
  }
  return found;
}

/** The name a declaration file claims, or null when it is not JSON or names nothing. */
function declaredName(path: string): string | null {
  try {
    const declared = JSON.parse(readFileSync(path, "utf8")) as { name?: unknown };
    return typeof declared.name === "string" && declared.name ? declared.name : null;
  } catch {
    return null;
  }
}

/**
 * Every installed plugin that ships a declaration, one entry per name, from the newest version of
 * each plugin. A file that is not JSON or names nothing is skipped: listing must not fail on
 * another component's broken file.
 */
export function listDeclarations(harness: Harness): { name: string; plugin: string; version: string; declaration: string }[] {
  const byName = new Map<string, { name: string; plugin: string; version: string; declaration: string }>();
  for (const install of pluginInstalls(harness)) {
    for (const candidate of declarationFiles(install.installPath)) {
      const name = declaredName(candidate);
      if (!name) continue;
      const slot = `${install.key}\u0000${name}`;
      const held = byName.get(slot);
      if (held && held.version.localeCompare(install.version, undefined, { numeric: true }) >= 0) continue;
      byName.set(slot, { name, plugin: install.key, version: install.version, declaration: candidate });
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Find the declaration for `name`. `--from` is the development override for a git checkout, which
 * appears in no registry; otherwise every installed plugin of the detected harness is scanned, then
 * the person's own skill folder of that name, so an installed plugin always wins.
 * Several versions of one plugin resolve to the newest, which is not a guess between authors;
 * two different plugins declaring one name is, and fails.
 */
export function findDeclaration(name: string, harness: Harness, from?: string): FoundDeclaration {
  if (from) {
    const path = findUpwards(from);
    if (!path) throw new ConfigError(`No ${DECLARATION_FILE} at or above ${from}`);
    return read(path, name);
  }

  const byPlugin = new Map<string, { version: string; paths: string[] }>();
  for (const install of pluginInstalls(harness)) {
    // A broken declaration belonging to another component is not this call's problem.
    const paths = declarationFiles(install.installPath).filter((candidate) => declaredName(candidate) === name);
    if (paths.length === 0) continue;
    const held = byPlugin.get(install.key);
    if (!held || held.version.localeCompare(install.version, undefined, { numeric: true }) < 0) {
      byPlugin.set(install.key, { version: install.version, paths });
    }
  }

  const matches = [...byPlugin.entries()];
  if (matches.length === 0) {
    const personal = personalSkillRoots(harness)
      .map((root) => join(root, name, DECLARATION_FILE))
      .find((path) => existsSync(path) && declaredName(path) === name);
    if (personal) return read(personal, name);
    throw new ConfigError(
      `No installed plugin declares the agent-config name "${name}". ` +
        `Every component needs an ${DECLARATION_FILE} at its plugin root or in its skill's folder. ` +
        `For a git checkout that is in no plugin registry, pass --from <dir>.`,
    );
  }
  if (matches.length > 1) {
    const where = matches.map(([key, match]) => `${key} (${match.paths.join(", ")})`).join(", ");
    throw new ConfigError(`The name "${name}" is declared by more than one installed plugin: ${where}`);
  }
  const [key, match] = matches[0];
  if (match.paths.length > 1) {
    throw new ConfigError(`The name "${name}" is declared more than once inside ${key}: ${match.paths.join(", ")}`);
  }
  return read(match.paths[0], name);
}

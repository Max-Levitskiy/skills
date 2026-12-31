#!/usr/bin/env bun
// Sort knip's unused exports by what to do with each (read-only).
//
//   bun split-unused.ts <knip.json> [--root DIR] [--since <earlier knip.json>]
//
// <knip.json> is the output of `knip --reporter json`, run in DIR (default: the current directory).
// --since keeps only what the earlier report does not have: what the edits in between stranded.
//
// This is a text match, not a parser, so every line is a lead. A recursive or overloaded function
// counts as used in its own file, and a use built from strings is not seen.

import { readFileSync } from "node:fs";
import { join } from "node:path";

type Entry = { name: string; line?: number };
type Issue = { file: string } & Record<string, unknown>;
type Report = { files?: string[]; issues: Issue[] };
export type Group = "dead" | "local" | "reexport" | "manual";
type Item = { kind: string; file: string; name: string; line?: number };

/** knip's JSON, whatever a package runner printed before it. */
export function parse(raw: string): Report {
  for (const { index } of raw.matchAll(/^\{/gm)) {
    try {
      const report = JSON.parse(raw.slice(index));
      if (Array.isArray(report.issues)) return report;
    } catch {}
  }
  throw new Error("no knip JSON report in the input (run knip with --reporter json)");
}

/** Every item in a report. knip 5 lists unused files at the top level, later versions per issue. */
export function items(report: Report): Item[] {
  const files = (report.files ?? []).map((file) => ({ kind: "files", file, name: file }));
  const rest = report.issues.flatMap((issue) =>
    Object.entries(issue).flatMap(([kind, list]) =>
      Array.isArray(list)
        ? (list as Entry[]).filter((e) => e?.name).map((e) => ({ kind, file: issue.file, name: e.name, line: e.line }))
        : [],
    ),
  );
  return [...files, ...rest];
}

/** Items the earlier report does not have. Lines move under edits, so they do not count. */
export function added(now: Item[], before: Item[]): Item[] {
  const key = (i: Item) => `${i.kind}\0${i.file}\0${i.name}`;
  const known = new Set(before.map(key));
  return now.filter((i) => !known.has(key(i)));
}

/** What an export reported unused is, judged from the text of its own file. */
export function classify(source: string, name: string): Group {
  if (name === "default") return "manual";
  // Strings are matched first, so that the // in a URL does not start a comment.
  let code = source.replace(
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\/.*|\/\*[\s\S]*?\*\//g,
    (_, text) => text ?? " ",
  );
  let local = name;
  let fromElsewhere = false;
  code = code.replace(/\bexport\s+(?:type\s+)?\{([^}]*)\}(\s*from\b)?/g, (_, list: string, from) => {
    for (const part of list.split(",")) {
      const [inner, outer = inner] = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/);
      if (outer !== name) continue;
      if (from) fromElsewhere = true;
      else local = inner!;
    }
    return " ";
  });
  if (fromElsewhere) return "reexport";
  const word = new RegExp(`(?<![\\w$])${local.replace(/\$/g, "\\$&")}(?![\\w$])`, "g");
  let imported = false;
  code = code.replace(/\bimport\s[^;'"]*?\bfrom\b/g, (clause) => {
    imported ||= clause.search(word) >= 0;
    return " ";
  });
  const mentions = code.match(word)?.length ?? 0;
  // The declaration is one mention, unless it is an import, which is already gone.
  if (imported) return mentions === 0 ? "reexport" : "local";
  return mentions === 0 ? "manual" : mentions === 1 ? "dead" : "local";
}

const TITLES: Record<Group, string> = {
  dead: "Unused even in their own file: delete the symbol",
  local: "Used in their own file: drop only the `export`",
  reexport: "Re-exported from another file: drop the re-export, judge the symbol where it is defined",
  manual: "Default exports, and names or files not found: check by hand",
};

export function render(found: Item[], root: string): string {
  const groups: Record<Group, Item[]> = { dead: [], local: [], reexport: [], manual: [] };
  const others: Item[] = [];
  for (const item of found) {
    if (item.kind !== "exports" && item.kind !== "types") {
      others.push(item);
      continue;
    }
    let group: Group = "manual";
    try {
      group = classify(readFileSync(join(root, item.file), "utf8"), item.name);
    } catch {}
    groups[group].push(item);
  }
  const at = (i: Item) => `- ${i.file}${i.line ? `:${i.line}` : ""} ${i.name}${i.kind === "types" ? " (type)" : ""}`;
  const out = [`${found.length} items. Leads, not findings: confirm each one.`];
  for (const group of Object.keys(groups) as Group[]) {
    if (groups[group].length) out.push("", `## ${TITLES[group]} (${groups[group].length})`, ...groups[group].map(at));
  }
  if (others.length) {
    out.push("", `## Everything else knip reports (${others.length})`);
    out.push(...others.map((i) => `- ${i.kind}: ${i.name}${i.name === i.file ? "" : ` (${i.file})`}`));
  }
  return out.join("\n");
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const option = (flag: string) => {
    const i = args.indexOf(flag);
    return i < 0 ? undefined : args.splice(i, 2)[1];
  };
  const root = option("--root") ?? ".";
  const since = option("--since");
  if (args.length !== 1) {
    console.error("usage: split-unused.ts <knip.json> [--root DIR] [--since <earlier knip.json>]");
    process.exit(2);
  }
  const read = (path: string) => items(parse(readFileSync(path, "utf8")));
  const now = read(args[0]!);
  console.log(render(since ? added(now, read(since)) : now, root));
}

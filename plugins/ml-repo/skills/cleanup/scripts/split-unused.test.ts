import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { added, classify, items, parse, render } from "./split-unused.ts";

describe("classify", () => {
  const cases: [string, string, string, string][] = [
    ["a symbol nothing uses", "export const a = 1;", "a", "dead"],
    ["a mention in a comment is not a use", "// a\n/* a */\nexport const a = 1;", "a", "dead"],
    ["a use in its own file", "export const a = 1;\nconsole.log(a);", "a", "local"],
    ["a use after a URL on the same line", 'export const a = 1; f("https://x.y", a);', "a", "local"],
    ["a longer name is not a use", "export const a = 1; const ab = 2, $a = 3;", "a", "dead"],
    ["an export list is not a use", "const a = 1;\nexport { a };", "a", "dead"],
    ["an alias is judged by its local name", "const a = 1; f(a);\nexport { a as b };", "b", "local"],
    ["a re-export", "export { a, b } from './x';", "b", "reexport"],
    ["an import passed on", "import { a } from './x';\nexport { a };", "a", "reexport"],
    ["an import passed on and used once", "import { a } from './x';\nexport { a };\nf(a);", "a", "local"],
    ["a type in a list", "type T = 1;\nexport { type T };", "T", "dead"],
    ["a name the file does not have", "export const b = 1;", "a", "manual"],
    ["a default export", "export default function f() {}", "default", "manual"],
  ];
  for (const [what, source, name, group] of cases) {
    test(what, () => expect(classify(source, name)).toBe(group as never));
  }
});

describe("report", () => {
  const issue = { file: "a.ts", exports: [{ name: "x", line: 3 }], dependencies: [{ name: "pad" }], enumMembers: {} };

  test("reads both shapes of the unused files list, after a runner's own output", () => {
    const v5 = parse(`Resolving {deps}\n${JSON.stringify({ files: ["o.ts"], issues: [issue] })}`);
    const v6 = parse(JSON.stringify({ issues: [{ file: "o.ts", files: [{ name: "o.ts" }] }, issue] }));
    const names = (r: ReturnType<typeof parse>) => items(r).map((i) => `${i.kind}:${i.name}`).sort();
    expect(names(v5)).toEqual(["dependencies:pad", "exports:x", "files:o.ts"]);
    expect(names(v6)).toEqual(names(v5));
  });

  test("fails on input that is not a report", () => {
    expect(() => parse("knip: command not found")).toThrow("no knip JSON");
  });

  test("a moved line is not new, a new name is", () => {
    const before = items({ issues: [issue] });
    const now = items({ issues: [{ file: "a.ts", exports: [{ name: "x", line: 9 }, { name: "y", line: 1 }] }] });
    expect(added(now, before).map((i) => i.name)).toEqual(["y"]);
  });

  test("groups the exports and keeps everything else", () => {
    const root = mkdtempSync(join(tmpdir(), "split-unused-"));
    try {
      writeFileSync(join(root, "a.ts"), "export const x = 1;");
      const gone = { file: "gone.ts", exports: [{ name: "g" }] };
      const text = render(items({ issues: [issue, gone] }), root);
      expect(text).toContain("delete the symbol (1)\n- a.ts:3 x");
      expect(text).toContain("check by hand (1)\n- gone.ts g");
      expect(text).toContain("- dependencies: pad (a.ts)");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

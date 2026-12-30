# Changelog

What each ml-repo version changed.

## 0.3.0

- cleanup records a baseline before any agent starts, in cleanup and ship mode: each package's own test, type-check and lint scripts, with CI's environment. The check after the edits compares against it.
- cleanup mode ends its report with a proposed split into PRs, so a pushed branch is not opened as one large PR by default.
- The inventory lists the paths open PRs touch when `gh` works, and says why when it does not. Cleanup leaves those paths alone and reports what it found there for a second pass.
- After the edits, cleanup reruns the dead-code tool and removes the code its deletions stranded.
- The dead-code tool runs before the audit, and auditors start from its leads. `scripts/split-unused.ts` (needs Bun) sorts knip's unused exports into symbols to delete and symbols that only need their `export` dropped.
- `references/editor-brief.md` is the brief for editing subagents.

## 0.2.0

- Package repository cleanup for Codex and use the bundled inventory script from the skill directory.

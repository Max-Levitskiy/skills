# Edit brief for an editing subagent

Fill in the angle-bracket parts and send one brief per agent, all in the same
turn. The owned paths must be disjoint.

```text
Repo: <path>, branch <branch>. Read <AGENTS.md or the repo's rules> first. The
goal is the same behaviour with less code.

You own: <paths>. Other agents are editing <paths> in this same working tree.

Your items: <findings, each with path:line, proposed action and, for a
simplification, its covering test>.

Boundaries:
- Edit only paths you own. When an item needs an edit elsewhere, do the part
  you own if it stands alone, and report the rest.
- Open PRs hold the paths listed in <paths file from the inventory, or "none">.
  Check with `grep -qxF <path> <file>`. An item that needs one of them stays
  undone: report it as held.
- Leave git and dependencies to me: no commit, stash, reset, checkout, branch
  switch or install, and no lockfile edits. Delete files with plain `rm`.

For each item:
- Confirm it yourself before you delete: search the whole repo for the name,
  string-built uses and subpath imports included. The audit is sometimes
  wrong. A live use means you keep it and report it.
- Take the orphans with it: private helpers, imports, types, comments that
  name it, and tests that cover only the deleted code. A test file that also
  covers live code keeps those cases. Then look again at the files you own for
  what only the deleted code was using, even where an item said to keep it.
- Behaviour stays identical. Report the bugs you meet; leave public names,
  error handling and untouched lines as they are.

Checks: run <lint and format command> on the files you changed and <single
test-file command> on the tests that cover them. I run the whole suites, the
build and the dead-code tool. Rerun a test that timed out alone before you
judge it: the host is shared.

Report, tersely: each item done, partly or skipped with the reason; files
deleted and changed; tests run with counts; orphans outside your paths; bugs
noticed.
```

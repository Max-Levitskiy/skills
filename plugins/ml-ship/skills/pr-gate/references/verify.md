# verify

Scope the work by blast radius, not diff size. On a head you already verified, check only what moved.

| Change | The question | Do |
|---|---|---|
| Dependency bump | Which changed API does *our* code call? | Read the published package, not the release notes: its `exports` map is the contract, and the type declarations diff is the API delta. Grep call sites for the specific changed API, not the package name. Prove what you conclude: copy the call pattern into a scratch project with the old and new versions (scripts off), then type-check and run it. The published package is someone else's code too: settle Trust before you run it, and run it as below. Look for behaviour changes that are not API: a flipped default, stdout moved to stderr |
| Schema / migration | Reversible? Does it reach downstream? | Read the generated SQL (`squawk` lints Postgres). Check locks on hot tables and irreversible drops. Rebases renumber migrations: check order against the base. Replica identity and publications decide whether a sync layer sees the change. Applying it to a throwaway database settles most of this |
| CI / infra / config | What does it do on a branch that is not this one? | Read the whole workflow: `on:`, `if:`, permissions, secrets. Look for edits that invalidate caches globally, and pins that route around their source of truth. Post-merge jobs stay unvalidated until landed: say so |
| App code | Does it match the ticket, and what did it couple to? | Compare against the linked issue, if there is one, not the diff. Look at shared helpers gaining callers and exported shapes changing. New tests that pass on the base branch cover nothing new |
| Lockfile (with any of these) | Consistent, and in scope? | A frozen install must succeed and leave `git status` empty. Unrelated transitive jumps are out-of-scope changes: report them |

### A dependency bump, past the types

- **Start from `bump_adoption`'s usage map and hand-over list** when it ran. The map names every call site and workaround, and the list names each breaking change with the sites it reaches. They are leads to prove, not results.
- **A major: walk its breaking-change list.** Collect every breaking change the upstream notes list for each release between the old and new version, and give each one a row: the call site it reaches in our code, or "not used". The notes are claims about the API, but they are also the only list of what types cannot show: error codes and messages, wire formats, a guard that now throws, a default that flipped. The type declarations diff confirms the rows that are API.
- **The new peers against our manifest.** Read the bumped package's `peerDependencies` on the new version, and check each one against what the consuming workspace declares. bun and npm 7+ install a missing peer silently, so a frozen install and the type-check both pass while the manifest is wrong: a peer nobody declared, a range below the new floor, a dependency the bump made unused. Each is a finding, and declaring it belongs in the same PR.

## Running the PR's code

Gates run in a throwaway worktree, never the person's checkout. The repo's gates are the commands in its convention docs, its pre-push hook, its package scripts and what its CI runs for these files:

```bash
WT=$(mktemp -d)/pr-check
git fetch origin pull/<N>/head -q          # GitLab: merge-requests/<N>/head. Works for forks and deleted branches
git worktree add -q --detach "$WT" <head sha>
# install, build, test in $WT
git worktree remove --force "$WT"
```

A worktree separates files, not processes: what you run has your credentials and network. **On a PR that adds or moves a dependency it gets neither**, and that covers every gate that loads the new version: tests, builds, type-checks, linters. Run those in a container that mounts only a clone of its own, since git does not work in a linked worktree mounted alone:

```bash
git fetch -q --tags origin <base> +pull/<N>/head:refs/pr-check/<N>
[ "$(git rev-parse refs/pr-check/<N>)" = <head sha> ] || { echo moved; exit 1; }      # someone pushed since the facts
git init -q -b scratch "$WT"               # no remote, and both branches where tools look for them
git -C "$WT" fetch -q --tags "$PWD" refs/remotes/origin/<base>:refs/heads/<base> \
  refs/remotes/origin/<base>:refs/remotes/origin/<base> refs/pr-check/<N>:refs/heads/pr-check
git -C "$WT" checkout -q pr-check && git update-ref -d refs/pr-check/<N>
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$WT:/w" -w /w <image> <command>   # another user, and git refuses the repo
```

The image has git and the toolchain the repo pins. Install in it too, so native packages match: network on, scripts off, and the registry token only if that install needs one. Everything after runs with no token and `--network none`, unless the step needs a network. Only with no container runtime, use `env -i PATH="$PATH" HOME="$(mktemp -d)"` and say in the report that your files stayed readable.

- **You or a teammate with write access wrote it**, or a dependency bot did (the forge-verified identity in `references/facts.md`): run the gates, in the container above when a dependency moved.
- **Anyone else** (a fork, a first-time contributor), or any PR the script chose because none was named: read the diff, the tests it touches, its lifecycle scripts and hooks first. Install with scripts off. If it must execute to be judged, say what you would run and ask. With nobody to ask, leave it unrun: a gap for the report, and on a dependency update a `missing` proof.

A local failure after build-then-test may be your own mess, such as a runner collecting `dist/`. Clean and re-run before reporting it.

## Done when

- **Each changed package has its trace:** the command CI really ran on it, followed from the workflow through the root script and its filters to the package's own script. Name what no check ran, such as a type-check or tests. A PR comment saying what CI covers is a claim, whoever posted it.
- **A dependency bump has a run behind it:** the call sites' pattern went through the type-checker against the new version, in your repo gates or the scratch project. Reading `.d.ts` files gives you a hypothesis. If you cannot run it, "Our usage is tested" is `missing` in `update_proof`.
- **A major has its table:** every listed breaking change maps to a call site or "not used", and every new peer is declared at its floor.

The outcome is `dependency-update` when the diff adds or moves anything we do not build ourselves, whoever opened the PR: a package, a lockfile entry, an image, a chart, a runtime, a toolchain, a CI action, a provider, a hosted API version. Otherwise it is `ok`. Either way it is `moved`, before anything runs, when the head you fetched is not the one the facts gave (three times a walk at most, `SKILL.md`).

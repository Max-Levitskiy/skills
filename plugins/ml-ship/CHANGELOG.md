# Changelog

What each ml-ship version changed.

## 0.11.1

- With no PR named on GitHub, a branch whose PR already merged gets that PR reported, not a menu of unrelated open ones.

## 0.11.0

From the first real run of the dependency-update gate.

- When someone else moves the PR's head during the walk, `verify` and `judge` end with `moved` and the facts are read again. A moving action or image tag is resolved again before the merge.
- A release under the age floor gets a fix when an older one above the current version passes, and a hold with a date otherwise. The ledger is about the version the PR will lock.
- A hold and a fixable problem on one bot PR is a hold: nothing is pushed that would stop the bot from delivering the version the hold waits for.
- A package the repo publishes is type-checked by a consumer that stays on the old major of the updated dependency.
- Known problems checks that the upstream has an issue tracker before it believes an empty search, and says how to screen hundreds of issues or dozens of releases without sampling.
- A check that passed only on a retry is classified like a red one, and a green check counts only for the base it ran on.
- A dependency that is declared and never used is recognised, and its removal drafted as a ticket.
- A run told to judge only answers `declined` wherever the gate asks leave to write.
- Auto-merge is used only when a required check is pending, and never for a dependency update. "Nothing ran" is ready only when no CI applies and your own gates ran.
- For a CI action, the bundle it runs is checked against its source. `update-trust.ts --range` takes three dots as well as two.
- **Upgrading with your own graph:** add `verify -> facts` and `judge -> facts` on `moved`, or the walk stops there when the head moves.

## 0.10.0

- pr-gate proves a dependency update before calling it ready, whoever opened the PR. The new `update_risk` node sets a tier (low, medium, high) and writes down which proofs it requires; `update_proof` produces them: trust for transitive packages too, known upstream problems, a test of our own usage, a real run under our configuration and limits from the old version's state, post-merge work, the current base and neighbouring updates, and the way back. A missing required proof blocks "ready".
- pr-gate decides with nobody to ask: a dependency update is ready, needs a named fix, or holds on the current version until a condition a command can check, and "not sure" is a hold. Every node that waits for a person has a `no-answer` edge. "Ready" is still not permission to merge; a standing permission counts when the base branch's docs or a config layer state it.
- A new version of a dependency is not run, in any node, before Trust is settled, and what runs, git hooks included, gets none of your credentials. A rig keeps production's settings but replaces every credential and endpoint, with outbound network blocked.
- `scripts/update-trust.ts` checks every npm package a lockfile diff adds, moves or re-pins: that the locked artifact is the registry's, release age, publisher and maintainers, install scripts, license and advisories. It sends no name it cannot show to be public.
- A person's question or objection nobody answered blocks "ready", and no longer drops fixes already queued. An agent's finding is settled once it is refuted with evidence in the report.
- A CI job counts as proof that your usage is tested only when it ran on this head, its command was traced to the test, and the base's run of the same job passed on the old version.
- **Upgrading with your own layer:** a layer's `verify.md` or graph written for 0.9 does not know the new nodes, and a dependency update without a proof ledger is never ready. Add the `dependency-update` outcome from this version's `verify.md` to yours, and the edges of `update_risk` and `update_proof` to your graph, or drop the override.

## 0.9.0

- pr-gate reads a dependency bump's release notes against the repo's own usage. On a Renovate or Dependabot PR the new `bump_adoption` node maps how the code uses the package, reads every release in the range, and keeps the items that reach it: a deprecation it calls, a fix for something it works around, a feature that would replace code it owns or close a gap at a call it already makes. Each is decided as change now, ticket or nothing, a feature only after one real call site is rewritten and run on the new version, and the person confirms the plan before a ticket is filed or the branch is pushed.
- A pr-gate node can have a graph of its own: `references/<node id>/workflow.dot`, walked by the same rules, with its `complete` node naming the outcome the parent routes on. A layer's `references` folder replaces that graph or any of its nodes' instructions. `bump_adoption` is the first.

## 0.8.1

- pr-gate's `watch_ci` node names its watcher (by default `pr-facts.ts --wait`) and stops any watcher already running, the agent's own included, so a hand-written poll loop that fails silently no longer stands in for it.

## 0.8.0

- pr-gate checks a major dependency bump past its types: each breaking change the upstream notes list maps to a call site or 'not used', and the new peers are checked against what the workspace declares, since bun and npm install a missing peer silently.
- pr-gate tells a lockfile's toolchain drift from the bump by regenerating with the bump reverted, and merges the base first when the base has moved its toolchain pin.
- pr-gate probes cluster or cloud CLI access with a short timeout before relying on it to explain a red check.

## 0.7.0

- pr-gate's node instructions change without copying the graph: a layer's `references` folder holds `<node id>.md` to replace a node's instructions, or `<node id>.extend.md` to add to them.

## 0.6.0

- pr-gate walks a dependency-bot route: it reads a Renovate or Dependabot PR's own report, holds a coupled update group that has not arrived whole, and writes the lockfile or other artifacts the bot could not, with the repo's pinned toolchain.

## 0.5.0

- Package PR and MR validation for Codex and use the host's available question tool.

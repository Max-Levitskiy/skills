# ml-ship

Get a change landed.

```bash
/plugin install ml-ship@max-skills
```

| Command | What it does |
| --- | --- |
| `/ml-ship:pr-gate` | Validate a GitHub pull request or GitLab merge request end to end, watch its CI, triage what the review bots said, and merge it when you ask |

## `/ml-ship:pr-gate`

A pull request is a proposal. This turns it into a verdict backed by evidence, and acts on that verdict only when you say so. It works on GitHub pull requests and GitLab merge requests.

- *"Is #1043 safe to merge?"*
- *"Why is this check red?"*
- *"Is !49 ready? The pipeline was still running."*
- *"Renovate bumped the worker image. Does that break anything?"*
- *"Address the review comments on this PR."*
- *"Merge it if nothing is broken."*

### How it works

The procedure is a graph, [`skills/pr-gate/workflow.dot`](skills/pr-gate/workflow.dot), written in [SWL-DOT](https://runspore.com/docs/swl#notation). The agent walks it node by node: read the facts, watch CI, verify the change, triage the reviews, classify a red check, fix, judge, merge if asked, report. Every push, yours or a bot's, goes back to the facts, because a result on an old commit proves nothing about the new one. `SKILL.md` only says how to walk it, and each node's detail is in `references/<node>.md`.

### A dependency bump's release notes

On a Renovate or Dependabot PR the gate also asks what the release means for your code, beyond whether it breaks. It maps how the repo uses the package, reads the changelog of every release in the range, and keeps only the items that reach your code: a deprecated API you call, a bug fixed upstream that you still work around, a feature that would replace code you own or close a gap at a call you already make. Breaking changes are handed to the verify step with the call sites they reach. Each remaining item gets a decision (change it on this PR now, file a ticket for later, or nothing), and a feature is recommended only with the code it would delete and one of your call sites rewritten and run against the new version. You confirm the plan before a ticket is filed or the branch is touched. Most bumps end with "23 items in the range, none reach our code".

This part is a graph of its own, [`skills/pr-gate/references/bump_adoption/workflow.dot`](skills/pr-gate/references/bump_adoption/workflow.dot). SWL's draft has no node for calling a workflow, so `bump_adoption` is an ordinary activity node in the main graph and its action is that folder: a graph, its nodes' instructions beside it, and `complete` nodes whose ids are the outcomes the main graph routes on.

### Is a dependency update safe

A pull request that adds or moves something you depend on, opened by a bot or a person, goes through two more nodes after `verify`.

[`update_risk`](skills/pr-gate/references/update_risk.md) sets a tier by what a wrong update breaks, and lists the proofs that tier requires before gathering any. **Low** is a tool nobody ships, and takes minutes. **Medium** ships in your code or builds it. **High** runs as a process others depend on or keeps state: a database, a sync server, an ingress, an operator.

[`update_proof`](skills/pr-gate/references/update_proof.md) produces them, the ones that only read first, and stops once one decides a hold. A new version is never run before Trust is settled, and gets none of your credentials when it is.

| Proof | What it shows |
| --- | --- |
| Trust | The locked artifact is the published one, release age, publisher, install scripts, license and advisories, for transitive packages too (`scripts/update-trust.ts` for npm) |
| Known problems | Upstream issues that reach your usage, and whether a later release fixes them |
| Our usage | What the release reaches in your code: tests that passed on the old version pass on the new one, and the types check |
| Real run | The new version starts from the old one's state, with your configuration, limits and production's object counts but throwaway credentials and endpoints, beside a control run of the old version |
| Post-merge work | Deploy and release workflows that pull request CI never runs, and that a published package still type-checks for a consumer on the old major |
| Base and neighbours | It holds on the current base, and with the other updates about to land |
| The way back | The old version starts on the state the new one wrote, or the recovery was rehearsed |

A required proof that is missing blocks "ready". The verdict is then a named fix, or a hold on the current version until a condition a command can check. "Not sure" is a hold, and no path waits for a person who is not there. A question or an objection nobody answered blocks "ready" too. "Ready" is not permission to merge: that is your request, or a standing permission written in the base branch's docs or a config layer.

### How it relates to Spore

`pr-gate` borrows Spore's notation, not its execution model. The agent is the runtime, so Spore never runs this graph, and `spore validate` needs a stub `settings.json` to check it. Three rules exist only in `SKILL.md`: a node's `label` is its instruction, where Spore treats labels as presentation; a node's detail lives in `references/<node>.md`, where Spore would need declared assets and a binding; and a node whose folder holds a `workflow.dot` is walked as a graph of its own, where SWL lists workflow calls as a profile it has not specified yet and Spore has a command start a child run. An agent reads prose, so this keeps the procedure in one short file. Running the graph under Spore would need real actions and bindings first.

### Replacing the graph

Copy `workflow.dot` next to a config layer, change it, and point the `workflow` key at it:

```bash
cp <skill>/workflow.dot .agents/config/pr-gate/gate.dot
echo '{ "workflow": "gate.dot" }' | agent-config write pr-gate --layer repo
```

A node you keep reuses the skill's `references/<node>.md`, unless a `references/<node>.md` beside your graph replaces it. A node you add is described by its `label`, or by a file there. A node's own graph is replaced the same way, by `references/<node>/workflow.dot`, and one of its nodes by `references/<node>/<inner node>.md`, or extended by `references/<node>/<inner node>.extend.md`: `references/bump_adoption/confirm.extend.md` is where a repo says "always file the tickets". A PR that changes the graph it would be judged by, or those files, is walked with the defaults instead.

The `context` layer applies this to every repo of one organisation, from `~/.agents/contexts/<context>/pr-gate/`.

### Requirements

`git`, `bun` (current enough to have `Bun.YAML` and `Bun.JSONC`, which `update-trust.ts` checks), `ml-agent-config`, and the CLI of your forge, authenticated: `gh` for GitHub, `glab` for GitLab.

### Files

| Path | What is in it |
| --- | --- |
| `skills/pr-gate/workflow.dot` | The default graph |
| `skills/pr-gate/references/<node>.md` | What a node needs beyond its label |
| `skills/pr-gate/references/<node>/workflow.dot` | The graph of a node that has one of its own, with its nodes' instructions beside it. `bump_adoption` is the one that ships |
| `skills/pr-gate/references/gitlab.md` | The GitLab side: term mapping, what misleads in the facts, and the `glab` commands |
| `skills/pr-gate/scripts/pr-facts.ts` | The read-only fact pass, with `--wait` to watch CI to a settled result |
| `skills/pr-gate/scripts/update-trust.ts` | Read-only: what changed about the publishers and contents of every npm package a lockfile diff moves |

## License

MIT

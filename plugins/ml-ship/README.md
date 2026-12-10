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

The procedure is a graph, [`skills/pr-gate/workflow.dot`](skills/pr-gate/workflow.dot), written in [SWL-DOT](https://runspore.com/docs/swl#notation). The agent walks it node by node: read the facts, watch CI, verify the change, triage the reviews, classify a red check, fix, judge, merge if asked, report. Every push goes back to the facts, because a result on an old commit proves nothing about the new one. `SKILL.md` only says how to walk it, and each node's detail is in `references/<node>.md`.

### A dependency bump's release notes

On a Renovate or Dependabot PR the gate also asks what the release means for your code, beyond whether it breaks. It maps how the repo uses the package, reads the changelog of every release in the range, and keeps only the items that reach your code: a deprecated API you call, a bug fixed upstream that you still work around, a feature that would replace code you own or close a gap at a call you already make. Breaking changes are handed to the verify step with the call sites they reach. Each remaining item gets a decision (change it on this PR now, file a ticket for later, or nothing), and a feature is recommended only with the code it would delete and one of your call sites rewritten and run against the new version. You confirm the plan before a ticket is filed or the branch is touched. Most bumps end with "23 items in the range, none reach our code".

This part is a graph of its own, [`skills/pr-gate/references/bump_adoption/workflow.dot`](skills/pr-gate/references/bump_adoption/workflow.dot). SWL's draft has no node for calling a workflow, so `bump_adoption` is an ordinary activity node in the main graph and its action is that folder: a graph, its nodes' instructions beside it, and `complete` nodes whose ids are the outcomes the main graph routes on.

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

`git`, `bun`, `ml-agent-config`, and the CLI of your forge, authenticated: `gh` for GitHub, `glab` for GitLab.

### Files

| Path | What is in it |
| --- | --- |
| `skills/pr-gate/workflow.dot` | The default graph |
| `skills/pr-gate/references/<node>.md` | What a node needs beyond its label |
| `skills/pr-gate/references/<node>/workflow.dot` | The graph of a node that has one of its own, with its nodes' instructions beside it. `bump_adoption` is the one that ships |
| `skills/pr-gate/references/gitlab.md` | The GitLab side: term mapping, what misleads in the facts, and the `glab` commands |
| `skills/pr-gate/scripts/pr-facts.ts` | The read-only fact pass, with `--wait` to watch CI to a settled result |

## License

MIT

# update_risk

`verify` says whether the change is compatible as written. This node decides how much proof it takes to believe that, and `update_proof` produces it.

**The inputs.** `bump_adoption` gives the version range, the usage map and the hand-over list of breaking items. If it did not run, on a person's PR or a conflicting one, build all three now by its `range.md`, `usage.md`, `changelog.md` and the hand-over rule in `match.md`. For a service or an image, the usage map is its rendered configuration, its resource limits, the clients that talk to it and the state it keeps. When that configuration lives in one repo and the application that uses it in another, map both.

**The tier.** Take the highest row that fits. What a wrong update breaks sets it, not the size of the version jump.

| Tier | The dependency |
|---|---|
| **low** | Runs only on a developer's machine or in checks, and leaves nothing in what we ship: a linter, a formatter, a test library, types |
| **medium** | Ships in our code, or builds or deploys it: a library, a compiler, a bundler, a deploy tool or its provider, an action that holds a secret |
| **high** | Runs as a process others depend on, or keeps state: a database or its engine, a queue, a sync or auth server, an ingress, an operator or controller, a cluster component, the runtime or base image of a service. Also anything that rewrites stored data |

A library whose behaviour comes from its environment (a database driver, a connection pool, a native binary) is medium, and still needs the real run.

**The proofs each tier requires.** Write this list, with the reason for the tier, before you gather any. A proof that turns out hard to get stays on it: that is what `missing` is for.

| Proof | low | medium | high |
|---|---|---|---|
| Trust | yes | yes | yes |
| Known problems | a later fix release only | yes | yes |
| Our usage is tested | the tool's own run | yes | yes |
| Real run | – | when the environment shapes its behaviour | yes |
| Post-merge work | yes | yes | yes |
| Base and neighbours | yes | yes | yes |
| The way back | – | yes | yes |

At the low tier the whole ledger is a few minutes: run the tool as our scripts run it, old and new, and compare.

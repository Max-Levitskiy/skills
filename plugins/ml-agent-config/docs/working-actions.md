# Working an agent-config plan

`agent-config start <name>` is the first thing a component's skill runs, and this file is the
protocol for what comes back. `start` returns the path to this document in its `guide` field so
that the protocol lives in one place instead of being restated — and drifting — inside every
consumer's `SKILL.md`.

Read this when a `start` came back with `ready: false`.

## What `start` returns

```json
{ "acs": 2, "name": "<name>", "harness": "claude",
  "repo": { "checkout": "…", "root": "…", "identity": "github.com/Owner/Name",
            "registered": true, "alias": "skills" },
  "ready": false,
  "guide": "…/agent-config/docs/working-actions.md",
  "config":     { "…merged over every layer, defaults applied, credential references verbatim…" },
  "provenance": { "tracker.kind": "repo", "tracker.path": "default" },
  "actions":  [ { "id": "onboard", "path": "…/actions/onboard.md", "type": "prompt",
                  "command": null, "parallel": false, "requires": [],
                  "keys": ["credentials.apiKey", "workspace.subdomain"], "context": {} } ],
  "contexts": [ { "name": "acme", "via": "remote", "entry": { "remote": "github.com/acme/**" } } ],
  "problems": [] }
```

- **`ready`** is the one field to branch on. `true` means there is nothing to do: go and do the
  work the user asked for. Do not read `actions.length` instead; `ready` is explicit so that it
  stays the contract.
- **`config`** is returned always, ready or not — it is most useful precisely when something is
  wrong. Credential references appear verbatim, because a reference is not a secret and hiding it
  destroys debuggability.
- **`provenance`** maps each leaf key to the layer it came from, or `default` when the declaration
  supplied it. Use it when the user asks why a setting has the value it has.
- **`problems`** are things to tell the human. A problem has no action that fixes it, which is what
  separates it from `actions` — see [Problems](#problems).
- **`repo.identity`** is `null` in a repository with no git origin and no minted id. The user-repo
  layer is unavailable there until the repository is registered.
- **`contexts`** is the chain of contexts that apply here, outermost first, each with `via`: why it
  is in the chain. `remote` and `path` carry the `entry` that matched; `parent` means a context
  below it matched; `explicit` means `--context` named it. The last one is the innermost, where
  onboarding writes. `load`, `describe` and `path` return the same field. Contexts are defined in
  the standard, under *Contexts*; `agent-config context explain` prints the chain with the place it
  was resolved for and the layer order it makes. `describe` also returns **`place`**, the `cwd`,
  `paths` and normalised `remotes` the chain was resolved for, from which an editor suggests a new
  context.

Exit codes, for a script that cares: `0` a plan was produced (ready or not), `1` internal, `2` the
declaration is missing or invalid or the name is ambiguous, `3` a credential is unresolvable
(`load` only), `4` a config file's schema version is behind the declaration's (`load` only).
**Needing onboarding is exit 0** — it is the expected first-run state, not a failure.

## Working the action list

`actions` is a **flat list with an explicit dependency graph**, not an ordered script. Each entry
carries `requires`, the ids that must complete before it, and `parallel`, whether it may run
alongside actions it has no edge to.

Sort it yourself, or let the helper beside this file do it:

```bash
agent-config start <name> > /tmp/plan.json
bun <dir-of-this-file>/plan-actions.ts < /tmp/plan.json
```

The helper prints the same actions grouped into ordered steps, marks which steps may run
concurrently, tells you where the batch stops, and reports a dependency cycle rather than
deadlocking on one. The rules it applies, if you would rather sort by hand:

1. A **step** is a set of actions whose `requires` are all already complete.
2. Inside a step, every `parallel: true` action may be tasked out **concurrently**. Any
   `parallel: false` action runs **alone** — give it its own step.
3. `parallel` never overrides `requires`. An edge always wins.

### Executing one action

| `type` | what to do |
| --- | --- |
| `code` | Run `command` verbatim. Non-zero exit is a failure. |
| `prompt` | Read the file at `path` and do what its body says, using your own judgment. |
| `manual` | Read the file at `path`, relay its instruction to the human, and **stop**. |

Every action's `path` points at a markdown file whose body is written for you: what the action
does, and what to do when it fails. Read it. `keys` carries the declared config keys that triggered
the action — five missing keys pointing at one onboarding action arrive as one action carrying all
five, not five identical interviews. `context` carries whatever else that action's body needs: the
dependency being installed, the layer being migrated, a marketplace URL.

### Onboarding into a context

A key whose declared `layer` is `context` belongs to whichever context applies here.

- **A context applies.** The onboarding action for that key carries `context.layer`: the innermost
  context's team layer, `context:<name>`, or its own layer, `context:<name>:me`, when any of the
  action's keys is a credential or declared `personal`. Write the answers there with
  `write --layer <that layer>`. Only an action whose keys all recommend `context` carries it; one
  mixing layers leaves the choice to its body. `contexts` lists the outer contexts, which the user
  may pick instead.
- **None applies.** `agent-config:context-add` comes first, and every onboarding action waiting on
  it `requires` it. Its `keys` are all the keys that wait, and its `context` is pre-filled from this
  place: `suggestedName` (the remote's owner, or the folder's name), `remote` (the first remote
  widened to its owner, `github.com/acme/**`; absent when there is no remote), `path` (the checkout
  root, or the cwd outside git) and `alternative: "global"`. Its body says what to ask: create the
  context with `agent-config context add`, or write the keys to global instead. Nothing is created
  without the user's answer. Under `start --no-context` no `context-add` is planned, and the
  onboarding action's `context.layer` is `global`.

Either way, re-run `start` afterwards. A created context matches from then on, so the onboarding
action names its layer.

### When an action fails

Abort **only the failed action's dependent subtree**.

- Any action with no `requires` edge on the failed one still gets attempted, even mid-step. An
  unrelated onboarding step should not be blocked by a flaky credential resolver.
- Anything that transitively requires the failed action is **skipped, not attempted**.
- **Surface the failure to the user and help debug it.** This is a live interaction, not a batch
  job: a terse pass/fail table is not an acceptable report.
- The batch ends there. Do not retry in a loop.

### `manual` ends the turn

A `manual` action cannot be completed by you or by any command — the canonical case is
`/reload-plugins`, a built-in slash command that only a human typing it into the session can
dispatch. So on reaching a `manual` action: deliver its instruction, attempt no further actions,
and **do not re-run `start` in this turn**. There is nothing left you can do until the human acts.

One exception, on Claude Code only: when the tool `mcp__ml-agent-config__reload_plugins` is
available, the hooks module can run `/reload-plugins` itself. `actions/reload.md` says how. The
turn still ends there; the difference is that the work resumes without the human typing anything.

### After the batch

Re-run `agent-config start <name>`. **Always the full command, never a partial re-check of the
keys that were missing** — writing one answer can reveal required keys that did not exist a moment
earlier, because a conditional group's condition may now hold. `start` re-derives everything from
declaration-minus-config on every call, so a session that just onboarded and a session arriving a
week later take the identical path. There is no state to resume.

If the fresh `start` returns the same action you just completed, that is not a loop to break: read
`problems`, and check whether a `manual` reload is still outstanding.

## Problems

A `problem` is reported, not worked. Each carries a `code` and a `message` written for the human.

| `code` | meaning |
| --- | --- |
| `credential-malformed` | A reference is present but unusable — a `1password` source with no `ref`. There is *also* an action for it, because "your reference is broken" and "you have nothing configured" are different conversations. |
| `schema-rolled-back` | A config file is stamped ahead of the installed component: the plugin was downgraded. Proceeding is deliberate — a rollback has no repair path, and refusing would brick the install. |
| `dependency-ambiguous` | A declared dependency uses a bare name that several installed plugins also carry. The component's author must qualify it as `<plugin>:<skill>`; nothing you install will fix it. |
| `legacy-config-path` | A pre-rename `.agents/skill-config/` file exists, and the same layer already has a `.agents/config/` file, which is the one read. The two are never merged: tell the user, and let them say which answers they meant. A v1 file whose layer has no v2 file is not a problem: `start` emits `agent-config:adopt` for it instead, ahead of onboarding. |
| `dirty-checkout` | A registry write would land in a repository with uncommitted changes. |
| `invalid-value` | A merged value breaks the JSON Schema its key declares (see [What a key holds](#what-a-key-holds)). It is said, not planned for: the component may still work, and only the person knows which value was meant. Show them the message, and fix it with `write` once they say what they meant. |
| `untrusted-layer-key` | A file the user did not write here sets credential references: the repo layer, a context's team file, or a `config.local.json` git tracks. They were ignored; `path` names the file and `keys` the references. Tell the user, and set the credential in their global, user-repo, context `me` or untracked local layer. `adopt` reports it too, for the references it did not copy. |
| `context-unparsable` | A `context.json`, `context.me.json` or `order.json` under `~/.agents/contexts/` cannot be read, or a directory there is not a valid context name. That context is left out; an unreadable `context.me.json` only loses its path filters. It becomes exit 2 only when a `parent`, `order.json`, `--context` or `write --layer` names the context. Show the user the file and the reason. |
| `context-stray-path` | A context's team file holds a `path` filter, or its `context.me.json` a `remote` one. The filter is ignored. It belongs in the other file: a path is one machine's, and the team file is shared. |
| `context-stray-dir` | A directory under `~/.agents/contexts/` has no `context.json`, so it is not a context. A hidden directory, such as `.git`, is skipped without one. |
| `sibling-contexts` | Two contexts that apply here, neither nested in the other, both set the key in `keys`. The one later in the chain wins. Ask the user whether one should be the other's `parent`, or the key should leave one of them. |
| `cachevar-shared` | Two different credential references name the same `cacheVar` (`load` only). The variable is ignored for both, and each reference resolves from its source. Give each reference its own `cacheVar`. |

## Changing an answer that is already set

With `ready: true` the action list is empty, so there is no onboarding action to re-run. On Claude
Code the person can edit an answer themselves in the `/agent-config` pane, which runs the same
`describe` and `write`; `agent-config list` names every installed component it shows. Editing an
existing answer is a three-step protocol:

1. `agent-config describe <name>` — every declared key with its description, recommended layer,
   default and condition, **plus the current answers and the layer each came from**, and in
   `levels` what each layer itself sets (null where a layer blocks the ones under it). Onboarding is
   the case where the answers are empty; editing is the same questionnaire, filled in. It also
   returns each user-side layer's `journal`: the previous contents of that file, newest first, so a
   bad edit can be put back.
2. `agent-config write <name> --layer <layer>` — the whole layer as JSON on stdin, to `global`,
   `context:<context>`, `context:<context>:me`, `repo`, `user-repo` or `local`. It **replaces**
   the layer, so read the current one first (`describe`, or `path --layer <layer>`) and write the
   merged whole. A partial write cannot express deleting a key. `write` stamps the schema version,
   saves the schema snapshot beside the file, gitignores the local layer, and journals the previous
   contents. It refuses (exit 2) a layer whose value breaks a key's schema, naming each part:
   `not written: projects.acme.title.include should be a list, not text`.
3. Run the component's own `verify` action. "Configured" means a real call succeeded, and only the
   component knows what to call.

Never edit a config file with the file-writing tool. `write` is the only path that gitignores,
stamps and snapshots — and the snapshot is what the next migration diffs against.

## For a consumer script

A script reads config with `load`, never `start`:

```bash
agent-config load <name> --secrets credentials.apiKey 3>&1 1>/dev/null
```

- Config and provenance on **stdout**; requested secrets as one JSON object on **fd 3**. One
  invocation, so a script needing two secrets pays one process and one credential prompt.
- Secrets never touch stdout, argv, a log, or disk. fd 3 is a deliberate act by the caller: a
  naive `agent-config load … --secrets …` run by an agent gets nothing on it.
- `load` **requires readiness** and **never returns an action list**. That is what makes "a
  subagent must not open an interview" structural rather than a rule in prose: a subagent's whole
  surface is `load`, so it has nothing to work. Its failures are reports — exit 2 names the missing
  keys, exit 3 names the unresolvable reference and the fix, exit 4 names both schema versions.
- `load` resolves the contexts for the directory it runs in, and returns them in `contexts`. A
  skill that starts a subagent in another directory runs `start <name> --cwd <that directory>`
  first, so the plan it works is for the contexts the subagent's `load` will resolve. Every
  command that reads config takes `--cwd <dir>`, `--context <name>` (apply that context and its
  parents too; it becomes the innermost and the write target, moving to the end of the chain if it
  already matched, unless it is an ancestor of another matched context, in which case it keeps its
  place) and `--no-context` (apply no matched context).
- On Claude Code the hooks module asks 1Password once per session. When a skill of a ready
  component expands, it runs one `load` for every `1password` reference, so the person approves
  once, and puts the secrets in `AGENT_CONFIG_SECRETS` on the harness process. Every later `load`
  finds them there and never calls `op`. A declined approval is not asked again on the next
  skill; `/agent-config unlock <name>` retries, `/agent-config forget` clears it, and the session's
  end clears it. Elsewhere, or with the variable unset, `load` resolves from the source as before.

There is no importable library. The CLI is the only interface, which is what stops a credential
resolver spreading by copy the way v1's did.

## Finding the binary

**`PATH` is a property of the harness process, not of the plugin system, so the bare name is not
always enough.** Measured on this machine: Claude Code prepends every installed plugin's `bin/` to
`PATH` at session start, so `agent-config` resolves bare; **Codex never does**, and a third harness
hosting Claude Code may add nothing at all. Use the chain — four steps, first hit wins:

```sh
# 1. explicit override  2. PATH  3. the harness's own plugin cache  4. give up with an install link
agent_config() {
  if [ -n "$AGENT_CONFIG_ROOT" ]; then "$AGENT_CONFIG_ROOT/bin/agent-config" "$@"; return; fi
  if command -v agent-config >/dev/null 2>&1; then agent-config "$@"; return; fi
  for candidate in \
    "$HOME"/.claude/plugins/cache/*/ml-agent-config/*/bin/agent-config \
    "${CODEX_HOME:-$HOME/.codex}"/plugins/cache/*/ml-agent-config/*/bin/agent-config; do
    [ -x "$candidate" ] && { "$candidate" "$@"; return; }
  done
  echo "agent-config is not installed: https://github.com/Max-Levitskiy/skills/tree/main/plugins/ml-agent-config" >&2
  return 127
}
```

Step 3 globs the documented cache layouts rather than computing a path: version segments are
semver on one harness and git SHAs on the other, the marketplace segment differs per harness for
the same plugin, and Codex keeps backup directories beside real ones. Never reconstruct an install
path, and never read `$CLAUDE_PLUGIN_ROOT` — it is unset in agent-run bash.

Once any call has succeeded, `agent-config path <name>` returns `agentConfig.root` and
`agentConfig.bin`: the absolute paths to hand to a consumer script, or to export as
`AGENT_CONFIG_ROOT` for the rest of the session.

Last resort, when agent-config is not installed at all and installing it is not possible right
now — **always pinned**, because the unpinned form freezes on its first resolved commit forever:

```sh
bunx github:Max-Levitskiy/skills#<commit-sha> agent-config start <name>
```

This re-downloads on every fresh `$TMPDIR`, so it is an escape hatch and never the install path.

## Where the declaration lives

`agent-config.json` sits at the plugin root when the plugin is one tool. A plugin that holds several
tools gives each its own, in `skills/<skill>/agent-config.json`: `ml-workplace` declares `fellow`
there, and `atlassian` can declare its own name beside it later. Each declaration's `actions/`
folder sits beside it, so two tools never share one. One name declared twice inside a plugin is an
error, the same as one name declared by two plugins.

A personal skill, in no plugin, keeps it in its own folder: `~/.claude/skills/<name>/agent-config.json`
(on Codex, under `~/.agents/skills/` or `$CODEX_HOME/skills/`). The folder must be named for the
component, and an installed plugin declaring the same name wins.

A consumer script passes `--from <its skill folder>` to every call. It finds the declaration from a
git checkout as well as from an install, so the script runs the same in both.

## What a key holds

A key declared `"file": true` holds a path to a file, and one declared `"folder": true` a path to a folder; `start` and `load` answer either absolute. The rules are in the standard, under *File keys*.

A key entry in the declaration is a JSON Schema: `description` and `default` already are schema
words, and a key may add `type`, `enum`, `const`, `properties`, `additionalProperties`, `items`,
`required`, `minimum`/`maximum`, `minLength`/`maxLength`, `pattern`, `minItems`/`maxItems` and
`title`. A shape used more than once goes in `schema.$defs` and is named with
`"$ref": "#/$defs/<name>"`. fellow's `projects` is a map of named projects, each an object of fields:

```json
"projects": {
  "description": "Named project scopes", "layer": "repo", "default": {},
  "type": "object",
  "additionalProperties": { "$ref": "#/$defs/project" }
}
```

What reads it:

- **`write`** refuses a layer whose value breaks it. A layer is checked as a part of the whole: it
  may leave out a `required` field another layer gives, and hold null where it blocks the layers
  under it.
- **`start`, `load` and `describe`** check the merged value whole, and report what breaks as an
  `invalid-value` problem.
- **`describe`** gives each key its `schema` (null for a key with no type keyword) and the
  declaration's `$defs` as `defs`, so an editor can draw a field for each part.
- **The `/agent-config` pane** draws from it: text and numbers are typed, on/off and an `enum` are
  picked, a list of text is typed as `a, b, c`, an object with `properties` opens a screen of its
  fields, and an object with `additionalProperties` a list of named entries to add, rename and
  remove. An entry inherited from a level below and removed at a higher one is written there as
  null, since objects merge and it would otherwise come back.

A key can also name where the values it takes are listed, for values no `enum` can hold: the
voices a speech API serves, the models a provider offers. `choices.script` is a script beside the
declaration, inside its folder; `choices.search` is `local` (the default: the script lists every
value) or `server` (the script is handed what was typed, and answers it).

```json
"fishAudio.voice": {
  "description": "Fish Audio voice id", "type": "string", "default": "",
  "choices": { "script": "scripts/voices.ts", "search": "server" }
}
```

`agent-config choices <name> <key> [--search <text>]` runs it with bun from the declaration's
folder, and hands it on stdin `{ "key", "search", "config" }`: the search only for a `server` key,
and the effective config, references and never a secret (a script that needs one loads it through
`load` like any consumer). It prints `{ "choices": [{ "value", "label", "detail" }], "note" }`,
and `choices` answers that with `search` beside it. A script that fails exits non-zero with why on
stderr, and `choices` exits 1 with that line. Offer the list when onboarding asks for such a key;
the `/agent-config` pane offers it as **Pick from the list**.

A key with no type keyword is typed by its default, as before, and is never refused. A declaration
whose `$ref` names nothing, whose type is unknown, whose default its own schema refuses (checked
whole), or where a key or an object member under it may hold null (null in a layer removes what
is beneath, so it can't be a value; a list's items may) is invalid (exit 2). A list's items are checked whole even in a layer, because a list replaces the one
under it.

## What a consumer's SKILL.md says

Five lines. Nothing more belongs there, because everything else is in this file.

````markdown
Run this first, before anything else:

```bash
AC=$(command -v agent-config || ls -d "$HOME"/.claude/plugins/cache/*/ml-agent-config/*/bin/agent-config \
     "${CODEX_HOME:-$HOME/.codex}"/plugins/cache/*/ml-agent-config/*/bin/agent-config 2>/dev/null | tail -1)
"$AC" start <name>
```

Prints JSON. `ready: true` → proceed. `ready: false` → read the file at `guide` and follow it to
work the `actions` list, then re-run. An empty `$AC` or `command not found` means agent-config
isn't installed; tell the user and offer to install it from <link>.
````

It resolves the binary once and invokes it once, so a legitimate exit 2 is not re-run and the
agent never sees two diagnoses. The glob branch is the normal case on Codex.

On Claude Code the hooks module (`claude-code/register.ts`) runs this `start` itself when the skill
expands, and puts its output in an `<agent-config>` block ahead of the skill's text. The block
says the step already ran, so the five lines stay as they are: Codex, and any harness without
hooks modules, never sees the block and runs them.

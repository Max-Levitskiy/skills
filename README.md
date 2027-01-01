# Skills for Codex and Claude Code

The `max-skills` marketplace ships 13 plugins for Codex and [Claude Code](https://code.claude.com).

## Install in Codex

```bash
codex plugin marketplace add Max-Levitskiy/skills
codex plugin list --marketplace max-skills --available --json
codex plugin add ml-<domain>@max-skills
```

In a Codex session, type `$` or open `/skills` to select a skill. In the desktop app, use the
Plugins Directory to browse the marketplace. Refresh its Git source with
`codex plugin marketplace upgrade max-skills`. See the
[Codex plugin documentation](https://developers.openai.com/plugins/build/plugins).

| Plugin | Codex support |
| ------ | ------------- |
| `ml-agent-config` | Setup skill and Bun CLI. Use the CLI for settings and credential references. The settings pane and per-session 1Password cache are Claude Code features. |
| `ml-agile` | GitHub or Jira story sizing and calibration. Planning poker uses subagents when available. |
| `ml-diagrams` | Renders a mermaid, Graphviz or d2 diagram to a PNG file. Drawing it inside the reply is a Claude Code feature. |
| `ml-grilling` | Browser interview with a shell wait loop. Review and trust the optional prompt hook in `/hooks` to load the question rules on explicit interview invocations. |
| `ml-images` | Explicit CLI image generation and editing with Codex or Antigravity. |
| `ml-content` | Finds, films and renders feature videos with the bundled Node CLI; the optional voice-over needs Bun. |
| `ml-repo` | Cleanup skill and bundled inventory script. |
| `ml-ship` | PR and MR validation through the bundled instructions and tracker CLI. |
| `ml-slop` | Prose and code analysis. Select the comments skill explicitly to apply the comment guidelines. |
| `ml-subagents` | Work coordination with the host's subagent tools and the herdr CLI for terminal agents. |
| `ml-upstream` | Vendor and update upstream code using Git. |
| `ml-voice` | On-demand read-aloud via `say` on macOS or `espeak-ng` on Linux, with optional laptop playback over SSH. The interactive pane and cloud voices are Claude Code features. |
| `ml-workflow` | Start, follow and manage Runspore runs with a text menu and graph snapshot. Workflows containing Claude worker steps still need Claude installed. |
| `ml-workplace` | Jira, Confluence and Fellow through the bundled Bun CLIs and `ml-agent-config`. |

## Install in Claude Code

Add this marketplace to Claude Code:

```bash
/plugin marketplace add Max-Levitskiy/skills
```

Then browse and install plugins:

```bash
/plugin                                          # open the interactive plugin browser
/plugin install ml-<domain>@max-skills
```

---

## Claude Code components

A Claude Code plugin can bundle any combination of:

- **Slash commands** — custom `/commands` for repeatable workflows
- **Skills** — model-invoked capabilities that trigger automatically when relevant
- **Subagents** — specialized agents for focused tasks
- **Hooks** — automation that runs on Claude Code lifecycle events
- **MCP servers** — connections to external tools and data via the Model Context Protocol

## Browse and update in Claude Code

**1. Add the marketplace** (one time):

```bash
/plugin marketplace add Max-Levitskiy/skills
```

**2. Install a plugin:**

```bash
/plugin install ml-<domain>@max-skills
```

**3. Keep it current:**

```bash
/plugin marketplace update max-skills
```

Prefer a UI? Run `/plugin` to open the interactive browser, pick a plugin, and install it there.

In Claude Code, invoke a skill as `/ml-<plugin>:<skill>`.

| Plugin | Skills | What it's for | Install |
| ------ | ------ | ------------- | ------- |
| [`ml-slop`](plugins/ml-slop) | `/ml-slop:text` · `/ml-slop:code` · `/ml-slop:comments` | Find and score AI-generation slop in prose and in code: repeated meaning, filler, duplication, dead code, over-abstraction. Text can also be rewritten to remove it, and `comments` is the rule for not writing the slop in the first place. | `/plugin install ml-slop@max-skills` |
| [`ml-workplace`](plugins/ml-workplace) | `/ml-workplace:atlassian` · `/ml-workplace:fellow` | The tools a team works in. Jira and Confluence over REST (Cloud and Data Center), and read-only Fellow meeting notes, transcripts, and action items. Bundled `bun` CLIs, no MCP server. | `/plugin install ml-workplace@max-skills` |
| [`ml-subagents`](plugins/ml-subagents) | `/ml-subagents:orchestrate` · `/ml-subagents:herdr` | Run and coordinate AI subagents: split a task into tracked parallel work packages with an async question protocol, or drive subagents in herdr panes from named presets. | `/plugin install ml-subagents@max-skills` |
| [`ml-ship`](plugins/ml-ship) | `/ml-ship:pr-gate` | Get a change landed. Validate a GitHub pull request or GitLab merge request against artifacts instead of prose, watch and diagnose its CI, triage what the review bots found, and merge on the commit you checked. | `/plugin install ml-ship@max-skills` |
| [`ml-images`](plugins/ml-images) | `/ml-images:generate` | Generate or edit images through the Codex or Antigravity CLI you are signed in to, no API key: hero art, exact-size social cards, style-matched sets, reference edits and transparent cutouts as PNG, JPEG or WebP. Other skills call it once per image slot. | `/plugin install ml-images@max-skills` |
| [`ml-content`](plugins/ml-content) | `/ml-content:video` | A "what's new" video for a website: find the latest user-facing changes, film them in the real product and render a captioned, branded MP4 with cursor, zooms and title cards, in landscape, square or vertical, with an optional voice-over. | `/plugin install ml-content@max-skills` |
| [`ml-repo`](plugins/ml-repo) | `/ml-repo:cleanup` | Same behaviour, less and simpler code. Audit a whole repo for dead, duplicated, stale and over-engineered code and docs with evidence for every claim, simplify only what tests cover, keep infrastructure state untouched, and ship the cleanup as a deletions-only PR plus reviewable PRs per area. | `/plugin install ml-repo@max-skills` |
| [`ml-grilling`](plugins/ml-grilling) | `/ml-grilling:questions` · `/ml-grilling:grill-with-ui` | Ask a person only what they alone can decide — `questions` settles standard practice, look-up facts and routine choices in one line and words what remains so it reads in seconds. `grill-with-ui` runs the interview on a browser page, every question with its recommendation, answerable in any order, one Send button; vendored from jasonku09/grill-with-ui with a remote-machine modification (serve on Tailscale, open the Mac's browser), kept current with `/ml-upstream:fork`. | `/plugin install ml-grilling@max-skills` |
| [`ml-agile`](plugins/ml-agile) | `/ml-agile:size` | Story points the Scrum way, for agents. Calibrate reference stories from recently closed work, size one story or sweep the backlog by agent planning poker, flag stories that need refinement and propose splits, and write sizes to Jira or GitHub issues once you confirm. Fibonacci by default, or custom numbers or T-shirt sizes. | `/plugin install ml-agile@max-skills` |
| [`ml-workflow`](plugins/ml-workflow) | `/ml-workflow:menu` · `start` · `status` · `continue` · `cancel` · `author` | Run Runspore workflows from inside Claude Code: durable runs that survive a closed session, decided and resumed from any new one. Needs terminal Claude Code **2.1.290+** and Bun **1.2.0+**. Needs `spore` **0.6.0+**, which it offers to install or update. | `/plugin install ml-workflow@max-skills` |
| [`ml-voice`](plugins/ml-voice) | `/ml-voice:read` | Listen to Claude's replies. A pane reads the latest reply aloud, rewritten as talk (code and tables explained, or a compact cut of what matters), highlights the part being read and jumps to any part you click; pause and stop stay above the prompt. Fish Audio drama-3, OpenRouter, Kokoro, your own server or macOS `say`; audio is cached and paid requests are logged. | `/plugin install ml-voice@max-skills` |
| [`ml-diagrams`](plugins/ml-diagrams) | `/ml-diagrams:draw` | See diagrams in Claude's replies: a mermaid, dot or d2 code block is drawn as a picture in its place, and a click opens it full size. Drawn locally with network access off. Needs a terminal with kitty graphics or iTerm2, and `mmdc`, `dot` or `d2` with `rsvg-convert`. | `/plugin install ml-diagrams@max-skills` |
| [`ml-agent-config`](plugins/ml-agent-config) | `/ml-agent-config:setup` | Layered settings for any skill or subagent — global, repo, your own per-repo layer, and a gitignored local layer — plus credentials referenced from 1Password, the environment, a dotenv file, Keychain, or any command, so a secret never lands in a config file. On Claude Code, `/agent-config` opens a settings pane, and 1Password is approved once per session. | `/plugin install ml-agent-config@max-skills` |
| [`ml-upstream`](plugins/ml-upstream) | `/ml-upstream:fork` | Keep a modified copy of someone else's repo current. Vendor an upstream repo or a directory of it with your changes recorded as prompts in `.upstream/`; check what upstream changed since; update by applying the clean changes and re-applying your modifications where they overlap, stopping only there. | `/plugin install ml-upstream@max-skills` |

### Migrating from the old plugin names

On 2026-09-19 the seven single-skill plugins were regrouped. Old installs stop receiving
updates; swap them once:

| Old plugin | Now |
| --- | --- |
| `text-density-analyzer`, `code-density-analyzer` | `ml-slop` → `/ml-slop:text`, `/ml-slop:code` |
| `atlassian`, `fellow` | `ml-workplace` → `/ml-workplace:atlassian`, `/ml-workplace:fellow` |
| `orchestrate`, `herdr` | `ml-subagents` → `/ml-subagents:orchestrate`, `/ml-subagents:herdr` |
| `agent-config` | `ml-agent-config` → `/ml-agent-config:setup` |
| `code-comment-guidelines` | `ml-slop` → `/ml-slop:comments` |

```bash
/plugin uninstall fellow@max-skills            # repeat for each old name you have installed
/plugin marketplace update max-skills
/plugin install ml-workplace@max-skills        # repeat for each new plugin you want
```

If the marketplace already updated and the old plugin no longer appears in the browser, `/plugin uninstall <old-name>@max-skills` still works by name.

Saved settings under `~/.agents/config/` keep working; nothing there moves.

## Standards

Conventions shared by plugins in this marketplace.

| Standard | What it covers |
| -------- | -------------- |
| [Agent Config Standard](standards/agent-config.md) | How a skill or subagent stores settings across global / repo / user-repo / local layers, and references secrets without ever committing one. Canonical implementation: [`ml-agent-config`](plugins/ml-agent-config). Every configured skill declares its keys and reads through its CLI: [`fellow`](plugins/ml-workplace/skills/fellow) and [`atlassian`](plugins/ml-workplace/skills/atlassian) (credential-backed), [`orchestrate`](plugins/ml-subagents/skills/orchestrate) (optional config, credential only for hosted trackers), and [`herdr`](plugins/ml-subagents/skills/herdr) (presets, no credential). |
| [Upstream Modification Standard](standards/upstream.md) | How a modified copy of someone else's repo records its upstream, base commit and each modification as a prompt in `.upstream/`, so it can be updated without redoing the changes by hand. Canonical implementation: [`ml-upstream`](plugins/ml-upstream). First target: [`grill-with-ui`](plugins/ml-grilling/skills/grill-with-ui). |

## Add your own plugin

Contributions welcome. In short:

1. Drop your plugin under `plugins/ml-<domain>/` with a Codex manifest and a `.claude-plugin/plugin.json` of the same name and version. Name `<domain>` for what the plugin is for, so a second skill can join it later.
2. Register it in `.claude-plugin/marketplace.json` with the same `name` and a `./plugins/ml-<domain>` source, then run `bash scripts/validate-naming.sh`.
3. Open a pull request.

See **[CONTRIBUTING.md](CONTRIBUTING.md)** for the full, copy-pasteable steps.

## The Claude Code plugin ecosystem

Other places to discover Claude Code plugins, skills, and marketplaces:

| Source | What it is |
| ------ | ---------- |
| [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official) | Anthropic's official, curated directory of high-quality plugins |
| [Claude Code plugin docs](https://code.claude.com/docs/en/plugins) | Official documentation for creating and using plugins |
| [Plugin marketplace docs](https://code.claude.com/docs/en/plugin-marketplaces) | How to build and distribute a marketplace |
| [claudemarketplaces.com](https://claudemarketplaces.com/) | Community directory of Claude Code skills, plugins & MCP servers |

## Related

Keywords: Claude Code, Claude Code plugins, Claude Code marketplace, Claude plugins, Claude skills, subagents, hooks, MCP servers, Anthropic, AI agents, developer tools.

## License

[MIT](LICENSE) © Max Levitskiy

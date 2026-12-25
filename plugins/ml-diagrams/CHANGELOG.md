# Changelog

What each ml-diagrams version changed. Every change to the plugin raises the version and adds its section here with `bun scripts/plugin-version.ts bump` (AGENTS.md, Releasing a plugin).

## 0.1.1

- The renderer is `scripts/render.ts`, run by bun, in place of `render.sh`, as this repo's plugin scripts are. It draws, names errors and exits as before; Bun must be on the PATH Claude Code was started with.
- Bun starts in the plugin's own folder with `.env` loading off, so a repository's `bunfig.toml` preload or `.env` cannot run code or swap a renderer when a diagram is drawn there. The draw skill's command does the same.

## 0.1.0

- A top-level `mermaid`, `dot` or `d2` code block in a reply is drawn as a picture in its place, labels near the size of the text around it. A click opens the full-size PNG; `/copy` keeps the source.
- A diagram that does not parse, or whose renderer is missing, shows its source with the reason under it.
- Renderers run with no network access, so an image URL inside a diagram is never fetched.
- The draw skill puts a sentence after every diagram, since Orca leaves a picture blank until more output follows it.
- Pictures are cached in `~/.cache/ml-diagrams` and removed after 30 days.

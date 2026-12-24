# ml-diagrams

A top-level `mermaid`, `dot` or `d2` code block in Claude's reply is drawn as a picture in its
place. Click it to open the full-size PNG. `/copy` keeps the source.

## Needs

- Terminal Claude Code with kitty graphics (kitty, Ghostty, Orca), or iTerm2 3.5+ in fullscreen
  rendering. Elsewhere the source is shown.
- [Bun](https://bun.sh) on the PATH Claude Code was started with.
- The renderer for what you draw:

| Block | Install |
| --- | --- |
| `mermaid` | `npm install -g @mermaid-js/mermaid-cli` |
| `dot` | `brew install graphviz` |
| `d2` | `brew install d2 librsvg` |

## Source shown instead of a picture

- With a "diagram not drawn" line: the line gives the syntax error or the missing tool.
- Without one: Claude Code did not detect image support. `claude --debug` logs it as
  `kittyGraphics=no`. Orca sets `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1` for the agents it launches; a
  `claude` started by hand in an Orca shell may need it set.
- Inside a list or a quote: only top-level blocks are drawn.

## A blank box where the picture should be

Orca's terminal decodes the picture after the screen is painted and does not repaint it, so the
box stays blank until more output reaches those rows. The next line of the reply, or a resize, shows
it. The draw skill has Claude follow every diagram with prose, so this happens only when a reply ends
on a diagram.

## Network and files

Diagrams are drawn as soon as they appear, so the renderers run with no network access: an image or
icon URL inside a diagram is never fetched. Bun starts in the plugin's own folder with `.env`
loading off, so a repository's `bunfig.toml` preload or `.env` cannot run code or swap a renderer. Pictures are cached in `~/.cache/ml-diagrams`
(`$XDG_CACHE_HOME` if set) and removed after 30 days.

## Develop

```bash
claude --plugin-dir plugins/ml-diagrams
claude plugin test plugins/ml-diagrams
bun test plugins/ml-diagrams/scripts
```

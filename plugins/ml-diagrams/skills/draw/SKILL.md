---
name: draw
description: Show a diagram as a picture in the reply. Use when a flow, architecture, sequence, state machine or dependency graph is clearer drawn than written, or the user asks for a diagram, instead of ASCII art.
---

# /ml-diagrams:draw

## Claude Code

Write the diagram as a code block in the reply. The plugin draws it in place in the terminal; run
no command.

- Put the block at the top level of the reply. One inside a list or a quote stays text.
- Tag it `mermaid`, `dot` or `d2`:
  - `mermaid` for sequence, state, ER and Gantt diagrams, and flowcharts.
  - `dot` for dependency graphs and other dense graphs. It draws fastest.
  - `d2` for architecture with nested containers.
- The picture shrinks to the terminal's width. Keep to about 12 nodes, with short labels, and split
  a larger system into several diagrams.
- Leave out image and icon URLs: nothing is fetched.
- Follow every diagram with at least one sentence, such as its conclusion. Some terminals (Orca)
  paint a picture only when more output follows it, so a reply that ends on a diagram can leave a
  blank box. Other surfaces (VS Code, mobile) show the source, so say the point in prose anyway.

## Codex, or when the user wants a file

Pipe the source to the renderer, then give the user the PNG's path. Give an absolute output path.
`--cwd` and `--no-env-file` keep Bun from reading the project's `bunfig.toml` and `.env`, which
could run code or change which renderer is found:

```bash
bun --cwd=<skill-dir>/../.. --no-env-file <skill-dir>/../../scripts/render.ts <mermaid|dot|d2> <absolute out.png> < <source-file>
```

On failure it exits non-zero and names the syntax error or the missing tool. Fix the source, or
tell the user what to install.

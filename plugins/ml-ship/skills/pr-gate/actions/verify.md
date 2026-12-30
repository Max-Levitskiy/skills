---
id: verify
type: prompt
parallel: false
---

Run `agent-config load pr-gate --from <this-skill-dir>` and read the file at `config.workflow`. It must be a `digraph` with a `start`, and every path must reach a `complete` or `fail` node. When `provenance.references` is a layer, every file in the folder at `config.references` is named `<node id>.md` or `<node id>.extend.md` for a node of that graph, and every folder in it is named `<node id>` for a node that has a graph of its own.

A node's own graph, `<node id>/workflow.dot` in that folder or else in this skill's `references/`, passes the same checks: a `digraph` with a `start`, every path reaching a `complete` or `fail` node, and every file beside it named for one of its nodes. Each of its `complete` nodes has the id of an outcome on an edge leaving `<node id>` in the graph above.

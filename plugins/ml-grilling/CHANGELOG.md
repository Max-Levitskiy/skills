# Changelog

What each ml-grilling version changed.

## 0.5.0

- grill-with-ui follows upstream to fc0de40. The page renders inline markdown (bold, italics, `code`, http(s) links) instead of showing the asterisks.
- The page gains a dark theme, importance levels and per-option ratings, and a warning when no agent is listening. Send includes discussion text you typed but did not add.
- `serve` gains `--detach`, `--lan`, `--host` and `--open`, and refuses requests with a foreign Host header.
- Remote mode keeps its `remote.*` settings. Its url now carries a `?t=` token minted on every serve, so a tab left from before a restart stops working; use the newly opened one.

## 0.4.0

- Package both interview skills for Codex and add a trusted Codex prompt hook for explicit interview invocations.

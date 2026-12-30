# Changelog

What each ml-agent-config version changed.

## 0.18.0

- A personal skill, in `~/.claude/skills/<name>/` (Codex: `~/.agents/skills/` or `$CODEX_HOME/skills/`), can ship its own `agent-config.json` and is found without `--from`, so Claude Code caches its 1Password secrets for the session too. An installed plugin of the same name wins.

## 0.17.1

- The user-repo layer refuses a repo identity that would leave its folder: a committed minted id must be `mint/` and 12 lowercase hex digits, and an origin with an empty, `.` or `..` segment, a backslash or a NUL gives no identity.

## 0.17.0

- A key declared `"folder": true` holds a path to a folder, resolved and confined like a `file` key, so a layer can replace a component's files one at a time.

## 0.16.0

- Support the portable Codex package and discover Codex skills under .agents/skills.

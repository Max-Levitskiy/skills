---
name: codex
added: 2026-11-18
files: [SKILL.md]
---

## Modification

Load the bundled questions skill when the hook has not supplied its rules. Use the host's
general-purpose subagent tool for a visual draw so the wait-mode flow works in Codex.

## Applied

- `SKILL.md`: a paragraph before "Two files carry a grill" says to read `../questions/SKILL.md`
  when its rules are absent from the conversation. Visualize's subagent step 1 launches "one
  general-purpose subagent with the host's available subagent tool" in place of upstream's Agent
  tool wording.

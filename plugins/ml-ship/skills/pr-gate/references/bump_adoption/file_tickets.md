# file_tickets

**Where.** The tracker the repo's convention docs name, with its labels and template. Without one, the forge's issues on the base repository. A tracker you cannot write to gets its tickets drafted in the report instead.

**Search first**, in the tracker you file in. A bot bumps the same package every few weeks, and each pass would file the same deprecation again. Search open tickets for the symbol and the package name together.

```bash
gh issue list --state open --search '"<symbol>" <package> in:title,body'    # GitLab: glab issue list --search. Another tracker: its own search
```

An open ticket that covers the row is linked in the plan, not duplicated. Comment on it only when this release changed something: the removal version was announced, the deadline moved, the replacement landed.

**A ticket stands alone.** Its reader will not have this PR open.

- Title: what to change, not what upstream did. "Replace `createClient({ legacy })` before foo 6 removes it."
- The package, the release that brought the item, and a link to its changelog entry.
- Every site, as `file:line`.
- The change, with the one site you proved, before and after, or the word unproven.
- The deadline: the version or date upstream removes it, or "not stated".
- A link to this PR.

One ticket per item, with all of that item's sites in it. Do not bundle unrelated items: they close at different times.

- `changes`: the plan has `now` rows.
- `ok`: it has none. The ticket links go in the report.

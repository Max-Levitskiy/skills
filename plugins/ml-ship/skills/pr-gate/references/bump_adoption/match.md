# match

An item is kept only with a place in our code to point at.

| Item | It reaches us when | Point at |
|---|---|---|
| Deprecation | A row of the usage map uses the deprecated symbol, option or behaviour | Every such `file:line`. Grep for the symbol, since the package name finds imports and misses the calls |
| Fix | A workaround in the usage map exists for that bug | The workaround, and the issue number both sides cite. Most workarounds cite none: then read the fix's diff to see it covers our case |
| Feature | Code of ours does by hand what the feature now does, or a call we already make has a weakness the feature closes: a missing limit, timeout or check | The code it would replace, or the call site and the weakness. A feature with neither is not a candidate, however good it is |

Look for a feature's target near the call sites and among the workaround rows, not across the whole repo.

**Confirm each row you keep** in the published package before it goes on: the `@deprecated` tag is there, the fix's diff touches the code our workaround guards, the export or option exists and is not marked experimental. A row the artifact does not bear out is a finding about the notes, not a row.

**Hand what breaks to `verify`.** A Breaking item is never a row here. Put each one on a hand-over list with the sites of the usage map it reaches, or "no site". The list goes on whatever this node's outcome is.

Give each kept item a row: the item, the release it came in, its kind, the sites. Everything else is counted, not listed: "23 items in the range, 2 reach our code, 1 handed to verify". A workaround that no item in the range mentions stays as it is: this pass does not re-test it.

- `ok`: at least one row.
- `nothing`: no deprecation, fix or feature reaches our code. Say the count, pass the hand-over list on, and stop: this is the common case.

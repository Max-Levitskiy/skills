# decide

Each row gets one decision. Lean towards a ticket: a bot's PR is reviewed as a version change, and a commit by anyone else stops the bot rebasing its branch (`bot_bump`). On a branch that already carries someone's commit that second cost is paid, and only the first reason is left.

| Decision | When |
|---|---|
| `now` | The bump is wrong without it: a patch of ours that no longer applies, a workaround that now doubles a fix, a deprecation the repo's gates fail on. Or the change is all of mechanical (a rename, a moved option, upstream's own codemod), a handful of sites, and proven by the repo's gates on the new version |
| `ticket` | Real, and not this PR's to carry: a deprecation with wide or non-mechanical reach, a feature worth adopting, a workaround whose removal needs more proof than the gates give |
| `nothing` | The row gains us nothing: a feature that fails the test below. Give the reason in one line, because the next bump raises it again |

A deprecation that reaches our code is never `nothing`. Its removal is coming whether or not upstream named the version.

## Is a feature worth adopting

Recommend it only with an answer to all three:

1. **What does it delete, or what does it close?** Name the code, the workaround or the dependency it removes, with `file:line`, and count lines out against lines in. For a weakness, name the call site and what can go wrong there today.
2. **Does it work for our case?** Rewrite one real call site against the new version in a scratch project, then type-check and run it, as `verify` does for a bump. If you could not run it, the row says unproven and so does its ticket.
3. **What does it cost?** An experimental or unstable mark, a higher runtime or peer floor, a different error shape or default, new config to maintain.

These are not reasons: it is new, the notes recommend it, it is another way to write what already works.

A fix follows the same proof: the workaround comes out only when the bug's own case passes without it on the new version.

## The plan

One row per item: the item, its sites and their count, the decision, the reason, and for a feature the three answers. Sizing a row by its sites is what tells `now` from `ticket`.

- `plan`: at least one row is `now` or `ticket`.
- `nothing`: every row is `nothing`.

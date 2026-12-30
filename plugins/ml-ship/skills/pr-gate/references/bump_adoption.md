# bump_adoption

`verify` asks whether the bump breaks us. This node asks what else the release means for our code: an API we call that upstream deprecated, a bug it fixed that we still work around, a feature that would let us delete code. Most bumps end here with nothing to do, and that is a result: say it in one line.

Its procedure is a graph of its own, `bump_adoption/workflow.dot`.

- **A version number is a claim too.** Sort items by what they do, not by the size of the release they came in: a patch can change behaviour a test of ours pins, and a 0.x minor can break. Expect fixes from patches and deprecations and features from minors, and read all of them.
- **Breaking changes are not decided here.** `match` hands each one to `verify` with the sites it reaches, whatever else the pass finds.
- **Nothing here holds the merge.** A deprecation deferred to a ticket is not a regression, and a declined plan goes in the report as it stands. A change the bump is wrong without shows up again in `verify` and in CI.
- **A group gets one plan.** Walk `range` to `match` once per package, then decide and confirm them together.
- **A merged or closed PR has no branch to change.** Every `now` becomes a ticket.

Outcomes, from the `complete` node the graph ends at:

- `unchanged`: the PR branch did not move. Say which inner edge ended it: nothing reached our code, the tickets are filed, the plan was declined or went unanswered. Carry the usage map, the hand-over list, the plan and the ticket links on: `verify` starts from the first two, and `report` lists every item.
- `changed`: `adopt` pushed. Back to `facts`, and the next pass through here is `settled`.

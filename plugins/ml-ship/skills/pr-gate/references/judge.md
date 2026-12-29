# judge

A declined push can bring you here before `ci_result` ran. Take the watcher's result first.

On a PR already merged or closed, readiness is moot: answer the question asked and take `verdict`.

**Ready** means all of these, on the current head SHA:

- CI has settled and required checks pass. For advisory checks still running, say which you waited for and why.
- No unexplained failure remains.
- It is mergeable and not a draft, and any review the repo demands has happened.
- Every review finding has an outcome, and no open thread blocks the merge (`thread resolution required to merge`).
- Nothing in the change is a real regression.
- On a dependency update, every proof `update_risk` required is `shown` or `not applicable` in `update_proof`'s ledger.

## A dependency update that is not ready

It gets one of two verdicts, and neither waits for a person:

- **Fix**: the cause is known and a change to this PR removes it, such as a setting, a later version or a call site. Name the change. If pushing was declined or nobody could allow it, the current version stays until that change is on the branch.
- **Hold on `<current version>` until `<condition>`**: everything else, "not sure" included. The condition is one a later run can check with a command, and the report gives the command: a release at or above a version, an upstream issue closed, a date the release age is reached, a named proof passing. "Until someone reviews it" is not a condition.

A hold stands on one of three reasons, and names it: a failure you saw, a known problem that reaches a row of the usage map, or a missing proof together with the failure it would have caught. Unease about the size of the version jump is not one. When the bot's auto-merge is on, a hold does not stop it: put that beside the verdict, with the setting that would. **When the current version is already failing**, the bar stays where it is: "no worse than now" is not a proof. There is no working version to hold on, so an unproven update gets **fix**, and the change is the return to the last version that worked.

When the version you hold on has an advisory that reaches us, say so and look for a patched release nearer to it.

## Merge or verdict

**`merge`** needs ready *and* permission. "Ready" is a finding about the PR, and it never supplies the permission. Permission is a request: "merge it", "land it", "merge if it's clean". Or it is a standing one, written in the base branch's convention docs or a config layer, that covers this kind of PR. "Validate this", "is this safe?" and "why is CI red?" ask for a verdict. Permission does not carry to another PR, and a PR the script chose because none was named needs the person to confirm it before a merge. A condition that failed ("merge if nothing breaks", and something does) is `verdict`.

If merging is permitted and only CI is left, take `merge`: auto-merge is the watch. Not for a dependency update at the high tier: auto-merge would land it on a base its proofs never saw, so wait for CI first. Everything else is `verdict`.

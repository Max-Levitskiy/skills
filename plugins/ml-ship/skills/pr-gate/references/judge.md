# judge

A declined push can bring you here before `ci_result` ran. Take the watcher's result first.

Read the PR's head again. If it is not the SHA your evidence is on, the outcome is `moved` (three times a walk at most, `SKILL.md`).

On a PR already merged or closed, readiness is moot: answer the question asked and take `verdict`.

**Ready** means all of these, on the current head SHA:

- CI has settled and required checks pass. `nothing-ran` passes only when the reason is that the repo has no CI or that none applies to these files, and your own gates ran. For advisory checks still running, say which you waited for and why.
- No unexplained failure remains.
- It is mergeable and not a draft, and any review the repo demands has happened.
- Every review finding is fixed, refuted or answered. A person's question or objection that nobody answered is not ready, whether or not the forge requires the thread resolved.
- Nothing in the change is a real regression.
- On a PR that adds or moves a dependency, `update_proof`'s ledger is in front of you, holds every proof `update_risk` requires for the tier, and every row is `shown` or `not applicable`. No ledger, for whatever reason, is not ready.

## A dependency update that is not ready

It gets one of two verdicts, and neither waits for a person, except for a review the forge requires:

- **Fix**: the cause is known and a change to this PR removes it, such as a setting, a later version or a call site. Name the change. If pushing was declined or nobody could allow it, the current version stays until that change is on the branch, and the verdict stays **fix** however well it did in a scratch clone.
- **Hold on `<current version>` until `<condition>`**: everything else, "not sure" included. The condition is one a later run can check with a command, and the report gives the command: a release at or above a version, an upstream issue closed, a date the release age is reached, a named proof passing. "Until someone reviews it" is not a condition, unless the forge requires that review (`gh pr view <PR> --json reviewDecision`).

With both on one PR the verdict is the hold, and the fix is listed beside it: it lands on the base first, or with the version the hold waits for. If a commit on the branch already stopped the bot, say who has to bring that version.

A hold stands on one of these reasons, and names it: a failure you saw, a known problem that reaches a row of the usage map, a missing proof together with the failure it would have caught, a release under the age floor, a Trust flag you could not answer, a forge requirement not met (a draft, a review), a branch that moves faster than the proofs, or a person's objection nobody answered, which holds until its thread is resolved or, for a comment without one, until its author or someone with write access replies after it, and for a label until it is removed. It also lists the proofs `not produced`: clearing the reason leads to those, not to a merge. Unease about the size of the version jump is not one. When the bot's auto-merge is on, a hold does not stop it: put that beside the verdict, with the setting that would. **When the current version is already failing**, the bar stays where it is: "no worse than now" is not a proof. The verdict is **fix**, by returning to the last version that worked, once The way back is shown for that version: it starts on the state the current one wrote. Not shown, it is a hold that leads with the outage.

When the version you hold on has an advisory that reaches us, say so and look for a patched release nearer to it.

## Merge or verdict

**`merge`** needs ready *and* permission. "Ready" is a finding about the PR, and it never supplies the permission. Permission is a request: "merge it", "land it", "merge if it's clean". Or it is a standing one, written in the base branch's convention docs or a config layer, that covers this kind of PR. "Validate this", "is this safe?" and "why is CI red?" ask for a verdict. Permission does not carry to another PR, and a PR the script chose because none was named needs the person to confirm it before a merge. A condition that failed ("merge if nothing breaks", and something does) is `verdict`.

If merging is permitted, only CI is left and a required check covers it, take `merge`: auto-merge is the watch. With no required check, take `wait`, since auto-merge would merge at once. A dependency update takes `wait` too, at any tier: auto-merge would land it on a base, or after a bot's push on a head, its proofs never saw. Still pending after one `wait`, or anything else, is `verdict`.

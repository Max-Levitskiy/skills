# adopt

Change the PR branch as `fix` does: its instructions (`fix.md`, one folder up) have the fork and push rules.

- **Only the plan's `now` rows.** No clean-up beside them. The diff stays readable as a version change plus the changes that version calls for.
- **One commit per row**, in the repo's convention, as a non-releasing change unless the repo says otherwise. All of them go in one push.
- **A workaround comes out with its proof**: the bug's own case, run on the new version without the workaround. If no test covers that case, write it first.
- **Run the repo's gates** before the push. A change that will not pass them is dropped from the push and filed as a ticket by `file_tickets`' rules, with the failure in it.
- After the push the bot stops rebasing this branch (`bot_bump`). Say so.

- `ok`: pushed. Do not carry the old SHA across the push.
- `reverted`: no change survived the gates, so nothing was pushed.

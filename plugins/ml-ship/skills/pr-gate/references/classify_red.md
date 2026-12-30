# classify_red

```bash
gh run view <run-id> --log-failed                 # the failed steps only; read past the summary line
gh run list --branch <base> --workflow "<same>" --limit 5 --json conclusion,createdAt,headSha
```

The check name is a label, not a diagnosis. A job can go red with zero failing tests: a shutdown race, a lost container. Check what happened after the tests.

- `regression`: this PR caused it.
- `pre-existing`: the same check fails on the base branch, or the environment failed. Typical shapes: a container reaper misreported as database startup, a registry or cache timeout, a runner lost mid-job. Keep it out of the verdict on the PR, and report it as unrelated.
- `unexplained`: you cannot say why. It stays this even if a re-run goes green. `gh run rerun <id> --failed` answers a known flake, and it is not a diagnosis. A pass on retry is `pre-existing` only when you found the same test failing the same way in a run without this change, or the failed attempt's log shows the environment failed for a cause this change cannot have: a registry down, not a lost runner, a timeout or memory. Read that attempt with `gh run view <id> --attempt <n> --log-failed`.

A failure the CI log does not explain sends you to the service's own logs, through a cluster or cloud CLI. Probe that access once with a short timeout (`timeout 15 kubectl get ns`): an expired login hangs rather than failing. If it does not answer, the failure is `unexplained`, and the report names the access that was missing and the request id to look up.

Fork PRs run with restricted secrets, so a job failing on a missing secret may be working as designed. Never loosen a workflow's permissions to fix that.

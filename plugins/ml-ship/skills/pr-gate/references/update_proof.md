# update_proof

Produce every proof `update_risk` listed, and give each a row in a ledger: the proof, its state, the evidence.

- `shown`: a command you ran on this head and base, with its output, and it held.
- `failed`: you ran it and it did not hold. Queue the fix if you know one, and run the proof again with the fix in place before you call it known.
- `not applicable`: a fact from the artifact rules it out. State the fact.
- `missing`: you could not produce it. Name what stopped you, the failure it would have caught, and the command that would settle it.

A row has one state. When part of a proof is missing and a change in the range reaches that part, the row is `missing`, however strong the rest is.

Source you read, release notes, the PR's description, a green check that never ran the dependency and an upgrade that worked for somebody else explain a result. None of them is `shown`. For a check that only reads (trust, known problems), the query and its output are the evidence.

On a return here after a push, repeat the proofs the push could have changed, and the one that failed.

## Trust

Every package the lockfile diff adds or moves, transitive ones too:

```bash
bun <this-skill-dir>/scripts/update-trust.ts --range <base>..<head> [--min-age-days <n>]   # npm: bun.lock, package-lock.json, pnpm-lock.yaml
bun <this-skill-dir>/scripts/update-trust.ts <pkg>@<old>..<new>...
```

It flags release age, a changed publisher or maintainer, a new install script, a changed license, advisories and packages new to the tree. What it lists as not looked up or not examined is `missing` until you check it by hand. Elsewhere, take the same six from the registry: for a chart or an image, whether the repository and publisher are the same, and which images, permissions, hooks and jobs the new one brings; for an action, that the pinned commit is the tag's in that repository.

A flag is a question. Answer it from the artifact: read a new install script, check that a new publisher is the project's own CI or a known maintainer. The age floor is the repo's own (`minimumReleaseAge` or the like), else 3 days, and an urgent security fix that reaches us waives it. Too young is a hold with a date.

## Known problems

- **Issues**: upstream's, opened since the first release in the range, open or closed. Search for the new version, and for the symbols, options and error texts in the usage map. Each one that names either gets a line: it reaches us or why not, and the release that fixes it. Closed is not fixed: find the fix and check that the version we land on contains it.
- **An issue that reaches us and is not fixed in that version makes this proof `failed`**, however rare it is said to be. Two things clear it: the version we run today has it too, so the update changes nothing, or you ran the issue's own trigger on our configuration, more times than its reported rate needs, and it did not happen.
- **Later releases**: read the notes of every release after the one we land on. If one fixes something the range introduced and it reaches us, that later version is the fix.

```bash
gh api -X GET search/issues -f q='repo:<owner>/<repo> is:issue created:>=<date> "<version or symbol>"' -f sort=comments --jq '.items[] | "\(.number) \(.state) \(.created_at[:10]) \(.title)"'
```

## Our usage is tested

For each row of the usage map, name the test that runs it against the real dependency, not a mock of it. Where none does, write one that passes on the old version, then run it on the new one. A test never seen passing on the old version proves nothing about the update. A test worth keeping goes in the PR if you may push, else in the report.

## Real run

Start the dependency as production starts it, and upgrade it from the state the old version left. Use what the repo has: compose, a preview, fixtures, a rendered chart in a throwaway cluster. Throwaway data only, and nothing runs in a shared environment.

1. **Render the configuration** from the PR's head and copy it: the image, every variable, the flags, the memory and CPU limits, the probes, how logs leave the process.
2. **Give it state of production's shape.** Apply the consumer's real migrations or manifests, and match the counts that set its work: tables, indexes, streams, routes, resources. Generated rows are fine, a toy schema is not. State carries history, so let the old version live through changes, such as later migrations, before you upgrade it.
3. **Run the old version first, under the same limits.** It is the control. If it fails too, the rig is wrong.
4. **Swap in the new version on that same state.** Then start it once from empty, since a lost volume, a new environment and a resync all begin there.
5. **Use it with the client we ship today**: one read and one write for each kind of call in the usage map.
6. **Measure both versions**: ready or not, restarts, exit codes, peak memory against the limit, errors in the log. Watch until its start-up work is done and memory is flat.

**Defaults taken from the machine.** Worker counts, heap and pool sizes are often computed from the host's CPUs and memory, and your host is not production's. Read what each version resolved, work out what a production node gives, and run with that. A value that differs between old and new is a finding.

**Facts only the live system has**, such as what a store already holds, which node a process runs on or a peak it reached: read them with a read-only query, if you were given that access. Without it, run each case the fact could take. When every case holds, the fact no longer matters. When one fails, the proof is `missing`, and the query is the hold's condition.

**What the rig did not copy.** List each difference from production. One that a change in the range reaches makes this proof `missing` for that part. The rest are gaps for the report.

A stateless component whose rendered output is byte-identical apart from its version still gets started once.

## Post-merge work

List what runs only after the merge and uses the updated thing: workflows on `push`, tags, `release`, `schedule` or `workflow_dispatch`, and whatever deploys from the base branch. For each, run its command as far as it goes without effect, on the new version: a build, a render diff, a plan, a dry run, a schema check of the manifests. Say which environments the merge reaches at once. Work you cannot rehearse is `missing` when a change in the range reaches it.

## Base and neighbours

- Merge the current base into the head in the scratch worktree, and run the gates and the proofs there.
- List the open PRs that move the same dependency, its peers, its lockfile or its config. For each one likely to land first (green, auto-merge on), merge it in too and run the gates again. A pair that must move together and is split over two PRs is a finding.

## The way back

Start the old version on the state the new one wrote.

- It comes up and serves: a revert is enough. This is the last step of the real run, so it costs little.
- It does not, or the update rewrites data, drops a column or raises a format version: a revert is not enough. Rehearse the recovery on a copy, a backup restored and the old version serving from it, and put the steps in the report. Not rehearsed is `missing`.

For a library with no state of its own, name what it writes that outlives the process (cache entries, tokens, serialized rows) or say there is nothing.

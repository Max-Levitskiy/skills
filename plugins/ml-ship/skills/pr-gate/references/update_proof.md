# update_proof

Merge the current base into the head, in the clone `references/verify.md` sets up, and work on that. Then produce every proof `update_risk` listed, in the order below, and give each a row in a ledger: the proof, its state, the evidence.

- `shown`: a command you ran on this head and base, with its output, and it held. A CI job counts only as "Our usage is tested" says.
- `failed`: you ran it and it did not hold. Queue the fix if you know one, and run the proof again with the fix in place before you call it known.
- `not applicable`: a fact from the artifact rules it out. State the fact.
- `missing`: you could not produce it. Name what stopped you, the failure it would have caught, and the command that would settle it.
- `not produced`: an earlier proof had already decided a hold.

A row has one state, and the ledger is about the version the PR will lock: a result on another version is not `shown`. One run may fill several rows when it did what each of them asks. When part of a proof is missing and a change in the range reaches that part, the row is `missing`, however strong the rest is.

Source you read, release notes, the PR's description, a green check that never ran the dependency and an upgrade that worked for somebody else explain a result. None of them is `shown`. For a check that only reads (trust, known problems), the query and its output are the evidence.

**Trust and Known problems only read, so finish both first.** When one of them decides a hold and you know no fix, or the PR conflicts and nobody allowed the update, stop there: the other rows are `not produced`. Nothing else ends the work early.

On a return here, compare this head, this base and what each moving tag resolves to with the ones you proved, since a bot may have moved the branch along with your push. Repeat every proof the difference could have changed, Trust whenever a lockfile or a resolved tag differs, and the one that failed.

## Trust

Every package the lockfile diff adds or moves, transitive ones too:

```bash
bun <this-skill-dir>/scripts/update-trust.ts --range <base>..<head> [--min-age-days <n>]   # npm: bun.lock, package-lock.json, pnpm-lock.yaml
bun <this-skill-dir>/scripts/update-trust.ts <pkg>@<old>..<new>...                         # sends the names you give, and reads no lockfile
```

With `--range` it compares the locked artifact with the registry's. For packages you name, compare the lockfile's URL and integrity by hand with `npm view <pkg>@<new> dist`. It flags release age, a changed publisher or maintainer, install scripts, a changed license, new advisories and packages new to the tree. What it lists as not examined is `missing` until you check it by hand. When a lockfile does not say where a package comes from, its name is not sent: state the ones you know are public with `--public unscoped,@types,<name>`, after reading the registry settings of the repo and its CI.

A flag is a question. Answer it from the artifact: read a new install script and the files it runs, check that a new publisher is the project's own CI or a known maintainer. The age floor is the repo's own (`minimumReleaseAge` or the like), else 3 days, and an urgent security fix waives it when the hole reaches what this PR ships or deploys. If only another repo is exposed, the report says so. **Too young**: if a release between the base's version and this one is past the floor and passes Trust and Known problems, locking that one is the fix. If none is, hold until the date.

Elsewhere, ask the same questions. Where a registry does not publish a fact, its replacement has to be shown:

| Source | It publishes, per version | Instead of what it does not |
|---|---|---|
| PyPI (`/pypi/<name>/<version>/json`) | upload time, yanked, license, advisories. Owners as of today only | Publisher: the file's provenance (`/integrity/<name>/<version>/<file>/provenance`), else its contents against the source at the tag. Install scripts: a wheel runs none, an sdist runs its build |
| crates.io (`/api/v1/crates/<name>`) | publish time, `published_by` or `trustpub_data`, yanked, license, a `build.rs`. Owners as of today only | Advisories: OSV, ecosystem `crates.io`. Read a new or changed `build.rs` |
| Image or chart | Docker Hub: push time and who pushed the tag. Others: little beyond the digest | Publisher: the same repository, and the signature, the provenance or the project's own release run that pushed it. Advisories: the project's own. Also which images, permissions, hooks and jobs the new one brings |
| CI action | the commit | That the pinned commit is the tag's, in that repository. That the bundle it runs (`dist/`) is what its source builds: rebuild it, or read the bundle's diff |

## Known problems

- **Where they are filed**: the search returns 0 for a repo with issues turned off. When `gh api repos/<owner>/<repo> --jq .has_issues` is false, or the search without a term is empty, find the tracker its docs or the package's `bugs` field name. A tracker you cannot read makes this proof `missing`. If there is none at all, read the commits after the version we land on instead.
- **Issues**: opened since the first release in the range, open or closed. Search for the new version, and for each symbol, option and error text in the usage map. Then list the titles of all issues opened since the release line we land on began (5.2.0 for 5.2.3), and open each that could be ours without naming a term: a crash, a hang, a leak, lost data, a security hole. Never sample: with too many hits, narrow the term, or split the dates into windows that together cover them all, and give each query with its count. Each one that names the version or a term gets a line: it reaches us or why not, and the release that fixes it. Closed is not fixed: find the fix and check that the version we land on contains it.
- **An issue that reaches us and is not fixed in that version makes this proof `failed`**, however rare it is said to be. Two things clear it: the version we run today has it too, so the update changes nothing, or you ran the issue's own trigger on our configuration, more times than its reported rate needs, and it did not happen. An issue only that run can settle does not stop the work.
- **Later releases**: read the notes of every release after the one we land on. If one fixes something the range introduced and it reaches us, that later version is the fix, once it is past the age floor. Until then it is a hold until that date.

```bash
gh api -X GET --paginate search/issues -f per_page=100 -f q='repo:<owner>/<repo> is:issue created:>=<date> "<version or symbol>"' \
  --jq '"total \(.total_count)", (.items[] | "\(.number) \(.state) \(.created_at[:10]) \(.title)")'    # stops at 1000: narrow a larger total
```

## Our usage is tested

Take the rows of the usage map a change in the range reaches, and one smoke test of what we mainly use it for. For each, name the test that runs it against the real dependency, not a mock of it. Where none does, write one that passes on the old version, then run it on the new one. A test never seen passing on the old version proves nothing about the update. A test worth keeping goes in the PR if you may push, else in the report.

**A CI job is evidence here**, so a suite that needs a database or its own containers is not run again, when all of this holds:

- It is green on this exact head, and its log shows the test ran: not skipped, not replayed from a cache, not passed on a retry nobody explained.
- You traced its command to a test that runs the new version against the row of the usage map you claim it for.
- The PR changes neither the job nor the test.
- The base branch's last run of the same job passed that test on the old version.

It counts for the gates of "Base and neighbours" too when it ran on the current base. A green check you did not trace is still not evidence.

When the map's one row is a declaration nobody uses, the test is that install, type-check, lint, build and tests also pass with the declaration removed.

For a library with types, our call sites also type-check against the new version. Types nobody checked make this row `missing`.

## Real run

Start the dependency as production starts it, and upgrade it from the state the old version left. Use what the repo has: compose, a preview, fixtures, a rendered chart in a throwaway cluster. Throwaway data only, and nothing runs in a shared environment.

1. **Render the configuration** from the PR's head. Keep the image, every variable's name, the flags, the limits, the probes, how logs leave the process, and each setting that shapes behaviour. Replace every credential, host, bucket, queue and webhook with a throwaway of the rig's own, and any value you cannot place. Block the rig's outbound network (`docker network create --internal`, a default-deny policy) and open only what a step needs: the old version's control run would reach the live system just as well.
2. **Give it state of production's shape.** Apply the consumer's real migrations or manifests, and match the counts that set its work: tables, indexes, streams, routes, resources. Generated rows are fine, a toy schema is not. State carries history, so let the old version live through changes, such as later migrations, before you upgrade it.
3. **Run the old version first, under the same limits.** It is the control. If it fails too, the rig is wrong.
4. **Swap in the new version on that same state.** Then start it once from empty, since a lost volume, a new environment and a resync all begin there.
5. **Use it with the client we ship today**: one read and one write for each kind of call in the usage map.
6. **Measure both versions**: ready or not, restarts, exit codes, peak memory against the limit, errors in the log. Watch until its start-up work is done and memory is flat.

This proof is not cut down to what the release notes mention: what breaks a service is often what they leave out.

**Defaults taken from the machine.** Worker counts, heap and pool sizes are often computed from the host's CPUs and memory, and your host is not production's. Read what each version resolved, work out what a production node gives, and run with that. A value that differs between old and new is a finding.

**Facts only the live system has**, such as what a store already holds, which node a process runs on or a peak it reached: read them with a read-only query, if you were given that access. Without it, run each case the fact could take. When every case holds, the fact no longer matters. When one fails, the proof is `missing`, and the query is the hold's condition.

**What the rig did not copy.** List each difference from production. One that a change in the range reaches makes this proof `missing` for that part. The rest are gaps for the report.

A stateless component whose rendered output is byte-identical apart from its version still gets started once.

## Post-merge work

List what runs only after the merge and uses the updated thing: workflows on `push`, tags, `release`, `schedule` or `workflow_dispatch`, and whatever deploys from the base branch. For each, run its command as far as it goes without effect, on the new version: a build, a render diff, a plan, a dry run, a schema check of the manifests. Say which environments the merge reaches at once. Work you cannot rehearse is `missing` when a change in the range reaches it.

**A package we publish** carries the update to its users. When its published types or peers mention the dependency and the update is a major (a minor under 0.x), pack it from the base and from the head. Type-check each in a scratch project that stays on the old major and passes the dependency's objects to our exports. If only the base's passes, this proof is `failed`, and the usual fix is a peer range that spans both majors. If this PR already declares the release breaking, in the form the repo's release tool reads, a consumer on the new major has to pass instead. If the base's does not pass either, the project is wrong and proves nothing.

A rehearsal that installs without our lockfile pulls versions Trust never saw: give that install the age floor too (`npm install --before <date>`, `bun install --minimum-release-age <seconds>`).

## Base and neighbours

The gates pass on the merge with the current base. Then list the open PRs that move the same dependency or its peers, or change its config; sharing only a lockfile does not count. For each one likely to land first (green, auto-merge on), merge it in too and run the gates again. A pair that must move together and is split over two PRs is a finding.

## The way back

Start the old version on the state the new one wrote.

- It comes up and serves: a revert is enough. This is the last step of the real run, so it costs little.
- It does not, or the update rewrites data, drops a column or raises a format version: a revert is not enough. Rehearse the recovery on a copy, a backup restored and the old version serving from it, and put the steps in the report. Not rehearsed is `missing`.

For a library with no state of its own, name what it writes that outlives the process (cache entries, tokens, serialized rows) or say there is nothing.

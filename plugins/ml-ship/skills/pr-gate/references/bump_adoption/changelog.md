# changelog

Read every release in the range. A bump from 4.2.0 to 4.9.1 passes through seven minors, and a deprecation announced in 4.4 is not in 4.9.1's notes. Dozens of releases are still read whole: put all their notes in one file, drop the lines on docs, CI and contributors, and set every line left against the usage map. The item count is the count of those lines. Name any release you did not read: `verify`'s table is not done without it.

Where the notes are, best first:

1. **The package's own `CHANGELOG.md`**, in the tarball when it ships one, else in the source repo at the new version's tag. It covers the range in one file. In a monorepo it sits in the package's directory, which the registry names beside the repo.
2. **The forge's releases** for the versions in the range. A monorepo lists every package's releases together, so select this package's tags.
3. **A migration or upgrade guide** the notes link. A release that deprecates something usually has one.
4. **The bot's PR body.** It is an excerpt, cut short on a long range and on a group. Use it to find the rest.

```bash
npm view <pkg> versions --json                     # every published version: the list the notes must cover
npm view <pkg>@<new> repository                    # url, and directory in a monorepo
gh api 'repos/<owner>/<repo>/contents/<directory>/CHANGELOG.md?ref=<new tag>' --jq .content | base64 -d
gh api repos/<owner>/<repo>/releases --paginate --jq '.[] | select(.tag_name | startswith("<tag prefix>")) | "\(.tag_name)\n\(.body)\n"'
gh api 'repos/<owner>/<repo>/commits?path=<directory>&sha=<new tag>' --jq '.[].commit.message'   # no notes at all
```

Other registries have the same fields under other names. Check the versions you found notes for against the published list: a version can ship with no tag and no forge release, and its changes are then only in the changelog file or the artifact. A release with no notes anywhere gets the commit list and the artifact sweep below. Say the notes were missing.

Sort each item by what it does, not by what the release calls it, and drop the rest (refactors, docs, their CI):

| Kind | Record |
|---|---|
| Deprecation | The symbol, option or behaviour, what replaces it, and the version or date it will be removed, or "not stated" |
| Feature | The export or option, and what it does that needed our own code before, or what weakness it closes |
| Fix | The bug, and the upstream issue number, which is what a workaround comment cites when it cites anything |
| Breaking | Anything that changes what code written for the old version gets: a removal, a changed default, status code or error, a raised peer or runtime floor. A "fix" that changes observable behaviour belongs here. Not decided in this graph: `match` hands it to `verify` |

**Sweep the artifact for what the notes leave out.** Pack the old and the new version into a scratch folder, scripts off (`npm pack <pkg>@<version> --pack-destination "$SCRATCH"`, once each), and compare them. This is one sweep of the package, not a check per item: `match` confirms the items it keeps.

- Deprecations: `@deprecated` tags the new type declarations have and the old lack, new warning strings in the built code, `#[deprecated]`, `// Deprecated:`, a `DeprecationWarning`. An unannounced deprecation is still one.
- The manifest: `peerDependencies`, `engines` and `exports`, old beside new. A raised floor is a Breaking item even when no release mentions it.
- Our own gates, when a run is at hand: `gh run view --job <job id> --log | grep -i deprecat` on the head's test job, and the same job on the base's latest run. A warning only the head prints is an item. Say so when you skipped it.

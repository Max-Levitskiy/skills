# range

The bot's title names one package and the diff names all of them. Take both versions from the lockfile: a manifest range says what is allowed, the lockfile says what is installed. The bot's own "from" version is a claim, and it is often the last release it looked at, not the one installed.

```bash
gh pr diff <PR> --name-only                       # which manifests and lockfiles moved
git diff <base>...<head> -- <lockfile>            # the resolved versions, old and new
```

- **A group, a lockfile refresh or a raised peer** moves many packages. List them all here. `usage` drops the ones our code never touches.
- **A runtime or image bump** (a Docker base, a toolchain pin, a CI action) has its versions in the Dockerfile, `.tool-versions` or the workflow file. It has release notes and deprecations like any package.
- **A digest or a commit pin** has no version range. Resolve both ends to the tags or commits they point at, and say so when you cannot.

`settled`: this walk already gave these same versions their pass, and a push has brought it back here. The pass belongs to the version range, not to the head SHA, so a push that left the versions alone does not reopen it. If someone else's push touched code or config that uses the package, first bring the usage map and the hand-over list up to date. An earlier session's pass counts only when its result is in front of you: its report in the conversation, or tickets that link this PR. A commit on the branch by someone else proves nothing either way.

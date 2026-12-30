# usage

Build the usage map before reading any release notes, so the notes are read against what we do and not the other way round. Map the PR's head. A bot changes versions, not call sites, but a person may already have pushed a call-site change to the bot's branch: map it as it now is and note the commit.

**What we call.** Grep for the package's specifier, not its name in prose: imports and requires, dynamic imports, re-exports, and its subpaths (`pkg/server`). For each site, list the symbols and options it takes. A map row is symbol, `file:line`, and what we use it for. Tests that pin its behaviour (a status code, an error message) are rows too.

A tool has no imports. Its usage is its config file, the flags our scripts and CI pass it, and the plugins we load into it. A runtime's usage is the APIs and flags of it we rely on.

**What we work around.** This is code that exists because of something the package did wrong or did not do. It is what a fix or a feature in the range can delete, so look for it on purpose:

- patches: a `patches/` folder, `patchedDependencies`, `patch-package`, a vendored copy of one upstream function
- pins: `overrides`, `resolutions`, a `<` range, an exact pin with a comment, the bot's own `allowedVersions` or ignore rule
- suppressions beside its imports: `@ts-expect-error`, `as any`, `# type: ignore`, a lint disable
- comments that link the upstream tracker, or say `workaround`, `HACK`, `TODO` with the package's name
- wrappers and helpers that add what it lacked: a retry, a polyfill, a type shim, a second dependency doing one job it now does itself
- parts of the package we chose not to use and wrote ourselves, with the reason the code or an ADR gives

Each workaround gets a row too, with the upstream issue it cites when it cites one. Most cite none.

- `ok`: the map has at least one row.
- `unused`: no manifest of ours declares the package and nothing imports or configures it. It arrived as someone else's dependency, so there is nothing of ours to compare. Name it in one line.
  Also when a manifest declares it and nothing uses it: no import, no config or script that loads it by name or runs a command it installs, no ambient types (`@types/*`), no package that needs it as a peer. The declaration is then the map's one row. Its removal goes in the report as a drafted ticket, not on this PR, which was asked to move a version.

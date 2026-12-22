# ml-video

`/ml-video:whats-new` makes a short video of a website's latest features, ready
to post. It reads the repository or changelog for user-facing changes, films them
in the real product, and renders an MP4 with captions, a visible cursor, zooms
and title cards in the site's own brand.

```text
/ml-video:whats-new
/ml-video:whats-new https://acme.com, the last two weeks, vertical
/ml-video:whats-new PR #152
```

Install with `/plugin install ml-video@max-skills`. Needs Node 20 or newer. The
first run installs Playwright's Chromium, and ffmpeg when it is not on PATH, into
`~/.cache/ml-video`. Linux and macOS.

## What to know

- It films by clicking real buttons, so it prefers a local or staging copy.
- For a site behind a sign-in, you log in by hand once in a browser it opens. The
  session file stays in the work folder and is deleted afterwards.
- Videos and a record of what each one covered go to
  `~/Videos/whats-new/<site>/<date>/`. The next video starts where that one ended.
- The sound track is silent unless you supply music.
- It never posts anything.

## The studio

The CLI also works alone: `node skills/whats-new/scripts/studio.mjs --help`. The
[storyboard reference](skills/whats-new/references/storyboard.md) covers the file
format. Screen capture is at twice the page size, so zooms stay sharp.

Run `node --test plugins/ml-video/skills/whats-new/scripts/*.test.mjs` for the end-to-end
test. It films a small local page in each format.

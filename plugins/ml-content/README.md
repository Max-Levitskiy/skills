# ml-content

Content about your product, made from the product itself.

`/ml-content:video` makes a short video of a website's latest features, ready
to post. It reads the repository or changelog for user-facing changes, films them
in the real product, and renders an MP4 with captions, a visible cursor, zooms
and title cards in the site's own brand. It can add a voice-over.

```text
/ml-content:video
/ml-content:video https://acme.com, the last two weeks, vertical
/ml-content:video PR #152, with a voice-over
```

Install with `/plugin install ml-content@max-skills`. Needs Node 20 or newer. The
first run installs Playwright's Chromium, and ffmpeg when it is not on PATH, into
`~/.cache/ml-content`. Linux and macOS.

## What to know

- It films by clicking real buttons, so it prefers a local or staging copy.
- For a site behind a sign-in, you log in by hand once in a browser it opens. The
  session file stays in the work folder and is deleted afterwards.
- Videos and a record of what each one covered go to
  `~/Videos/whats-new/<site>/<date>/`, or the folder you set. The next video starts where that one ended.
- The sound track is silent unless you turn on the voice or supply music.
- It never posts anything.

## The voice

The first run asks once whether videos should be narrated, and by whom: Fish Audio, OpenRouter, a
local Kokoro server, your own OpenAI-shaped server, or macOS `say`. These are the providers
[`ml-voice`](../ml-voice) has, under the same key names, and its voice can be reused. Rendering with
a voice needs [Bun](https://bun.sh).

The answers live in agent-config under `content-video`, with the default format and the folder videos
go to. Change them in the `/agent-config` pane; a repository can set its own voice. Say "silent" or
"with a voice" to override it for one video. Spoken lines are cached beside the video, so rendering
again pays only for lines that changed.

## The studio

The CLI also works alone: `node skills/video/scripts/studio.mjs --help`. The
[storyboard reference](skills/video/references/storyboard.md) covers the file
format. Screen capture is at twice the page size, so zooms stay sharp.

Run `node --test plugins/ml-content/skills/video/scripts/*.test.mjs` for the end-to-end
test. It films a small local page in each format. `bun test ./plugins/ml-content/skills/video/scripts/voice`
covers the voice, against a fake speech server.

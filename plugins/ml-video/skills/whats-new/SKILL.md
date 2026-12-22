---
name: whats-new
description: Make a short "what's new" video for a website or web app - find the latest user-facing changes, film them in the real product, and render a captioned, branded MP4 for social media. Use when the user wants a feature-update, release, changelog, launch or demo video of a site, or asks to show new features or a PR on video, in landscape, square or vertical.
---

# What's new video

The video shows people what they can now do. You choose the news, write a
**storyboard**, and the bundled studio films the live product and adds the
captions, cursor, zooms and cards. Every caption is a claim, and the picture
under it is the proof.

`studio` below means `node <this-skill-dir>/scripts/studio.mjs`. It needs Node
20 or newer; run `studio setup` once if it reports something missing.

## 1. Settle the target

You need three things. Take them from the request and the current folder, and ask
only for what you cannot find.

- **The product**: a URL, a repository, or both.
- **The range**: what counts as latest. If `~/Videos/whats-new/<site>/` holds an
  earlier video, start where its `release.json` ends. Otherwise use what the user
  named, else the last 30 days. Reach further back when that yields fewer than
  two changes worth showing.
- **The format**: `landscape` (X, LinkedIn, YouTube) unless the user names a
  place. `square` suits feeds; `vertical` suits Reels, Shorts and TikTok and
  films the mobile layout.

Work in `~/Videos/whats-new/<site>/<YYYY-MM-DD>/`, or where the user says.

## 2. Find the news

- **Repository**: fetch first and read the remote default branch, since local
  checkouts go stale. In a busy repository, narrow to the folders that hold pages
  and components (`git log origin/main --since=… -- <paths>`), then read the diffs
  of what is left. Titles mislead in both directions.
- **URL only**: read the site's changelog, release notes, blog or news page, and
  the releases of any public repository it links to. Check that a release is
  published: a tag alone is not. If all of that is empty, ask the user what is
  new.

Pick one to four changes a customer would care about, strongest first. Leave out
refactors, fixes nobody noticed, and anything you cannot show on screen. "New"
means customers first got it in the range: a new guide to an old feature is not
a new feature.

When the product is a command-line tool or a library, its website can only show
documentation. Say so before filming, and let the user choose between that and a
terminal recording made with another tool.

Then open each one in the place you will film it and use it by hand. Start with
`studio look <url>`, which saves a screenshot at the filmed size and a list of the
page's controls to take selectors from. A change
that is merged can still be undeployed, behind a flag or broken. Drop what you
cannot reproduce. When you film something that is not live for customers yet, the
outro says "Coming soon".

Done when every chosen change has a source (PR, commit or changelog URL) and you
have seen it work.

## 3. Choose where to film

Prefer a local or staging copy: filming clicks real buttons, and on production
that creates real records, sends real emails and spends real money. On
production, film only pages that read, unless the user approves the exact writes.

- **Sign-in**: use a development login if the project has one. Otherwise ask the
  user to run `! studio login <url> <work-dir>/auth.json`, written out with the
  full path, and load the file as `storageState`. It holds a live session:
  delete it when the video is finished, and keep passwords and tokens out of the
  storyboard.
- **What is in frame**: everything visible gets published. Use an account with
  invented names and believable content. Test leftovers, empty states, real
  customers and private data all stay out of the picture.

## 4. Write the storyboard

Read [references/storyboard.md](references/storyboard.md) for the file format,
the camera API and a complete example, then write `storyboard.mjs` in the work
folder.

- **Length**: 30 to 60 seconds in total, 5 to 12 per scene, at most two captions
  each. Feeds autoplay on mute, so the captions carry the whole story.
- **Captions**: say what the viewer can do now, in their words, in at most 10
  words. "Bring back any old version" works; "Add version restore endpoint" does
  not. Name nothing the picture does not show.
- **Scenes**: open on a picture that already looks good and end on the result.
  Sign-in, navigation and loading happen outside scenes or in `offCamera`.
- **Brand**: take the colours, font and logo from the site itself. `studio look`
  prints them. A wordmark built from inline SVG and text can be saved with a
  Playwright element screenshot, `omitBackground: true`.
- **Cards**: the intro names the news in two to five words. The outro has one
  line and the address. Card art is optional. If an image generation skill such
  as `ml-images:generate` is available and the user wants it, ask for art with no
  text and empty space where the copy sits: the left half for landscape, the
  lower half for square and vertical.

## 5. Film

```bash
studio rehearse storyboard.mjs --format landscape   # fast: checks selectors and framing
studio record   storyboard.mjs --format landscape
studio render   storyboard.mjs --format landscape   # re-run alone after changing brand, intro or outro
```

Rehearse until it passes, viewing the review sheet each time. It shows captions,
cursor and zooms as they will be framed. A failure names its
scene and saves a screenshot. Give each format its own rehearsal, since the
layout differs. Film one format at a time: a busy machine drops frames.

## 6. Watch it, then fix it

`render` prints warnings and writes review sheets: stills of how each scene opens,
of long captions every few seconds, and of how each caption ends. View every sheet
and check each still:

- The picture proves the caption, and the result is on screen when it ends.
- The scene opens on finished content rather than a blank area, spinner or
  half-drawn page.
- The product looks right at this size: no overlapping buttons or cut-off text.
- Nothing private, fake-looking or developer-only is visible.
- Card text is clear of the art, and the wording is right.

Fix and re-render until the sheets are clean and each warning is fixed or has a
reason. A flaw in the product itself, such as a broken layout, goes in your
report; film around it rather than editing the product.

## 7. Deliver

Write `release.json` beside the video so the next one knows where to start:

```json
{ "site": "example.com", "from": "<sha, tag or date>", "to": "<sha, tag or date>",
  "features": [{ "title": "Bring back any version", "source": "<PR, commit or URL>" }] }
```

Delete `auth.json` and `out/*/frames`. Give the user the video (send the file if
you can), a short post text to go with it, the changes you left out, and anything
to check before posting, such as "Coming soon" wording. Posting is the user's
move. The sound track is silent unless you pass `--music <file>` with a track
they have the rights to.

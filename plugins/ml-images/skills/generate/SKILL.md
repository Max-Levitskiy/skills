---
name: generate
description: Generate or edit raster images through the signed-in Codex or Antigravity CLI — hero art, illustrations, product shots, social cards, transparent cutouts — from a visual brief and optional reference images. Use when the user asks for an image or an edit of one, or when a design, page, deck or document being built has an image slot to fill. Other skills call it once per image.
argument-hint: "[codex|agy] [output path] <brief>"
---

# Generate images

One helper call turns one **brief** into one image file through a CLI the user is
signed in to. Each call spends that subscription's quota and sends the brief and
references to OpenAI (`codex`) or Google (`agy`). A request for an image, or a
calling skill whose user asked for generated imagery, is the go-ahead. When
imagery would only be a nice addition, offer it in one line first.

Logos, icons, charts, diagrams and UI need exact geometry: draw those in SVG or
code. Headlines and labels belong in HTML over the image, so ask for empty space
where the copy will sit.

## What each image needs

The caller, a user or another skill, supplies these. Fill gaps from the work
around the image: the layout gives the slot, the design's palette and tone give
the style. Ask only for a source image that an edit needs and lacks.

- **Slot**: where the image goes, which fixes its shape. Hero or banner
  `--aspect 16:9` or `21:9`; card or thumbnail `4:3` or `3:2`; avatar, tile or
  cutout `1:1`; story `9:16`; social card `--size 1200x630`. Use `--size` when
  the layout needs exact pixels. An edit keeps its first reference's shape.
- **Destination**: a path in the project's asset folder, or `./images`, named
  for the slot. The extension picks the format: `.webp` for pages, `.png` for
  transparency or further editing, `.jpg` where WebP is unwelcome.
- **References**: images to edit or to match, each with a role stated in the
  brief. Send only images the user has put in play.
- **Provider**: the one named (Antigravity or Gemini means `agy`), otherwise
  `auto`, which takes `codex` when installed and `agy` when not. Transparency
  needs `codex`; `agy` returns opaque images. Inside Codex itself, use the
  native image tool for Codex work and this helper only for `agy`.

## Write the brief

Say what the image is for, then subject, framing, style, lighting, background
and the space to keep empty. State the constraints that matter: "no text",
"transparent background", "subject in the right half". For an edit, name what
to preserve and the single thing to change, as in "Edit the reference. Preserve
the composition and style exactly. Change only the time of day to night." Quote
any copy that must appear in the image exactly as the user wrote it.

## Run

```bash
bun "${CLAUDE_SKILL_DIR}/scripts/render.ts" auto assets/hero.webp --aspect 16:9 <<'VISUAL_BRIEF'
Hero background for a kite festival landing page. Flat vector kites over rolling
green hills, subjects in the right half, calm empty sky on the left. No text.
VISUAL_BRIEF
```

Add `--ref <path>` once per reference, in the order the brief names them, and
`--overwrite` to replace a file on purpose. The quoted heredoc keeps the brief
literal, so pick a delimiter the brief doesn't contain. Outside Claude Code the
script sits at `scripts/render.ts` beside this file.

A call takes 30 to 70 seconds and up to several minutes when the provider is
short of capacity, because the helper retries a run that returned no image. Give
the command a 10 minute timeout.

## Sets

Images that appear together need one look. Write a **style block** once
(medium, palette with hex values, shape and line language, lighting, level of
detail) and paste it unchanged into every brief of the set. Generate one
**anchor** image first and check it. Then pass the anchor as `--ref` to the rest
with "Use the reference only for style" ahead of each new subject, and issue
those calls together so they run in parallel.

## Check

The helper prints one JSON line per image. View every file and compare it with
its brief: subject, empty space, reference fidelity, spelling of any text.
`transparent` reports a real alpha channel. A `crop_loss` above 0.15 means the
provider ignored the shape and the crop cut into the picture, so regenerate. For
a miss, make one corrected attempt with the brief changed for that defect, then
report what remains instead of spending more quota.

When the helper fails it prints the provider's own reason. "No image after N
attempts" cost nothing: pass the reason on. Another provider means the brief
goes to another company, so switch only when the user or the calling skill has
allowed either one. A non-zero CLI exit is usually login or quota, fixed by the
user running `codex login` or `agy login`. After a timeout or a "found N images"
message an image may exist, so inspect the reported folder before another
attempt.

Done means every slot has a file you viewed that matches its brief, or a stated
reason it does not. Report each path, the provider used and any discrepancy.

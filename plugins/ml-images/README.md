# ml-images

Generate and edit raster images from Claude Code or Codex through a CLI you are
already signed in to: Codex (`codex`) or Google Antigravity (`agy`). No API key.

Install with `/plugin install ml-images@max-skills` after adding the marketplace.
You need one of the two CLIs signed in to an account with image generation, and
[Bun](https://bun.com) recent enough to have `Bun.Image` (validated on 1.4.5).
The helper has no other dependencies. macOS and Linux.

```text
/ml-images:generate images/cover.webp A wide cut-paper skyline of Kraków at dawn
/ml-images:generate agy images/night.png Use images/cover.webp as reference. Change only the time to night.
```

Claude also reaches for the skill when you ask for an image in plain words or
when a design it is building has an image slot to fill.

## What it is for

| Use | How |
| --- | --- |
| Hero or section art for a page | `--aspect 16:9`, brief names the empty space for copy |
| Social card, thumbnail, exact-size slot | `--size 1200x630` crops and resizes to the pixel |
| A set with one look (features, blog covers) | one approved anchor image passed as `--ref` to the rest |
| Edit or variant of an existing image | `--ref`, brief names what to preserve and what to change |
| Cutout, sticker, mascot on transparency | `codex`, a `.png` or `.webp` destination |
| Product shot in a new setting | `--ref` the product photo |

Logos, icons, charts and diagrams are better drawn as SVG or code.

## Use it from another skill

A skill in another plugin asks for images by invoking `ml-images:generate`, once
per image, with the slot, the destination path, the brief and any references.
List the plugin in the caller's `.claude-plugin/plugin.json` so it is enabled
together with it:

```json
{ "dependencies": ["ml-images"] }
```

A line like this in the calling skill is enough:

```markdown
For each image slot in the design, invoke `ml-images:generate` with the slot's
shape, a destination under `assets/`, and a brief that carries the design's
style block. Generate one image first, then the rest with it as the style reference.
```

The helper is also callable directly. It reads the brief on stdin and prints one
JSON line:

```bash
bun skills/generate/scripts/render.ts auto assets/og.webp --size 1200x630 < brief.txt
# {"provider": "codex", "path": ".../assets/og.webp", "size": [1200, 630], "transparent": false,
#  "source": ".../exec-….png", "source_size": [1672, 941], "crop_loss": 0.066, "attempts": 1}
```

## What to know

- The brief and references go to OpenAI or Google under your subscription. Their
  quota, charges and retention settings apply. Antigravity receives the prompt
  as a process argument.
- `auto` takes `codex` when installed, otherwise `agy`. The helper never switches
  provider on its own.
- A run that ends without an image is retried on the same provider, twice by
  default (`--retries`). Antigravity's image model is often out of capacity on
  the first try.
- An existing destination is refused unless you pass `--overwrite`. The
  provider's original stays in its own folder, reported as `source`.
- Transparency comes from Codex only. Antigravity returns opaque JPEGs.
- Both CLIs run from a temporary directory with your own user settings and
  tools. That directory does not isolate a CLI from your machine. Use trusted
  configurations.
- In Codex the skill is explicit-only (`agents/openai.yaml`), since Codex has a
  native image tool.

## Compatibility

Validated live on 2026-12-15 with codex-cli 0.170.0 and agy 1.5.31: generation,
reference edits, style references, transparency and three parallel calls.

[Codex exec](https://developers.openai.com/codex/noninteractive/) supplies a
thread ID and writes to `$CODEX_HOME/generated_images/<thread>/`.
[Antigravity print mode](https://antigravity.google/docs/cli/headless/) supplies
a conversation ID and writes to `~/.gemini/antigravity-cli/brain/<conversation>/`.
These layouts are implementation details and can change. A session with several
images or no ID stops the helper for inspection.

Run `bun test plugins/ml-images` for the offline tests. To
smoke test a new CLI version, run the two examples above and view both files.

---
name: generate
description: Generate or edit a raster image via Codex or Google Antigravity CLI, optionally using reference images. Use for explicit image requests such as hero art, illustrations, product mockups and image variants.
disable-model-invocation: true
argument-hint: "[codex|agy] [output.png] <brief>"
---

Use the requested provider (Antigravity or Gemini means agy). Otherwise prefer
codex if installed, then agy. Tell the user which service will receive the
brief and references. Never silently retry with another service. For a comparison
explicitly requested by the user, use the same brief and distinct filenames.
From Codex itself prefer native image_gen for Codex work unless CLI execution
was explicitly requested. Never invoke this skill recursively.

1. Inspect any supplied references. Identify each by order, specify what to
   preserve and what to change. Send only authorized images and relevant text.
   If a requested edit has no source, ask for it. For exact data charts or
   schematics use deterministic drawing tools instead.
2. Write a concise brief covering intended use, subject, framing, aspect ratio,
   style, lighting, background, constraints and exact quoted copy. Preserve the
   user's wording for text. For variations change one feature at a time.
3. Check the selected CLI is on PATH and Python can import Pillow >= 11.
   Use the installed skill directory (in Claude Code, ${CLAUDE_SKILL_DIR}).
   Choose an unused descriptive PNG path in the requested directory or ./images.
   Run the helper once per image. Example with an optional repeated --ref flag
   (omit it for text-only generation). Keep input literal using a unique quoted
   heredoc delimiter absent from the brief. Quote all paths safely.

   ```bash
   python3 "${CLAUDE_SKILL_DIR}/scripts/render.py" agy images/hero.png --ref product.png <<'VISUAL_BRIEF'
   Wide storefront banner. Preserve the reference product shape and label.
   Replace only the setting with warm oak in soft daylight. Leave the left third empty.
   VISUAL_BRIEF
   ```

4. Read the resulting image visually. Check subject, reference fidelity, text,
   cropping and requested transparency. Verify actual size from JSON. Report
   the path, provider and discrepancies. On failure check login, tool availability
   and reported session folder. Never pick the newest global image, enable
   unrestricted permissions, or switch to a paid API. Check before spending
   quota on another attempt.

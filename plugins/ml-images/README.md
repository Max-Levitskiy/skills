# ml-images

Install with `/plugin install ml-images@max-skills` after adding the marketplace.
Use Python 3.10+ with Pillow 11+ on macOS or Linux. A virtual environment with
`python3 -m pip install 'Pillow>=11'` works. Sign in interactively to the
chosen CLI first. Its account must have image generation enabled.

```text
/ml-images:generate codex images/cover.png A wide cut-paper skyline of Kraków at dawn
/ml-images:generate agy images/night.png Use images/cover.png as reference. Change only the time to night.
```

The helper uses existing CLI authentication and quota. Provider charges and
retention settings apply. Antigravity receives the prompt as a process argument.
Both CLIs run from a temporary directory with their own user settings and tools.
This directory does not isolate a CLI from your machine. Use trusted configurations.
The helper retains provider originals and publishes a decoded PNG without overwriting.
PNG conversion does not add transparency to opaque images.

## Compatibility

[Codex exec](https://developers.openai.com/codex/noninteractive/) supplies a
thread ID. [Antigravity print mode](https://antigravity.google/docs/cli/headless/)
supplies a conversation ID in its stream. The local artifact layouts are
implementation details and can change. Sessions with multiple outputs or
missing IDs require inspection. Run `python3 tests/test_render.py` from this
plugin directory for offline tests. To smoke test a new CLI version, run the
examples above and inspect both files and the preserved composition.

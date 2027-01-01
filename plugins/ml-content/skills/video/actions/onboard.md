---
id: onboard
type: prompt
parallel: false
---

The video skill's settings (agent-config namespace `content-video`) are missing the keys in `keys`.
Ask the user with the available question tool (or chat), then write the answers with `agent-config
write content-video`. Pass `--from <the skill dir>` (the parent of this `actions/` folder) to every
`agent-config` call.

1. **Should videos be narrated?** If not, write `voice.provider: "none"` and stop here: it is not
   asked again, and the user can turn narration on later by asking.
2. **Reuse the read-aloud voice?** When `~/.agents/config/voice-reader/config.json` exists, the
   user already chose a voice for `ml-voice`, under the same key names. Offer it first: copy its
   `voice.provider`, that provider's block and its credential reference, and nothing else. Still
   offer a different voice, since these videos are published, and do not reuse a voice that clones a
   real person or a character (look its name up with `choices`): keep the provider and pick another.
3. **`voice.provider`**, when not reused:
   - `openrouter`: drama-3 and other speech models, paid per character. A video is a few hundred
     characters, so well under a cent with drama-3.
   - `fish-audio`: Fish Audio's own API, paid from API credit.
   - `kokoro`: local and free; needs the Kokoros server listening.
   - `self-hosted`: the user's own OpenAI-shaped speech server; ask for `selfHosted.url`.
   - `say`: built into macOS, robotic. macOS only.
4. **The credential**, for openrouter (`credentials.openrouterKey`) or fish-audio
   (`credentials.fishAudioKey`): where the key lives (`1password`, `env`, `dotenv`, `keychain` or
   `command`). Never accept the key itself as text.
5. **The voice**: list with `agent-config choices content-video <provider>.voice` (`fishAudio.voice`,
   `openrouter.voice`, `kokoro.voice`, `selfHosted.voice`, `say.voice`; add `--search <text>` for the
   Fish Audio library) and offer the closest few by label, storing the `value`. Public libraries
   hold clones of real people: leave out any voice named for a celebrity or another real person.

Recommend the global layer. When one product should have its own voice, put that provider's voice
key in the product's repo layer; a credential never goes there. `write` replaces the whole layer, so
read it first and write the merged whole. Then run the `verify` action, unless the provider is
`none`.

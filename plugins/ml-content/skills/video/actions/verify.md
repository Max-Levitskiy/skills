---
id: verify
type: prompt
parallel: false
---

Make one real sample and let the user hear it. It is a paid request of about 60 characters with
openrouter or fish-audio. Nothing to do when `voice.provider` is `none`.

```bash
bun <the skill dir>/scripts/voice.ts sample <a scratch folder>
```

It prints the path of the sound file. Send the file to the user, or give them its path, and ask
whether the voice is right. Configured means the voice spoke, not that a file was written.

On a failure, name the reference, URL or server that failed and the fix (`op signin`, an unset
variable, a server that is not running), and leave the config as it is.

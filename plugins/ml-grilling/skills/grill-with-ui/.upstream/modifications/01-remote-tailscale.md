---
name: remote-tailscale
added: 2026-10-12
files: [server.mjs, SKILL.md, README.md]
---

## Modification

I run the agent on a remote Linux machine (WSL) and read the page on my Mac, both on the same
Tailscale network. Serve the grill page on the machine's Tailscale address instead of
127.0.0.1, and open it in the Mac's default browser automatically as soon as the server is
listening, on every start and resume, so I never have to copy a URL. Configuration is two
environment variables, `GRILL_HOST` (the address to bind, with `tailscale` meaning "this
machine's Tailscale IPv4") and `GRILL_OPEN` (a shell command run with the URL). With neither
set, behave exactly as upstream. Never bind `0.0.0.0` by default: the Send endpoint must not be
exposed beyond the tailnet. The skill text should say the page was opened rather than asking
the user to open it.

## Applied

Modification 02 replaced the two environment variables with agent-config keys; what remains of
this one, on top of upstream's own `--host` / `--open` support:

- `server.mjs`: `bindHost(h)` turns `tailscale` into this machine's Tailscale IPv4 (the
  100.64.0.0/10 address on an interface named `tailscale*`, else `tailscale ip -4`, else the only
  100.64.0.0/10 address present, since carrier NAT shares that range; it dies with a message when
  there is none or several) and returns anything else as is. `cmdServe` assigns the result to
  upstream's `host`, so upstream's `?t=` token, `selfHosts` and `selfOrigins` cover it. `display`
  brackets an IPv6 host in the url.
- `SKILL.md`: Start step 5 says "opened" rather than asking the user to open the page, and to keep
  the `?t=` token in the URL.
- `README.md`: section "Running the agent on a remote machine" after the `GRILL_HOME` line, with
  the Tailscale + `ssh mac open` example and the warning against `0.0.0.0`.

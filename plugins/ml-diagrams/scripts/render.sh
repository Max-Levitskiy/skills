#!/usr/bin/env bash
# Draw one diagram, read from stdin, as a PNG at twice its natural size.
#
#   render.sh <mermaid|dot|d2> <out.png>
#
# A fence is drawn unasked, and its text can come from a page or file the agent read, so no
# renderer may fetch: an image URL in a diagram would send data out as it is drawn. mmdc's
# browser gets a dead proxy (puppeteer.json); d2 leaves links alone with --bundle=false, and
# rsvg-convert and dot load nothing remote.
set -euo pipefail

lang="${1:?language}"
out="${2:?output file}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

need() {
  command -v "$1" >/dev/null 2>&1 || { echo "$1 is not installed ($2)" >&2; exit 127; }
}

mkdir -p "$(dirname "$out")"
# Beside the output, so the last step is a rename and a reader never sees half a file.
tmp="$(mktemp -d "$(dirname "$out")/.draw-XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

case "$lang" in
  mermaid)
    need mmdc "npm install -g @mermaid-js/mermaid-cli"
    mmdc -q -p "$here/puppeteer.json" -b white -s 2 -i - -o "$tmp/out.png" >&2
    ;;
  dot)
    need dot "brew install graphviz"
    dot -Tpng -Gdpi=144 -Gpad=0.15 -Gfontname=Helvetica -Nfontname=Helvetica -Efontname=Helvetica -o "$tmp/out.png"
    ;;
  d2)
    need d2 "brew install d2"
    need rsvg-convert "brew install librsvg"
    d2 --bundle=false --pad 16 --timeout 20 - "$tmp/out.svg" >&2
    rsvg-convert -z 2 -b white -o "$tmp/out.png" "$tmp/out.svg"
    ;;
  *)
    echo "unknown diagram language: $lang" >&2
    exit 2
    ;;
esac

[[ -s "$tmp/out.png" ]] || { echo "$lang drew nothing" >&2; exit 1; }
mv -f "$tmp/out.png" "$out"

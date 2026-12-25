#!/usr/bin/env bash
#
# Runs one of the tools in scripts/watch-rig/ (compare or cost) on the Python of the pebble-tool that
# mise.toml pins. It brings what they need: libpebble2, pypkjs (the emulated phone) and Pillow.
#
# Usage: scripts/watch-rig.sh <compare|cost> [arguments]
set -euo pipefail

cd "$(dirname "$0")/.."
tool="scripts/watch-rig/${1:?Usage: $0 <compare|cost> [arguments]}.py"
shift

installed=$(mise where pipx:pebble-tool)
# mise installs pebble-tool with uv, or with pipx, which puts it one folder deeper.
for python in "$installed/pebble-tool/bin/python" "$installed/venvs/pebble-tool/bin/python"; do
  if [[ -x "$python" ]]; then
    exec "$python" "$tool" "$@"
  fi
done
echo "$0: no pebble-tool in $installed; run 'mise install'." >&2
exit 1

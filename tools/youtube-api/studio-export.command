#!/bin/zsh -l
# On macOS, open this file in Finder to start a private read-only export.
set -eu
base="${0:A:h}"
exec node "$base/cli.mjs" "$@"

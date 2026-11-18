#!/bin/sh
set -eu
kit="$(cd "$(dirname "$0")/.." && pwd)"
if [ "${1:-green}" = red ]; then
  node "$kit/prepare.mjs" 55 --red
else
  node "$kit/prepare.mjs" 55
fi
exec node "$kit/reproduce.mjs" 55

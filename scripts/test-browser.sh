#!/usr/bin/env bash
# The whole suite, browser tests included, on the Chrome or Chromium this machine has.
# Set CHROMIUM_BIN to use another one.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${CHROMIUM_BIN:-}" ]; then
  for candidate in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" google-chrome chromium chromium-browser; do
    if CHROMIUM_BIN="$(command -v "$candidate")"; then break; fi
  done
fi
if [ -z "${CHROMIUM_BIN:-}" ]; then
  echo "test-browser: no Chrome or Chromium found; install one or set CHROMIUM_BIN" >&2
  exit 1
fi
export CHROMIUM_BIN PI_ROAM_BROWSER_TESTS=1
# Pictures show a made-up owner, not this machine's user.
if [ -n "${SHOTS:-}" ]; then export NODE_OPTIONS="${NODE_OPTIONS:-} --import=./scripts/shots-name.mjs"; fi
exec npm test

#!/usr/bin/env bash
# Visuel regression af rammen i Playwrights officielle image (pinnet på digest).
#   scripts/visuel.sh            tjek mod baselines
#   scripts/visuel.sh --update   lav nye baselines (kun når rammen bevidst ændres)
# Kræver Docker og node_modules fra `pnpm install` (Linux x64). Containeren har intet
# netværk, ingen faste porte og kører som din egen bruger.
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE='mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579'
extra=()
[[ "${1:-}" == --update ]] && extra=(--update-snapshots)
[[ -x node_modules/.bin/playwright ]] || { echo "kør pnpm install først" >&2; exit 2; }
exec docker run --rm --network none --init \
  --name "shipbymorning-visuel-$$" \
  --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI=1 \
  -v "$PWD:/work" -w /work \
  "$IMAGE" \
  node node_modules/@playwright/test/cli.js test -c playwright.visuel.config.ts "${extra[@]}"

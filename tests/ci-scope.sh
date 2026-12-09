#!/usr/bin/env bash
# The latest relevant commit's reviewed trailer can narrow PR checks.
# Never guess that arbitrary changes to the single-file game are UI-only.
set -euo pipefail
base=${1:-}
head=${2:-}
if [[ ! "$base" =~ ^[0-9a-f]{40}$ || ! "$head" =~ ^[0-9a-f]{40}$ ]] ||
   ! git cat-file -e "$base^{commit}" 2>/dev/null ||
   ! git cat-file -e "$head^{commit}" 2>/dev/null; then
  echo full
  exit 0
fi
if ! git diff --quiet "$base...$head" -- baseline/v0.1 tests/simulate.cjs tests/trade-observation.cjs; then
  echo full
  exit 0
fi
if ! message=$(git log --first-parent -1 --format=%B "$base..$head" -- index.html src build.cjs .gitattributes tests baseline/v0.1 .github/workflows/release-validation.yml); then
  echo full
  exit 0
fi
if printf '%s\n' "$message" | git interpret-trailers --parse | grep -Fxq 'CI-Scope: core-only'; then
  echo core
else
  echo full
fi

#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q
git config user.name 'CI Scope Test'
git config user.email 'ci@example.invalid'
mkdir -p tests baseline/v0.1 .github/workflows
echo game > index.html
echo simulation > tests/simulate.cjs
echo trade > tests/trade-observation.cjs
echo baseline > baseline/v0.1/reference.txt
echo ci > .github/workflows/release-validation.yml
git add .
git commit -qm base
base=$(git rev-parse HEAD)
reviewed() { git add .; git commit -qm "$1" -m 'CI-Scope: core-only'; }
normal() { git add .; git commit -qm "$1"; }
expect() {
  local expected=$1 actual
  actual=$(bash "$root/ci-scope.sh" "${2:-$base}" "$(git rev-parse HEAD)")
  [[ "$actual" == "$expected" ]] || { echo "Expected $expected; got $actual" >&2; exit 1; }
}
echo ui >> index.html
normal 'Unreviewed game edit'
expect full
echo style >> index.html
reviewed 'Reviewed whole PR diff: presentation only'
expect core
echo notes > README.md
normal 'Docs archive'
expect core
echo more >> README.md
reviewed 'Docs trailer must not change scope'
expect core
echo world >> index.html
normal 'New relevant edit invalidates earlier review'
expect full
echo report >> README.md
reviewed 'Docs trailer cannot narrow unreviewed game edit'
expect full
echo changed >> tests/simulate.cjs
reviewed 'Simulation tool change cannot narrow'
expect full
git reset -q --hard "$base"
echo changed >> tests/trade-observation.cjs
reviewed 'Trade tool change cannot narrow'
expect full
git reset -q --hard "$base"
echo changed >> baseline/v0.1/reference.txt
reviewed 'Baseline change cannot narrow'
expect full
git reset -q --hard "$base"
echo changed >> .github/workflows/release-validation.yml
reviewed 'Reviewed CI-only maintenance'
expect core
for relevant in src/core.js build.cjs .gitattributes; do
  git reset -q --hard "$base"
  mkdir -p src
  echo source > "$relevant"
  reviewed 'Reviewed source/build change'
  expect core
  echo changed >> "$relevant"
  normal 'Unreviewed source/build change invalidates earlier review'
  expect full
done
expect full 0000000000000000000000000000000000000000
echo 'PASS: CI scope defaults full, reviewed relevant trailer selects core, docs preserve scope, new relevant edits require review, simulation/baseline force full, missing base defaults full'

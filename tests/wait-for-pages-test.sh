#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export PATH="$tmp:$PATH" PAGES_WAIT_ATTEMPTS=1 PAGES_WAIT_INTERVAL=0
sha=1111111111111111111111111111111111111111
other=2222222222222222222222222222222222222222
cat > "$tmp/gh" <<'EOF'
#!/usr/bin/env bash
cat "$MOCK_RESPONSE"
EOF
chmod +x "$tmp/gh"
export MOCK_RESPONSE="$tmp/response.json"
row() {
  jq -nc --arg sha "$1" --arg status "$2" --arg conclusion "$3" --arg branch "${4:-main}" --arg path "${5:-dynamic/pages/pages-build-deployment}" \
    '{head_sha:$sha,head_branch:$branch,status:$status,conclusion:$conclusion,path:$path,name:"pages build and deployment",created_at:"2026-01-01T00:00:00Z",id:1,html_url:"https://example.invalid/run"}'
}
scenario() {
  local expected=$1; shift
  printf '%s\n' "$@" | jq -s '{workflow_runs:.}' > "$MOCK_RESPONSE"
  local actual=0
  bash "$root/wait-for-pages.sh" owner/repo "$sha" || actual=$?
  [[ "$actual" == "$expected" ]] || { echo "Expected $expected; got $actual" >&2; exit 1; }
}
scenario 0 "$(row "$sha" completed success)"
scenario 1 "$(row "$sha" completed failure)"
scenario 1 "$(row "$sha" in_progress '')"
scenario 1 "$(row "$other" completed success)"
scenario 1 "$(row "$sha" completed success feature/test)"
scenario 1 "$(row "$sha" completed success main other/path)"
scenario 1 "$(row "$other" completed success)" "$(row "$sha" completed failure)"
scenario 1
echo 'PASS: deployment wait requires matching successful main Pages run; failed, pending, unrelated, missing deployments rejected'

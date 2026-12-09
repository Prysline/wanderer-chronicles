#!/usr/bin/env bash
# The branch-based Pages deployment is managed by GitHub, not this workflow.
# Do not run browser acceptance until the exact main commit's deploy succeeds.
set -euo pipefail
repo=${1:?repository required}
sha=${2:?commit required}
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo 'Invalid deployment commit' >&2; exit 2; }
attempts=${PAGES_WAIT_ATTEMPTS:-36}
interval=${PAGES_WAIT_INTERVAL:-10}
for ((i=1; i<=attempts; i++)); do
  # A failed API request is not a successful deployment. Retry only within the bound.
  if data=$(gh api "repos/$repo/actions/runs?head_sha=$sha&branch=main&per_page=100"); then
    row=$(jq -r --arg sha "$sha" '
      [.workflow_runs[] | select(.head_sha == $sha and .head_branch == "main" and
      .name == "pages build and deployment" and .path == "dynamic/pages/pages-build-deployment")]
      | sort_by(.created_at, .id) | last // empty
      | [.status, (.conclusion // "-"), .html_url] | @tsv' <<< "$data")
    if [[ -n "$row" ]]; then
      IFS=$'\t' read -r status conclusion url <<< "$row"
      echo "Pages deployment for $sha: $status / $conclusion ($url)"
      if [[ "$status" == completed ]]; then
        if [[ "$conclusion" == success ]]; then
          echo "PASS: exact main deployment succeeded: $url"
          exit 0
        fi
        echo "Pages deployment did not succeed: $conclusion" >&2
        exit 1
      fi
    else
      echo "Matching Pages deployment not created yet ($i/$attempts)"
    fi
  else
    echo "Deployment lookup unavailable ($i/$attempts)" >&2
  fi
  if ((i < attempts)); then sleep "$interval"; fi
done
echo "Timed out waiting for successful Pages deployment of $sha" >&2
exit 1

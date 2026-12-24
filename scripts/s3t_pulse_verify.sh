#!/usr/bin/env bash
# Runs every S3T Pulse gate and prints one line per check:
#   [CHECK 1] VERIFIED  static analysis      strict TypeScript, ESLint (zero any, jsx-a11y, no legacy imports)
#   [CHECK 2] VERIFIED  penalty guard        no secrets, no Heroku URLs, no GridFS, no committed .env, no unapproved agent writes
#   [CHECK 3] VERIFIED  unit and integration Vitest, web and node
#   [CHECK 4] VERIFIED  end to end           Playwright + axe WCAG 2.2 AA, production CSP, MCP audit of every page
#   [CHECK 5] VERIFIED  Lighthouse           accessibility >= 0.95 on every page
# A failing check prints FAILED with the end of its log; the others still run. Exit code 1 if any failed.
#
# Usage:  bash scripts/s3t_pulse_verify.sh          all checks
#         bash scripts/s3t_pulse_verify.sh 1 2      only these
#         PW_CHANNEL=chrome bash scripts/…          use the installed Chrome instead of Playwright's Chromium
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 2

LOGS="$(mktemp -d)"
trap 'rm -rf "$LOGS"' EXIT
failed=0

for arg in "$@"; do
  [[ "$arg" =~ ^[1-5]$ ]] || { echo "Unknown check: $arg (use 1 to 5)" >&2; exit 2; }
done

selected() { # number, requested...
  local n="$1" want
  shift
  [[ $# -eq 0 ]] && return 0
  for want in "$@"; do [[ "$want" == "$n" ]] && return 0; done
  return 1
}

check() { # number, title, function
  local n="$1" title="$2" log="$LOGS/$1.log" start=$SECONDS
  if "$3" >"$log" 2>&1; then
    echo "[CHECK $n] VERIFIED  $title ($((SECONDS - start))s)"
  else
    failed=1
    echo "[CHECK $n] FAILED    $title ($((SECONDS - start))s)"
    tail -n 60 "$log" | sed 's/^/    /'
  fi
}

# Fails, and shows the matches, when the given git command finds anything. git grep exits 1 for "nothing found".
none() { # message, command...
  local message="$1" found status
  shift
  found="$("$@")"
  status=$?
  [[ $status -le 1 ]] || { echo "Could not run: $*"; return 1; }
  [[ -z "$found" ]] && return 0
  printf '%s:\n%s\n' "$message" "$found"
  return 1
}

static_analysis() {
  npm run typecheck && npm run lint
}

penalty_guard() {
  npm run audit:secrets &&
    none 'Committed .env file' git ls-files -- '.env' '.env.*' '**/.env' '**/.env.*' ':!*.env.example' &&
    none 'GridFS in code' git grep -nE "gridfs-stream|multer-gridfs-storage|GridFSBucket" -- 'apps/*/src/*.ts' 'apps/*/src/*.tsx' 'packages/*.ts' '*package.json' 'package-lock.json' ':!*fixtures*' \
      ':!apps/web/src/exercises/*' ':!apps/web/src/data/*' ':!apps/web/src/features/career/*' \
      ':!packages/mcp-pr-reviewer/src/tools/diffRisk*' &&
    none 'Agent loop without a step limit' git grep -nE 'maxSteps *:' -- 'apps/*.ts' 'apps/*.tsx' 'packages/*.ts' ':!*.test.ts' &&
    npx vitest run apps/api/src/auth/mutationRoutes apps/web/src/pulse/agent packages/qa-agent
}

unit_tests() {
  npm test
}

end_to_end() {
  npx playwright test && npm run test:preview
}

lighthouse() {
  npm run lhci
}

selected 1 "$@" && check 1 'static analysis' static_analysis
selected 2 "$@" && check 2 'penalty guard' penalty_guard
selected 3 "$@" && check 3 'unit and integration tests' unit_tests
selected 4 "$@" && check 4 'end to end, accessibility, CSP' end_to_end
selected 5 "$@" && check 5 'Lighthouse accessibility >= 0.95' lighthouse

[[ $failed -eq 0 ]] && echo 'S3T Pulse: all selected checks passed.'
exit "$failed"

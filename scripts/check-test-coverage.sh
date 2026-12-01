#!/usr/bin/env bash

# check-test-coverage.sh
# Enforce ≥ 95 % line coverage on every .ts/.tsx file a change touches (constitution VI).
# Adapted from the OS's script (os@804efb8a): v8 provider, no skip list, and no default base.

set -euo pipefail

MIN_COVERAGE="${MIN_COVERAGE:-95}"
BASE_BRANCH="${BASE_BRANCH:-}"

RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

echo_step()    { echo -e "\n${BLUE}→ $1${NC}"; }
echo_success() { echo -e "${GREEN}✔ $1${NC}"; }
echo_error()   { echo -e "${RED}✖ $1${NC}" >&2; }

# The base is never guessed: `revamp` shares no history with `main`, so a wrong default would
# measure against an unrelated tree. CI passes the pull request's base, the pre-push hook its
# remote's `revamp`.
if [[ -z "${BASE_BRANCH}" ]]; then
  echo_error "BASE_BRANCH is unset. Run with BASE_BRANCH=<remote>/revamp (CI passes origin/<base>)."
  exit 1
fi
if ! git rev-parse --verify --quiet "${BASE_BRANCH}^{commit}" > /dev/null; then
  echo_error "BASE_BRANCH '${BASE_BRANCH}' does not resolve to a commit. Fetch it first."
  exit 1
fi
if ! merge_base=$(git merge-base "${BASE_BRANCH}" HEAD); then
  echo_error "BASE_BRANCH '${BASE_BRANCH}' shares no history with HEAD."
  exit 1
fi

echo_step "Detecting changed files against ${BASE_BRANCH} (merge base ${merge_base:0:9})..."

# Committed changes since the merge base, plus anything modified or added in the working tree,
# so an uncommitted change is measured rather than reported as "no changed files".
CHANGED_FILES=$(
  {
    git diff --name-only "${merge_base}" HEAD
    git diff --name-only HEAD
    git ls-files --others --exclude-standard
  } | sort -u
)

SOURCE_FILES=()
while IFS= read -r file; do
  [[ -n "${file}" && -f "${file}" ]] || continue
  [[ "${file}" =~ \.(ts|tsx)$ ]] || continue
  [[ "${file}" =~ (\.test\.|\.spec\.|\.d\.ts$|(^|/)__tests__/|(^|/)__mocks__/) ]] && continue
  case "${file}" in
    e2e/* | scripts/* | public/* | components/ui/* | vitest.config.ts) continue ;;
  esac
  SOURCE_FILES+=("${file}")
done <<< "${CHANGED_FILES}"

if [[ ${#SOURCE_FILES[@]} -eq 0 ]]; then
  echo_success "No .ts or .tsx source file changed against ${BASE_BRANCH}."
  exit 0
fi

printf "Changed source files:\n"
for f in "${SOURCE_FILES[@]}"; do echo "  • $f"; done

include_args=()
for file in "${SOURCE_FILES[@]}"; do
  # Brackets in Next.js routes ([tenantKey]) are glob classes to the include matcher.
  escaped_file="${file//\[/\\[}"
  escaped_file="${escaped_file//\]/\\]}"
  include_args+=("--coverage.include=${escaped_file}")
done

coverage_dir=$(mktemp -d)
trap 'rm -rf "${coverage_dir}"' EXIT

cmd_args=(
  node_modules/.bin/vitest run
  --coverage.enabled
  --coverage.provider=v8
  --coverage.reporter=json
  --coverage.reporter=text
  "--coverage.reportsDirectory=${coverage_dir}"
  --coverage.thresholds.lines=0
  --coverage.thresholds.functions=0
  --coverage.thresholds.branches=0
  --coverage.thresholds.statements=0
  "${include_args[@]}"
)

echo_step "Running coverage..."
set +e
output=$("${cmd_args[@]}" 2>&1)
exit_code=$?
set -e
echo "${output}" | tail -n 80

if [[ ${exit_code} -ne 0 ]]; then
  echo_error "Tests failed"
  exit 1
fi

coverage_json="${coverage_dir}/coverage-final.json"
if [[ ! -f "${coverage_json}" ]]; then
  echo_error "Coverage JSON not found at ${coverage_json}"
  exit 1
fi

OVERALL_SUCCESS=true
for file in "${SOURCE_FILES[@]}"; do
  pct=$(node -e "
    const data = JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8'));
    const rel = process.argv[2];
    const entry = Object.entries(data).find(([key]) => key === process.argv[3] || key.endsWith('/' + rel))?.[1];
    if (!entry || !entry.statementMap || !entry.s) { console.log('none'); process.exit(0); }
    const hits = {};
    for (const [id, count] of Object.entries(entry.s)) {
      const stmt = entry.statementMap[id];
      if (stmt) hits[stmt.start.line] = (hits[stmt.start.line] || 0) + count;
    }
    const total = Object.keys(hits).length;
    const covered = Object.values(hits).filter((v) => v > 0).length;
    console.log((total === 0 ? 100 : (covered / total) * 100).toFixed(2));
  " "${coverage_json}" "${file}" "$(pwd)/${file}")

  if [[ "${pct}" == "none" ]]; then
    echo_error "No coverage data for '${file}': it counts as 0%"
    OVERALL_SUCCESS=false
  elif awk -v p="${pct}" -v m="${MIN_COVERAGE}" 'BEGIN { exit !(p < m) }'; then
    echo_error "Low coverage: ${file}: ${pct}% < ${MIN_COVERAGE}%"
    OVERALL_SUCCESS=false
  else
    echo_success "${file}: ${pct}% ≥ ${MIN_COVERAGE}%"
  fi
done

echo ""
if [[ "${OVERALL_SUCCESS}" == true ]]; then
  echo_success "Every changed file has ≥ ${MIN_COVERAGE}% line coverage."
  exit 0
fi
echo_error "Coverage check FAILED."
exit 1

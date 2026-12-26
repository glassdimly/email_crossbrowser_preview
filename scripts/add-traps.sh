#!/usr/bin/env bash
# Add every trap in fixtures/traps to the store (reads subjects from expectations.json).
# Usage: scripts/add-traps.sh [--store DIR] [--capture-local]
set -euo pipefail
cd "$(dirname "$0")/.."
STORE_ARGS=(); CAPTURE=0
while [[ $# -gt 0 ]]; do case "$1" in
  --store) STORE_ARGS=(--store "$2"); shift 2;;
  --capture-local) CAPTURE=1; shift;;
  *) echo "unknown arg $1" >&2; exit 1;; esac; done
CLI=(node --no-warnings=ExperimentalWarning src/cli.ts)
for f in fixtures/traps/*.html; do
  name=$(basename "$f" .html)
  subject=$(node -e 'const e=require("./fixtures/traps/expectations.json");console.log(e[process.argv[1]]?.subject ?? process.argv[1])' "$name")
  id=$("${CLI[@]}" add "$f" --subject "$subject" --name "trap: $name" --source trap "${STORE_ARGS[@]}")
  echo "$id  $name"
  if [[ $CAPTURE == 1 ]]; then "${CLI[@]}" capture "$id" --provider local "${STORE_ARGS[@]}"; fi
done

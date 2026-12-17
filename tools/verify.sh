#!/usr/bin/env bash
# Correctness gate: kit examples vs reference, then every generated mix vs the oracle.
# usage: tools/verify.sh <kit-dir>
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
KIT=${1:?kit dir}
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
fail=0
run() { # $1 = input file, $2 = expected file
  rm -rf "$W/in" "$W/out"; mkdir -p "$W/in" "$W/out"
  cp "$1" "$W/in/case.in"
  MAKEFUN_INPUT_DIR="$W/in" MAKEFUN_OUTPUT_DIR="$W/out" node "$ROOT/main.ts"
  if cmp -s "$W/out/case.out" "$2"; then echo "ok   $(basename "$1") ($(wc -l < "$2") lines)"
  else echo "FAIL $(basename "$1")"; diff <(paste -d'|' "$1" "$W/out/case.out") <(paste -d'|' "$1" "$2") | head -5; fail=1; fi
}
for f in "$KIT"/examples/input/*.in; do run "$f" "$KIT/examples/reference/$(basename "${f%.in}").out"; done
s=1
for mix in mixed checks short layouts lengths letters long valid odd errors; do
  node "$ROOT/tools/gen.mjs" 100000 $s $mix > "$W/$mix.in"
  node "$ROOT/tools/oracle.mjs" < "$W/$mix.in" > "$W/$mix.exp"
  run "$W/$mix.in" "$W/$mix.exp"
  s=$((s + 1))
done
exit $fail

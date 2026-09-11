#!/bin/sh
# Canonical-first synchronization of the one existing workspace contract mirror.
set -eu
spec_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
workspace_dir=$(dirname -- "$spec_dir")
case "${1:---check}" in
  --check) cmp "$spec_dir/AI_CONTRACT.md" "$workspace_dir/AI_CONTRACT.md" ;;
  --write) cp "$spec_dir/AI_CONTRACT.md" "$workspace_dir/AI_CONTRACT.md" ;;
  *) printf 'usage: %s [--check|--write]\n' "$0" >&2; exit 2 ;;
esac

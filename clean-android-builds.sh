#!/usr/bin/env bash

set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

if [[ ! -f "$PROJECT_DIR/package.json" ]]; then
  echo "Could not verify the project root; refusing to remove generated folders." >&2
  exit 1
fi

targets=(
  "node_modules"
  ".expo"
  "dist"
  "web-build"
  "coverage"
  "android/.gradle"
  "android/.kotlin"
  "android/app/build"
  "android/app/.cxx"
  "modules/media-downloader/android/build"
  "modules/media-downloader/android/.gradle"
  "modules/media-downloader/android/.kotlin"
  "modules/media-downloader/android/.cxx"
)

dry_run=false
if [[ "${1:-}" == "--dry-run" ]]; then
  dry_run=true
elif [[ $# -gt 0 ]]; then
  echo "Usage: $0 [--dry-run]" >&2
  exit 2
fi

found_target=false
for target in "${targets[@]}"; do
  if [[ -e "$PROJECT_DIR/$target" ]]; then
    printf '%s\n' "$PROJECT_DIR/$target"
    found_target=true
  fi
done

if [[ "$found_target" == false ]]; then
  echo "No generated folders found."
  exit 0
fi

if [[ "$dry_run" == true ]]; then
  echo "Dry run: no folders were deleted."
  exit 0
fi

read -r -p "Delete the listed generated/cache folders? [y/N] " confirmation
if [[ "$confirmation" != "y" && "$confirmation" != "Y" ]]; then
  echo "Cancelled."
  exit 0
fi

for target in "${targets[@]}"; do
  if [[ -e "$PROJECT_DIR/$target" ]]; then
    rm -rf -- "$PROJECT_DIR/$target"
    printf 'Deleted %s\n' "$target"
  fi
done

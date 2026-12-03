#!/bin/bash

# Get the current working directory
PROJECT_DIR="$(pwd)"
APK_OUTPUT_NAME="${APK_OUTPUT_NAME:-super_app.apk}"

set -o pipefail
output_file="$(mktemp)"
trap 'rm -f "$output_file"' EXIT

build_command=(eas build --clear-cache -p android --local --profile production)
printf 'Running command:'
printf ' %q' "${build_command[@]}"
printf '\n'

"${build_command[@]}" 2>&1 | tee "$output_file"
build_status=$?
if [ "$build_status" -ne 0 ]; then
    echo "Build command failed with exit code $build_status"
    exit "$build_status"
fi

# Extract the APK path from the output
apk_path=$(grep -oE '/[^ ]+/build-[0-9]+\.apk' "$output_file" | head -1)

if [ -n "$apk_path" ]; then
    echo "Build successful!"
    echo "APK found at: $apk_path"
    
    # Rename the APK to the configured output name
    mv "$apk_path" "${PROJECT_DIR}/${APK_OUTPUT_NAME}"
    echo "Renamed APK to ${APK_OUTPUT_NAME}"
    
    # Open the folder
    open "$PROJECT_DIR"
    echo "Opened folder"
else
    echo "Failed to find APK path in build output"
    exit 1
fi
